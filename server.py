"""Ephemeral, encrypted mailboxes for optional catch-up. No plaintext supply fields."""

import asyncio
import hashlib
import re
import time
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field
from pathlib import Path
from typing import Annotated

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

TTL = 86400
MAX_ROOMS = 180
MAX_ITEMS = 400
KEY = re.compile(r"[A-Za-z0-9_-]{43}")


@dataclass
class Box:
    expires: float = field(default_factory=lambda: time.monotonic() + TTL)
    records: dict = field(default_factory=dict)
    listeners: set = field(default_factory=set)

    def notify(self):
        for e in self.listeners:
            e.set()


# A single process owns bounded, disposable mailboxes. Device IndexedDB is authoritative.
boxes: dict[bytes, Box] = {}
limits = {}


def budget(key, limit, amount=1):
    now = time.monotonic()
    t, n = limits.get(key, (now, 0))
    if now - t >= 60:
        t, n = now, 0
    if n + amount > limit or (len(limits) > 8000 and key not in limits):
        return False
    limits[key] = (t, n + amount)
    return True


def purge():
    now = time.monotonic()
    for k, box in list(boxes.items()):
        if box.expires <= now:
            boxes.pop(k).notify()
    for k, (start, _) in list(limits.items()):
        if now - start >= 60:
            limits.pop(k)


async def sweep():
    while True:
        await asyncio.sleep(30)
        purge()


@asynccontextmanager
async def life(app):
    job = asyncio.create_task(sweep())
    yield
    job.cancel()
    with suppress(asyncio.CancelledError):
        await job


app = FastAPI(
    title="BLACKOUT Relay",
    lifespan=life,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


class Envelope(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    tag: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    data: str = Field(pattern=r"^[A-Za-z0-9_-]{80,1250}$")


class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[Envelope] = Field(max_length=24)
    cursor: int = Field(ge=0, le=MAX_ITEMS)


class Updates(BaseModel):
    items: list[Envelope]
    cursor: int
    count: int


def origin_ok(conn):
    host = conn.headers.get("host")
    return conn.headers.get("origin") in (f"http://{host}", f"https://{host}")


@app.middleware("http")
async def guard(req: Request, call_next):
    def error(n, msg):
        return JSONResponse(
            {"detail": msg}, status_code=n, headers={"Cache-Control": "no-store"}
        )

    if req.url.path.startswith("/api/"):
        if req.headers.get("origin") and not origin_ok(req):
            return error(403, "Origin rejected")
        if not budget((req.client.host, "api"), 240):
            return error(429, "Slow down")
        if req.method == "POST":
            size = req.headers.get("content-length", "")
            if (
                not size.isdigit()
                or len(size) > 5
                or int(size) > 36000
                or "transfer-encoding" in req.headers
            ):
                return error(413, "Batch too large")
            if req.headers.get("content-type", "").split(";")[0] != "application/json":
                return error(415, "JSON required")
    res = await call_next(req)
    res.headers.update(
        {
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'self'; script-src 'self'; connect-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
            "Cache-Control": "no-store"
            if req.url.path.startswith("/api/")
            else "no-cache",
        }
    )
    return res


def lookup(key):
    if not isinstance(key, str) or not KEY.fullmatch(key):
        return None
    return hashlib.sha256(key.encode()).digest()


async def authorize(
    auth: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())],
):
    k = lookup(auth.credentials)
    if not k:
        raise HTTPException(401, "Invalid sync key")
    return k


@app.get("/api/health")
async def health() -> dict[str, bool]:
    return {"ok": True}


@app.post("/api/exchange")
async def exchange(
    batch: Batch, req: Request, key: Annotated[bytes, Depends(authorize)]
) -> Updates:
    box = boxes.get(key)
    if box and box.expires <= time.monotonic():
        boxes.pop(key).notify()
        box = None
    if not box:
        if not budget((req.client.host, "create"), 12):
            raise HTTPException(429, "Room limit. Try in a minute.")
        if len(boxes) >= MAX_ROOMS:
            raise HTTPException(503, "Server full. Keep working offline.")
        box = boxes[key] = Box()
    if batch.cursor > len(box.records):
        raise HTTPException(409, "Restart sync")
    additions = {item.tag: item for item in batch.items if item.tag not in box.records}
    if len(additions) + len(box.records) > MAX_ITEMS:
        raise HTTPException(409, "Room full. Start a new channel.")
    if additions:
        box.records.update(additions)
        box.notify()
    chunk = list(box.records.values())[batch.cursor : batch.cursor + 40]
    return Updates(
        items=chunk, cursor=batch.cursor + len(chunk), count=len(box.records)
    )


@app.websocket("/api/watch")
async def watch(ws: WebSocket):
    if not origin_ok(ws) or not budget((ws.client.host, "socket"), 48):
        return await ws.close(code=1008)
    await ws.accept()
    box = None
    changed = asyncio.Event()
    try:
        key = lookup(await asyncio.wait_for(ws.receive_text(), 5))
        box = boxes.get(key)
        if not box or len(box.listeners) >= 30:
            return await ws.close(code=4403)
        box.listeners.add(changed)
        while boxes.get(key) is box and time.monotonic() < box.expires:
            changed.clear()
            await asyncio.wait_for(ws.send_json({"count": len(box.records)}), 5)
            with suppress(TimeoutError):
                await asyncio.wait_for(changed.wait(), 12)
        await ws.close(code=4404)
    except (TimeoutError, WebSocketDisconnect, RuntimeError, KeyError, OSError):
        return
    finally:
        if box:
            box.listeners.discard(changed)


if Path("dist").exists():
    app.mount("/", StaticFiles(directory="dist", html=True), name="app")
