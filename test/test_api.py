import secrets

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from server import app, boxes, limits, purge


def token():
    return secrets.token_urlsafe(32)


@pytest.fixture
def c():
    limits.clear()
    boxes.clear()
    with TestClient(app) as client:
        yield client


def post(c, key, items=(), cursor=0):
    return c.post(
        "/api/exchange",
        headers={"Authorization": "Bearer " + key},
        json={"items": items, "cursor": cursor},
    )


def item():
    return {"tag": token(), "data": secrets.token_urlsafe(120)}


def test_auth_and_limits(c):
    assert c.post("/api/exchange", json={}).status_code == 401
    assert post(c, "bad").status_code == 401
    assert (
        c.post(
            "/api/exchange", json={}, headers={"origin": "https://example.org"}
        ).status_code
        == 403
    )
    assert c.post("/api/exchange", content="x" * 38000).status_code == 413
    assert c.post("/api/exchange", content="not-json").status_code == 415
    assert post(c, token(), [item()] * 25).status_code == 422
    assert post(c, token(), [{"tag": token(), "data": "?"}]).status_code == 422
    for _ in range(12):
        assert post(c, token()).status_code == 200
    assert post(c, token()).status_code == 429


def test_isolation_and_idempotence(c):
    a, b = token(), token()
    f = item()
    assert post(c, a, [f, f]).json()["count"] == 1
    assert post(c, b).json()["items"] == []
    assert post(c, a, [f]).json()["items"] == [f]
    assert post(c, a, cursor=1).json()["items"] == []
    assert post(c, a, cursor=5).status_code == 409
    for box in boxes.values():
        box.expires = 0
    purge()
    assert post(c, a).json()["count"] == 0


def test_ws(c):
    key = token()
    post(c, key)
    for origin, t in [("https://bad.invalid", key), ("http://testserver", token())]:
        with (
            pytest.raises(WebSocketDisconnect),
            c.websocket_connect("/api/watch", headers={"origin": origin}) as sock,
        ):
            sock.send_text(t)
            sock.receive_json()
    with c.websocket_connect(
        "/api/watch", headers={"origin": "http://testserver"}
    ) as sock:
        sock.send_text(key)
        assert sock.receive_json() == {"count": 0}
        post(c, key, [item()])
        assert sock.receive_json() == {"count": 1}


def test_page(c):
    r = c.get("/api/health")
    assert r.json() == {"ok": True} and r.headers["Cache-Control"] == "no-store"
    assert "frame-ancestors 'none'" in r.headers["Content-Security-Policy"]
