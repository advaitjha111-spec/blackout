import { b64, unpack, verify } from "./relay.js";

async function signal(sdp) {
  const stream = new Blob([sdp])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const data = b64(await new Response(stream).arrayBuffer());
  if (data.length > 1800)
    throw Error("Pairing code too dense. Try a different Wi-Fi network.");
  return data;
}
async function parse(code, type) {
  const prefix = type === "offer" ? "BO1:" : "BA1:";
  if (!code.startsWith(prefix) || code.length > 1804)
    throw Error("Wrong pairing code. Check which phone is inviting.");
  const bytes = unpack(code.slice(4));
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const sdp = await new Response(stream).text();
  if (
    sdp.length > 16000 ||
    !/^m=application /m.test(sdp) ||
    /^m=(?!application )/m.test(sdp) ||
    !/^a=candidate:.* typ host/m.test(sdp)
  )
    throw Error("Invalid local data connection.");
  return { type, sdp };
}

// Pair by exchanging complete descriptions in person. No signaling service or ICE servers.
export function nearby(local, accept, status) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  let dc,
    closed = false,
    active = false,
    pending = Promise.resolve(),
    queued = 0;
  const known = new Set(),
    awaiting = new Set();
  let timeout;
  function progress() {
    const n = document.getElementById("localPending");
    if (n)
      n.textContent = awaiting.size
        ? " · " + awaiting.size + " awaiting confirmation"
        : "";
  }

  const expiry = setTimeout(
    () => stop("Pairing timed out. Start again."),
    120000,
  );
  function stop(reason = "Disconnected") {
    if (closed) return;
    closed = true;
    clearTimeout(expiry);
    clearTimeout(timeout);
    dc?.close();
    pc.close();
    status(reason, false);
  }
  function flush() {
    if (closed || dc?.readyState !== "open") return;
    for (const f of local()) {
      if (known.has(f.id)) continue;
      if (dc.bufferedAmount > 65536) return;
      dc.send(f.wire);
      awaiting.add(f.id);
      progress();
      known.add(f.id);
    }
  }
  function attach(ch) {
    if (closed || dc || ch.label !== "relief-v1") {
      ch.close();
      return;
    }
    dc = ch;
    dc.bufferedAmountLowThreshold = 16384;
    dc.onbufferedamountlow = flush;
    dc.onopen = () => {
      clearTimeout(expiry);
      clearTimeout(timeout);
      active = true;
      status("Nearby connected", true);
      flush();
    };
    dc.onclose = () => stop("Nearby disconnected");
    dc.onerror = () => stop("Link lost. Pair again.");
    dc.onmessage = ({ data }) => {
      if (typeof data !== "string" || data.length > 850 || ++queued > 3000)
        return stop("Invalid or excessive data. Link closed.");
      if (data.startsWith("ack:")) {
        queued--;
        awaiting.delete(data.slice(4));
        progress();
        return;
      }
      pending = pending
        .then(async () => {
          if (closed) return;
          const f = await verify(data);
          queued--;
          if (closed) return;
          if (!known.has(f.id)) {
            known.add(f.id);
            await accept([f]);
          }
          if (!closed) dc.send("ack:" + f.id);
        })
        .catch(() => stop("Could not verify or store a record. Link closed."));
    };
  }
  pc.ondatachannel = (e) => attach(e.channel);
  pc.onconnectionstatechange = () => {
    if (["failed", "disconnected"].includes(pc.connectionState))
      stop("Link lost. Check Wi-Fi and pair again.");
  };
  async function describe(desc) {
    await pc.setLocalDescription(desc);
    if (pc.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4500);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        };
      });
    const sdp = pc.localDescription.sdp;
    if (!/^a=candidate:.* typ host/m.test(sdp))
      throw Error(
        "No local connection available. Check browser network permissions and Wi-Fi.",
      );
    return (desc.type === "offer" ? "BO1:" : "BA1:") + (await signal(sdp));
  }
  return {
    stop,
    flush,
    get waiting() {
      return awaiting.size;
    },
    get active() {
      return active && !closed;
    },
    async invite() {
      attach(pc.createDataChannel("relief-v1"));
      return describe(await pc.createOffer());
    },
    async reply(code) {
      await pc.setRemoteDescription(await parse(code, "offer"));
      return describe(await pc.createAnswer());
    },
    async finish(code) {
      await pc.setRemoteDescription(await parse(code, "answer"));
      if (!active)
        timeout = setTimeout(
          () =>
            stop(
              "No link. Keep Wi-Fi on, check local permissions or use Scan.",
            ),
          20000,
        );
    },
  };
}
