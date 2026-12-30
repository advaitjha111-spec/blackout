import { b64, unpack, verify } from "./relay.js";
const utf = new TextEncoder();
export async function keys(seed) {
  const raw = unpack(seed);
  if (raw.length !== 32) throw Error("Expected a 43-character channel key");
  const subtle = crypto.subtle;
  const root = await subtle.importKey("raw", raw, "HKDF", false, [
    "deriveBits",
  ]);
  const derive = (label) =>
    subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: utf.encode("blackout/v1"),
        info: utf.encode(label),
      },
      root,
      256,
    );
  const auth = b64(await derive("access"));
  const aes = await subtle.importKey(
    "raw",
    await derive("content"),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const mac = await subtle.importKey(
    "raw",
    await derive("identity"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const tagOf = async (f) =>
    b64(await subtle.sign("HMAC", mac, utf.encode(f.id)));
  async function seal(f) {
    const iv = crypto.getRandomValues(new Uint8Array(12)),
      tag = await tagOf(f);
    const cipher = await subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: utf.encode(tag) },
      aes,
      utf.encode(f.wire),
    );
    return {
      tag,
      data: b64(new Uint8Array([...iv, ...new Uint8Array(cipher)])),
    };
  }
  async function open({ tag, data }) {
    const bytes = unpack(data);
    const plain = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.slice(0, 12),
        additionalData: utf.encode(tag),
      },
      aes,
      bytes.slice(12),
    );
    const fact = await verify(new TextDecoder().decode(plain));
    if ((await tagOf(fact)) !== tag) throw Error("Mismatched envelope");
    return fact;
  }
  return { auth, seal, open };
}
export async function connect(seed, local, merge, report) {
  const { auth, seal, open } = await keys(seed);
  const url = new URL("./api/", location.href);
  let stop = false,
    running = false,
    pending = false,
    ws,
    retry,
    cursor = 0,
    known = new Set(),
    invalid = 0;
  const ctrl = new AbortController();
  function later() {
    clearTimeout(retry);
    if (!stop) retry = setTimeout(sync, 8000);
  }
  async function sync() {
    if (stop) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      report("Connecting");
      do {
        pending = false;
        const send = local()
          .filter((f) => !known.has(f.id))
          .slice(0, 24);
        const items = await Promise.all(send.map(seal));
        const res = await fetch(url + "exchange", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + auth,
          },
          body: JSON.stringify({ items, cursor }),
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(12000)]),
        });
        if (!res.headers.get("content-type")?.includes("application/json"))
          throw Error("No relay server");
        const reply = await res.json();
        if (!res.ok) {
          if (reply.detail === "Restart sync") {
            cursor = 0;
            known.clear();
            pending = true;
            continue;
          }
          throw Error(reply.detail || "Relay unavailable");
        }
        const fresh = [];
        for (const e of reply.items) {
          let f;
          try {
            f = await open(e);
          } catch {
            invalid++;
            continue;
          }
          if (!known.has(f.id)) fresh.push(f);
        }
        if (stop) return;
        if (fresh.length) await merge(fresh);
        for (const f of [...send, ...fresh]) known.add(f.id);
        cursor = reply.cursor;
        if (cursor < reply.count || local().some((f) => !known.has(f.id)))
          pending = true;
      } while (pending && !stop);
      if (stop) return;
      report(
        invalid ? "Skipped " + invalid + " invalid" : "Synced · " + cursor,
      );
      if (!ws || ws.readyState >= 2) {
        ws = new WebSocket(url.href.replace(/^http/, "ws") + "watch");
        ws.onopen = () => ws.send(auth);
        ws.onmessage = (e) => {
          if (JSON.parse(e.data).count !== cursor) sync();
        };
        ws.onclose = () => {
          if (!stop) {
            report("Reconnecting");
            cursor = 0;
            known.clear();
            later();
          }
        };
      }
    } catch (e) {
      if (!stop) {
        report(
          navigator.onLine
            ? String(e.message).slice(0, 54)
            : "Offline · queued",
        );
        later();
      }
    } finally {
      running = false;
    }
  }
  function reset() {
    cursor = 0;
    known.clear();
    sync();
  }
  window.addEventListener("online", reset);
  sync();
  return {
    sync,
    disconnect() {
      stop = true;
      clearTimeout(retry);
      ctrl.abort();
      ws?.close();
      window.removeEventListener("online", reset);
    },
  };
}
