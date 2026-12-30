import { home } from "./home.js";
import { nearby } from "./nearby.js";
import { guide, privacy } from "./help.js";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { $, icon, show, close, toast, fail, esc, finger } from "./ui.js";
import {
  comparisonCode,
  random,
  fold,
  frames,
  sign,
  read,
  matches,
} from "./relay.js";
import { myKey, all, save, clear } from "./store.js";
import { paint, scan, capture } from "./qr.js";
import { connect } from "./sync.js";
import { lab } from "./lab.js";

const app = $("app");
let peer;
let id,
  events = [],
  alias = "",
  channel,
  connection = "Local only",
  link = "",
  camera,
  cache = false,
  route = "",
  dispose = () => {},
  endPage = () => {};
const changes =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("blackout")
    : null;
function network() {
  $("ready").classList.toggle("cached", cache);
  $("readyText").textContent = cache
    ? navigator.onLine
      ? "Offline ready"
      : "Offline mode"
    : "Check offline";
}
window.addEventListener("online", network);
window.addEventListener("offline", network);
let mediaStatus = "Waiting for offline setup";
let preparing = false,
  retryCount = 0,
  retryTimer;

function statusLabel() {
  if ($("retryCache")) {
    $("retryCache").hidden = cache && mediaStatus === "3D saved";
    $("retryCache").disabled = preparing || !navigator.onLine;
    $("retryCache").textContent = !navigator.onLine
      ? "Reconnect to retry"
      : preparing
        ? "Saving offline…"
        : "Retry download";
  }
  if ($("cacheState"))
    $("cacheState").textContent = cache
      ? "Field desk saved · " + mediaStatus
      : "Field desk not yet saved";
}
function warm() {
  clearTimeout(retryTimer);
  preparing = false;
  retryCount = 0;
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return;
  cache = true;
  mediaStatus = "Checking 3D files…";
  network();
  statusLabel();
  worker.postMessage("warm");
}
async function prepare() {
  if (preparing || !("serviceWorker" in navigator)) return;
  clearTimeout(retryTimer);
  preparing = true;
  statusLabel();
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    if (registration.active && navigator.serviceWorker.controller) {
      warm();
      return;
    }
    const worker =
      registration.installing || registration.waiting || registration.active;
    if (!worker) throw Error();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(false), 55000);
      function finish(ok) {
        clearTimeout(timer);
        worker.removeEventListener("statechange", check);
        ok ? resolve() : reject();
      }
      function check() {
        if (worker.state === "activated") finish(true);
        if (worker.state === "redundant") finish(false);
      }
      worker.addEventListener("statechange", check);
      check();
    });
    if (!navigator.serviceWorker.controller) throw Error();
    if (!cache) warm();
  } catch {
    if (!cache && navigator.onLine && retryCount++ < 1)
      retryTimer = setTimeout(prepare, 2500);
  } finally {
    preparing = false;
    network();
    statusLabel();
  }
}
if ("serviceWorker" in navigator && !import.meta.env.DEV) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "media") {
      mediaStatus = e.data.complete ? "3D saved" : "3D incomplete";
      statusLabel();
    }
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (cache) toast("Update saved. Reload when you finish this handoff.");
    warm();
  });
  window.addEventListener("online", () => (cache ? warm() : prepare()));
  window.addEventListener("offline", statusLabel);
  if (navigator.serviceWorker.controller) warm();
  prepare();
} else network();
$("ready").onclick = async () => {
  show(
    "Phone setup",
    `<div class="setup"><canvas id="install"></canvas><div><small id="cacheState" role="status"></small>
 <p>Open this address on every phone while online. Wait for <b>Offline ready</b> for field tools. For the full drill, wait for <b>3D saved</b> too.</p>
 <p class="break">${esc(location.origin + location.pathname)}</p></div></div><button class="outline wide" id="retryCache" hidden>Retry download</button><p>Turn on airplane mode and reload. Use <b>Field desk → Scan</b> to receive packets. The regular camera app can open this setup link, but only BLACKOUT reads supply packets.</p><p>Stay in the same browser. Private browsing, clearing site data or switching to a different browser can lose access to your device key.</p>`,
  );
  statusLabel();
  $("retryCache").onclick = () => {
    if (!("serviceWorker" in navigator))
      return fail("This browser does not support offline storage.");
    if (cache) warm();
    else prepare();
  };
  await paint($("install"), location.origin + location.pathname + "#desk");
};
$("close").onclick = close;
$("modal").onclose = () => {
  if ($("modal").open) return;
  if (peer && !peer.active) peer.stop("Pairing cancelled");
  camera?.();
  camera = null;
  $("inside").replaceChildren();
};
function setAlias() {
  show(
    "Name this desk",
    `<form id="profile"><label>Public desk label<input maxlength="30" required id="name" placeholder="e.g. North warehouse" value="${esc(alias)}"></label>
 <p>Shown to anyone who scans your code. Changing the label keeps the same device key. Previous records keep their original labels.</p><small>DEVICE · ${finger(id)}</small><button class="dark wide">Save label</button></form>
 <button id="wipe" class="plain warn">Clear local records</button>`,
  );
  $("profile").onsubmit = (e) => {
    e.preventDefault();
    const v = $("name").value.trim();
    if (!v || new TextEncoder().encode(v).length > 32)
      return fail("Use a short public label.");
    localStorage.setItem("bo-label", v);
    alias = v;
    close();
    desk();
  };
  $("wipe").onclick = () => {
    show(
      "Clear this desk?",
      `<p>Remove all ${events.length} local records in this browser and disconnect sync? Your signing key stays. Shared copies are unaffected.</p><button class="primary" id="erase">Clear records</button>`,
    );
    $("erase").onclick = async () => {
      disconnect();
      await clear();
      events = [];
      changes?.postMessage("clear");
      close();
      desk();
    };
  };
}
async function merge(list, remote = false, expected) {
  const fresh = list.filter((f) => !events.some((e) => e.id === f.id));
  if (!fresh.length) return 0;
  await save(fresh, expected);
  events = await all();
  invalidateReport();
  changes?.postMessage("reload");
  if (!remote && $("findCamp")) {
    $("findCamp").value = "";
    $("filter").value = "all";
  }
  if (route === "desk") desk();
  else if (route === "dashboard") dashboard();
  peer?.flush();
  if (!remote) channel?.sync();
  return fresh.length;
}
function create() {
  show(
    "New request",
    `<form id="request">
 <label>Requesting desk<input id="by" required maxlength="32" placeholder="Camp desk" value="${esc(alias)}"></label>
 <label>Public camp or collection point<input id="site" required maxlength="54" placeholder="River Camp"></label>
 <div class="duo"><label>Supply<input id="item" required maxlength="44" placeholder="Blankets"></label>
 <label>Quantity<input id="qty" required type="number" min="1" max="9999" inputmode="numeric" value="1"></label></div>
 <label>Note <small>OPTIONAL</small><input id="note" maxlength="95" placeholder="e.g. Packed in bundles of ten"></label>
 <label class="tick"><input type="checkbox" id="urgent"> Mark as high priority</label>
 <p>Every QR is public. Use camp labels only. Never enter survivor names, medical details or private addresses.</p>
 <button class="primary wide">Sign & show QR ${icon("qr")}</button></form>`,
  );
  $("request").onsubmit = async (e) => {
    e.preventDefault();
    const go = e.submitter;
    go.disabled = true;
    try {
      const name = $("by").value.trim();
      const f = await sign(
        id,
        name,
        "need",
        $("site").value.trim(),
        $("item").value.trim(),
        +$("qty").value,
        +$("urgent").checked,
        $("note").value.trim(),
      );
      alias = name;
      localStorage.setItem("bo-label", alias);
      await merge([f]);
      display(f.id, null, null, true);
    } catch (e) {
      fail(e.message);
      go.disabled = false;
    }
  };
}
const cardFor = (rid) => fold(events).find((f) => f.id === rid);
function reviewTransfer(c, target) {
  const snapshot = events;
  const to = cardFor(target);
  const match = matches(fold(events), id.pub)
    .get(c.id)
    ?.find((a) => a.destination === target);
  if (!match) return fail("Needs changed. Review the desk again.");
  let left = match.qty;
  const rows = [];
  for (const o of c.offers) {
    if (!left) break;
    if (o.pub !== id.pub || o.state !== "promised") continue;
    const take = Math.min(left, o.qty);
    rows.push({ o, keep: o.qty - take });
    left -= take;
  }
  if (left) return fail("Insufficient available offers.");
  show(
    "Review transfer",
    `<form id="transfer"><p>Redirect <b>${match.qty} × ${esc(c.item)}</b> to ${esc(to.site)} · ${finger(to)}</p>
 <p>At ${esc(c.site)} · ${finger(c)}</p><ul>${rows.map(({ o, keep }) => `<li>Withdraw ${o.qty}${keep ? " and offer " + keep + " again" : ""}.</li>`).join("")}</ul>
 <p>Signing updates this desk and any connected sync room. Offline desks need every QR. No delivery is recorded.</p>
 <label><input style="width:auto" type="checkbox" required id="checkMove"> I checked both camps, units and stock. These supplies have not been dispatched.</label>
 <button class="primary wide">Sign updated offers</button></form>`,
  );
  const form = $("transfer");
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      const batch = [];
      for (const { o, keep } of rows) {
        batch.push(await sign(id, alias, "withdraw", c.id, o.id));
        if (keep) batch.push(await sign(id, alias, "offer", c.id, keep));
      }
      batch.push(await sign(id, alias, "offer", to.id, match.qty));
      if (!form.isConnected || !$("modal").open) return;
      await merge(batch, false, snapshot);
      if (form.isConnected && $("modal").open) display(c.id, null, batch, true);
    } catch {
      fail("Transfer not saved. Reload to check current offers and storage.");
      e.submitter.disabled = false;
    }
  };
}
function display(rid, focus, batch, automatic = false) {
  if (automatic && peer?.active) {
    close();
    toast("Saved. Nearby sync is on. Check totals on both desks.");
    return;
  }
  const c = cardFor(rid);
  if (!c) return fail("This request is no longer stored.");
  const pages = batch
    ? batch.map((f) => {
        const card = cardFor(f.root);
        const j = card.offers.findIndex((o) => o.id === (f.offer || f.id));
        return { card, o: card.offers[j], wire: frames(card, events)[j] };
      })
    : frames(c, events).map((wire, j) => ({ card: c, o: c.offers[j], wire }));
  const list = pages.map((p) => p.wire);
  let i = Math.max(
    0,
    c.offers.findIndex((o) => o.id === focus),
  );
  show(
    batch ? "Share every update" : "Pass this QR",
    `<p id="qrSite"></p>
 <canvas id="packet"></canvas>
 <div id="pages" class="bar"><button id="back" aria-label="Previous QR">←</button><small id="position" aria-live="polite"></small><button id="forward" aria-label="Next QR">→</button></div>
 <p id="caption"></p><p>Use <b>Field desk → Scan</b> on the next phone. Keep the entire white border visible.</p>
 <div class="actions"><button id="copy" class="outline">Copy packet</button><button id="download" class="dark">Save QR ↓</button></div>`,
  );
  function draw() {
    $("copy").textContent = "Copy packet";
    $("pages").hidden = list.length === 1;
    $("back").disabled = i === 0;
    $("forward").disabled = i === list.length - 1;
    $("position").textContent = "Scan each · " + (i + 1) + " of " + list.length;
    const { card, o } = pages[i];
    $("qrSite").textContent = card.site + " · " + card.qty + " × " + card.item;
    $("caption").textContent = o
      ? o.desk + " · " + offerStatus(o)
      : "Signed by " + c.desk + " · " + finger(c);
    paint($("packet"), list[i]).catch(() =>
      fail("QR too dense. Copy the packet instead."),
    );
  }
  $("back").onclick = () => {
    i--;
    draw();
  };
  $("forward").onclick = () => {
    i++;
    draw();
  };
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(list[i]);
      $("copy").textContent = "Copied";
    } catch {
      prompt("Copy this packet", list[i]);
    }
  };
  $("download").onclick = () => {
    const a = document.createElement("a");
    a.href = $("packet").toDataURL();
    a.download = "blackout-" + rid.slice(0, 6) + "-" + (i + 1) + ".png";
    a.click();
  };
  draw();
}
function conflict(f) {
  return [...events, { pub: id.pub, desk: alias }].some(
    (e) => e.desk.toLowerCase() === f.desk.toLowerCase() && e.pub !== f.pub,
  );
}
function owner(f) {
  return `<span class="who">${esc(f.desk)} · ${finger(f)}${id.pub === f.pub ? " (you)" : ""}</span>${conflict(f) ? '<b class="warn"> Same label, different key. Verify in person.</b>' : ""}`;
}
async function receive(payload) {
  camera?.();
  try {
    if (payload.trim().startsWith("PRACTICE:"))
      return fail(
        "Practice code. Scan a real field desk QR to import supplies.",
      );
    const list = await read(payload.trim());
    const [first] = list;
    const diff = list.filter((f) => !events.some((e) => e.id === f.id));
    show(
      diff.length ? "Review handoff" : "Already on this desk",
      `<small class="safe">✓ SIGNATURES VERIFIED</small>
  <h3>${first.qty} × ${esc(first.item)} · ${esc(first.site)}</h3><p>${esc(first.note)}</p>
  ${list.map((f) => `<div class="entry"><b>${f.kind === "short" ? "Final delivery of" : esc(f.kind)} ${f.qty || ""}</b>${owner(f)}</div>`).join("")}
  <p>${diff.length ? "Check the device fingerprints with your team. A signature confirms the key, not a person’s identity." : "Duplicate scans do not change quantities."}</p>
  <button id="accept" class="dark wide">${diff.length ? "Save " + diff.length + " new record" + (diff.length === 1 ? "" : "s") : "Done"}</button>`,
    );
    $("accept").onclick = async () => {
      try {
        await merge(list);
        close();
        toast(diff.length ? "Saved on this device" : "Already saved");
      } catch {
        fail("Could not save. Check available storage.");
      }
    };
  } catch {
    fail(
      "Invalid or altered packet. Only signed BLACKOUT supply codes are accepted.",
    );
  }
}
function scanner(handle = receive, pairTitle = "") {
  show(
    pairTitle || "Scan a handoff",
    `<video id="camera" muted playsinline></video>
 <p id="help">Fit the whole QR in the frame, including its white border. Camera images stay on this phone.</p>
 <button id="cam" class="dark wide">${icon("scan")} Start camera</button>
 <button id="photo" class="outline wide">Read QR image</button><input id="image" type="file" accept="image/*" hidden>
 <details><summary>Paste packet text</summary><textarea id="raw" rows="3" placeholder="BR1:…" maxlength="2600"></textarea><button id="decode" class="dark">Verify packet</button></details>`,
  );
  $("cam").onclick = async () => {
    const start = $("cam");
    start.disabled = true;
    start.textContent = "Starting camera…";
    try {
      camera?.();
      const video = $("camera");
      const restore = () => {
        start.textContent = "Start camera";
        start.disabled = false;
      };
      camera = await scan(
        (data) => {
          restore();
          handle(data);
        },
        (message) => {
          restore();
          fail(message);
        },
      );
      if (video.isConnected && video.srcObject?.active) {
        start.textContent = "Scanning…";
      }
    } catch {
      fail("Allow camera access on HTTPS, or use a saved QR photo.");
    } finally {
      if (!$("camera")?.srcObject?.active) {
        start.disabled = false;
        start.textContent = "Start camera";
      }
    }
  };
  $("photo").onclick = () => $("image").click();
  $("image").onchange = async (e) => {
    camera?.();
    $("cam").disabled = false;
    $("cam").textContent = "Start camera";
    try {
      const file = e.target.files[0];
      if (!file || file.size > 15000000) throw Error();
      const img = await createImageBitmap(file);
      const payload = capture(img);
      img.close();
      if (!payload) throw Error();
      await handle(payload);
    } catch {
      fail(
        "No readable QR. Try a sharp, tightly framed photo with a white border.",
      );
    }
    e.target.value = "";
  };
  $("decode").onclick = () => {
    $("cam").disabled = false;
    $("cam").textContent = "Start camera";
    handle($("raw").value);
  };
}
function action(c, kind, offer) {
  const snapshot = events;
  const giving = kind === "offer";
  const title = giving
    ? "Offer supplies"
    : kind === "received"
      ? "Confirm delivery"
      : "Withdraw offer";
  show(
    title,
    `<form id="update"><p>${c.qty} × ${esc(c.item)} for ${esc(c.site)}</p>
 ${giving ? `<label>Offering desk<input id="by" required maxlength="32" value="${esc(alias)}" placeholder="Warehouse"></label><label>Supply quantity<input id="qty" type="number" min="1" max="${c.open}" value="${c.open}" required></label>` : `<p>${esc(offer.desk)} promised <b>${offer.qty} units</b>.</p>${kind === "received" ? `<label>Final quantity received<input id="actual" type="number" min="1" max="${offer.qty}" required value="${offer.qty}"></label><p id="impact" aria-live="polite"></p>` : "Withdraw this entire offer?"}`}
 <button class="primary wide">${title}</button></form>`,
  );
  if ($("actual")) {
    const input = $("actual");
    input.oninput = () => {
      const qty = input.valueAsNumber;
      $("impact").textContent = !input.validity.valid
        ? "Enter a whole amount from 1 to " + offer.qty
        : qty === offer.qty
          ? "Sign only once the whole offer has arrived. This closes the offer."
          : "This closes the offer " +
            (offer.qty - qty) +
            " short. " +
            Math.max(0, c.qty - c.arrived - c.pledged + offer.qty - qty) +
            " units will be open. If more are on the way, wait.";
      $("update").querySelector("button").textContent =
        qty < offer.qty ? "Sign short delivery" : "Confirm delivery";
    };
    input.oninput();
  }
  $("update").onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      const name = giving ? $("by").value.trim() : alias;
      const f = await sign(
        id,
        name,
        ...(kind === "received" && $("actual").valueAsNumber < offer.qty
          ? ["short", c.id, offer.id, $("actual").valueAsNumber]
          : [kind, c.id, giving ? +$("qty").value : offer.id]),
      );
      if (giving) {
        alias = name;
        localStorage.setItem("bo-label", alias);
      }
      await merge([f], false, snapshot);
      display(c.id, giving ? f.id : offer.id, null, true);
    } catch (err) {
      fail(err.message);
      e.submitter.disabled = false;
    }
  };
}
function disconnect() {
  peer?.stop();
  channel?.disconnect();
  channel = null;
  link = "";
  connection = "Local only";
  if (route === "desk") desk();
  else if (route === "dashboard") dashboard();
}
function localSync() {
  if (peer) {
    show(
      peer.active ? "Nearby connected" : "Pairing in progress",
      '<p>All records are shared with this peer while the connection is open. Saved records remain on both phones.</p><button id="endPeer" class="dark wide">Disconnect nearby</button>',
    );
    $("endPeer").onclick = () => {
      peer.stop();
      close();
    };
    return;
  }
  if (channel) return fail("Disconnect the online room first.");
  if (
    !window.RTCPeerConnection ||
    !window.CompressionStream ||
    !window.DecompressionStream
  )
    return fail(
      "Nearby sync is unavailable in this browser. Use Scan for individual QR codes.",
    );
  show(
    "Nearby sync",
    `<p>Join the same Wi-Fi or hotspot. Turn Wi-Fi on even in airplane mode. Keep both screens awake. Allow local network access if prompted.</p>
 <p>Only pair in person with a trusted desk. Both phones automatically exchange <b>all saved records and future changes</b>. Disconnect or reload to stop. Saved copies remain.</p>
 <button id="invite" class="primary wide">Invite another phone</button>
 <button id="joinPeer" class="outline wide">Scan an invitation</button>
 <p>If your network blocks direct connections, use Scan for individual supply codes.</p>`,
  );
  function start() {
    const session = nearby(
      () => events,
      (list) => merge(list, true),
      (message, up) => {
        if (peer !== session) return;
        if (!up) peer = null;
        if (route === "desk") desk();
        else if (route === "dashboard") dashboard();
        if ($("pairFlow") || $("pairCode") || $("endPeer")) close();
        toast(message);
      },
    );
    peer = session;
    return session;
  }
  function error() {
    peer?.stop();
    if ($("pairFlow")) close();
    fail(
      "Pairing failed. Use a fresh invitation on the same Wi-Fi, or share individual QR codes.",
    );
  }
  async function displayCode(session, code, inviting) {
    if (session !== peer || !$("modal").open) return;
    show(
      inviting ? "Scan on phone two" : "Scan back on phone one",
      `<p>${inviting ? "On the other phone, open Nearby sync and scan this invitation." : "On the inviting phone, tap Scan reply and scan this code."}</p><canvas id="pairCode"></canvas>${inviting ? '<button class="dark wide" id="scanReply">Scan reply</button>' : "<p>Waiting for the first phone…</p>"}<p>Keep this code private. Pairing expires after two minutes.</p>`,
    );
    await paint($("pairCode"), code);
    if (inviting && $("scanReply"))
      $("scanReply").onclick = () =>
        pairScanner(async (data) => {
          await session.finish(data);
          if (peer === session && !session.active)
            show(
              "Connecting",
              '<p id="pairFlow">Waiting for the other phone. Keep both phones on the same network. If it blocks direct connections, close and use Scan.</p>',
            );
        }, "Scan the reply");
  }
  function pairScanner(callback, title) {
    scanner(async (data) => {
      try {
        await callback(data.trim());
      } catch {
        error();
      }
    }, title);
    $("help").id = "pairFlow";
  }
  $("invite").onclick = async () => {
    try {
      show("Creating invitation", '<p id="pairFlow">Checking local Wi-Fi…</p>');
      const session = start();
      await displayCode(session, await session.invite(), true);
    } catch {
      error();
    }
  };
  $("joinPeer").onclick = () =>
    pairScanner(async (data) => {
      show("Creating reply", '<p id="pairFlow">Checking local Wi-Fi…</p>');
      const session = start();
      await displayCode(session, await session.reply(data), false);
    }, "Scan the invitation");
}
function syncSetup() {
  if (peer) return localSync();
  show(
    "Encrypted catch-up",
    `<p>When internet returns, share this desk’s <b>entire log</b> with a trusted group. Anyone with the channel key can read and add records. Server copies are temporary.</p>
 <p>Only connect desks for the same operation. Disconnect before switching groups. Downloaded records stay on this desk.</p>
 <label>Shared channel key<input id="seed" spellcheck="false" autocomplete="off" maxlength="43" value="${esc(link)}" placeholder="Paste a key or generate one" ${channel ? "readonly" : ""}></label>
 ${channel ? '<button class="outline wide" id="copyKey">Copy key</button><button class="dark wide" id="off">Disconnect</button>' : '<button class="outline wide" id="gen">Generate key</button><button class="primary wide" id="on">Connect & sync all</button>'}
 <p>Connections last until you disconnect or reload. Keep the key to reconnect later.</p>`,
  );
  if (channel) {
    $("copyKey").onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        $("copyKey").textContent = "Copied";
      } catch {
        $("seed").select();
      }
    };
    $("off").onclick = () => {
      disconnect();
      close();
    };
  } else {
    $("gen").onclick = () => {
      $("seed").value = random(32);
    };
    $("on").onclick = async () => {
      const s = $("seed").value.trim();
      try {
        $("on").disabled = true;
        channel = await connect(
          s,
          () => events,
          (list) => merge(list, true),
          (status) => {
            connection = status;
            if ($("conn")) $("conn").textContent = status;
          },
        );
        link = s;
        close();
        desk();
      } catch {
        fail("Use the complete channel key.");
        $("on").disabled = false;
      }
    };
  }
}
function offerStatus(o) {
  return o.count && o.count < o.qty
    ? o.count + " of " + o.qty + " received"
    : o.qty + " " + o.state;
}
function comparison(target, records) {
  comparisonCode(records)
    .then((code) => {
      if (target.isConnected) target.textContent = code;
    })
    .catch(() => {
      target.textContent = "Unavailable";
    });
}
function invalidateReport() {
  if ($("shiftCode")) {
    $("shiftCode").textContent = "Records changed";
    $("csv").disabled = true;
    $("reportNote").textContent = "Reopen Shift handover for current totals.";
  }
}
function card(c, alternatives) {
  const mine = c.pub === id.pub;
  const delivered = c.arrived >= c.qty;
  const next = delivered
    ? "Pass the receipt back to the other desks."
    : mine
      ? c.pledged
        ? "Tap Received only after the supplies arrive."
        : "Show this QR to a volunteer. Scan their reply here."
      : c.offers.some((o) => o.pub === id.pub && o.state === "promised")
        ? "Show your offer to the requester or a relief team."
        : c.pledged
          ? "Take the updated QR back to the requesting desk."
          : "Show the QR at the warehouse or offer supplies yourself.";
  return `<article class="panel supply" data-id="${c.id}">
 <div class="bar"><small class="${c.urgent && !delivered ? "warn" : ""}">${delivered ? "DELIVERED" : c.urgent ? "HIGH PRIORITY" : "REQUEST"} · ${c.id.slice(0, 6)}</small><small>${new Date(c.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small></div>
 <h2>${c.qty} × ${esc(c.item)}</h2><h3>${esc(c.site)}</h3>${owner(c)}<p>${esc(c.note)}</p>
 <div class="progress"><i style="width:${Math.min(100, (c.arrived / c.qty) * 100)}%"></i><i style="width:${Math.min(100, (c.pledged / c.qty) * 100)}%"></i></div>
 <div class="numbers"><span>${c.open} open</span><span>${c.pledged} promised</span><span>${c.arrived} received</span></div>
 ${c.excess ? `<p class="warning">${c.excess} extra. Check with suppliers before dispatch. Only a supplier can withdraw its own offer.</p>` : ""}
 ${alternatives ? `<div class="alternative"><b>Other camps need this supply</b><ul>${alternatives.map((a) => `<li>${esc(a.site)} could use ${a.qty} from your offer. <button class="outline" data-act="move" data-to="${a.destination}">Review transfer</button></li>`).join("")}</ul>Verify stock, units and current needs first. No supplies have moved.</div>` : ""}
 ${c.offers.map((o) => `<div class="entry"><div><b>${offerStatus(o)}</b>${owner(o)}</div>${o.state === "promised" ? (mine ? `<button class="outline" data-act="received" data-offer="${o.id}">Received</button>` : o.pub === id.pub ? `<button class="outline" data-act="withdraw" data-offer="${o.id}">Withdraw</button>` : "") : ""}</div>`).join("")}
 ${c.excess ? "" : `<p class="nextAction">${next}</p>`}
 <div class="actions"><button class="dark" data-act="show">${icon("qr")} Show QR</button>
 ${!mine && c.open ? '<button class="outline" data-act="offer">Offer supplies</button>' : ""}</div>
 <details class="compareCopy"><summary>Compare this request <code></code></summary><p>Compare the code on both phones. If it differs, exchange missing updates or use Nearby sync. Matching codes compare saved records only.</p></details></article>`;
}
function reportDesk(cards) {
  const gaps = cards.filter((c) => c.open);
  const overlaps = cards.filter((c) => c.excess);
  const short = cards.filter((c) =>
    c.offers.some((o) => o.count && o.count < o.qty),
  );
  show(
    "Shift handover",
    `<section class="shiftCheck"><small>${icon("relay")} ${events.length} signed records</small><code id="shiftCode">Comparing…</code><p id="reportNote">Compare this code only if both phones should hold the same records. If it differs, sync and check again.</p></section><p>This phone only · ${cards.length} requests. A request can appear in several groups.</p>
 ${[
   ["Still needed", gaps, (c) => c.open],
   ["Extra offers or deliveries", overlaps, (c) => c.excess],
   [
     "Short deliveries",
     short,
     (c) => c.offers.reduce((n, o) => n + (o.count ? o.qty - o.count : 0), 0),
   ],
 ]
   .map(
     ([label, list, value]) =>
       `<h3>${label} (${list.length})</h3>${list.map((c) => `<div class="entry"><span>${esc(c.site)}</span><b>${value(c)} × ${esc(c.item)}</b></div>`).join("")}`,
   )
   .join("")}
 <p>CSV includes all local requests and camp names. Keep it private. It cannot restore signed records.</p>
 <button id="csv" class="dark wide">Download CSV</button>`,
  );
  comparison($("shiftCode"), events);
  $("csv").onclick = () => {
    const rows = [
      [
        "Request ID",
        "Camp",
        "Supply",
        "Priority",
        "Requested",
        "Promised",
        "Received",
        "Open",
        "Extra",
        "Short deliveries (units)",
      ],
      ...cards.map((c) => [
        c.id,
        c.site,
        c.item,
        c.urgent ? "High" : "Normal",
        c.qty,
        c.pledged,
        c.arrived,
        c.open,
        c.excess,
        c.offers.reduce((n, o) => n + (o.count ? o.qty - o.count : 0), 0),
      ]),
    ];
    const quote = (v) =>
      '"' +
      String(v)
        .replace(/^([\s]*[=+@-])/, "'$1")
        .replaceAll('"', '""') +
      '"';
    const url = URL.createObjectURL(
      new Blob(
        ["\ufeff", rows.map((row) => row.map(quote).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "blackout-" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
}
function desk() {
  if (!id) {
    app.innerHTML = "<h2>Opening secure storage…</h2>";
    return;
  }
  const previousSearch = $("findCamp")?.value || "";
  const previousStatus = $("filter")?.value || "all";
  const cards = fold(events);
  const options = matches(cards, id.pub);
  app.innerHTML = `<div class="title"><div><button id="profileBtn" class="tag">${esc(alias)} · ${finger(id)} ✎</button><h1>Field desk</h1></div>${cards.length ? `<div class="actions"><button class="outline" id="scan">${icon("scan")} Scan</button><button class="primary" id="new">${icon("add")} New request</button></div>` : ""}</div>
 <button id="nearby" class="outline wide">${icon("sync")} ${peer?.active ? "Nearby connected · Manage" : peer ? "Pairing…" : "Nearby sync"}<span id="localPending">${peer?.waiting ? " · " + peer.waiting + " awaiting confirmation" : ""}</span></button>
 <div class="bar loghead"><small>${cards.length} ${cards.length === 1 ? "request" : "requests"} · ${events.length} records</small><button id="sync">${icon("sync")}<span id="conn">${peer?.active ? "Direct" : esc(connection)}</span> · Sync</button></div>
 ${cards.length ? `<button id="handover"><span><b>Shift handover</b><br>${cards.filter((c) => c.open).length} with open needs · ${cards.filter((c) => c.excess).length} with surplus</span>View report →</button>` : ""}
 ${cards.length > 1 ? `<div class="requestFilter"><input type="search" id="findCamp" aria-label="Search camps and supplies" placeholder="Search camps and supplies"><select id="filter" aria-label="Request status"><option value="all">All requests</option><option value="open">Still needed</option><option value="extra">Overlapping offers</option><option value="waiting">Awaiting delivery</option><option value="done">Delivered</option></select></div><p id="noCards" hidden>No matching requests. Change the search or status.</p>` : ""}
 <section class="cards">${cards.map((c) => card(c, options.get(c.id))).join("")}</section>
 ${
   cards.length
     ? ""
     : `<div class="empty panel"><h2>Start a handoff</h2><p>Choose what you have in front of you.</p>
 <div class="roles"><button id="new">${icon("box")}<b>Our camp needs supplies</b><span>Create a request and show its QR to a volunteer.</span><strong>New request →</strong></button>
 <button id="scan">${icon("scan")}<b>I have a QR code</b><span>Read a request, offer or receipt with a camera or saved image.</span><strong>Scan a code →</strong></button></div><button class="outline" id="setup">Set up another phone ${icon("phone")}</button></div>`
 }
 <p class="hint">For supply coordination only. This cannot contact emergency services. QR codes are public. Use desk aliases and public pickup points. Device signatures cannot verify someone’s real identity.</p>`;
  const grouped = new Map();
  for (const record of events) {
    if (!grouped.has(record.root)) grouped.set(record.root, []);
    grouped.get(record.root).push(record);
  }
  app
    .querySelectorAll(".supply")
    .forEach((row) =>
      comparison(
        row.querySelector(".compareCopy code"),
        grouped.get(row.dataset.id),
      ),
    );
  $("profileBtn").onclick = setAlias;
  if ($("findCamp")) {
    const apply = () => {
      const term = $("findCamp").value.trim().toLowerCase();
      const state = $("filter").value;
      const rows = app.querySelectorAll("article.supply");
      let visible = 0;
      cards.forEach((c, i) => {
        const ok = {
          all: true,
          open: c.open,
          extra: c.excess,
          waiting: c.pledged && c.arrived < c.qty,
          done: c.arrived >= c.qty,
        }[state];
        rows[i].hidden =
          !ok ||
          ![c.site, c.item, c.desk].some((s) => s.toLowerCase().includes(term));
        if (!rows[i].hidden) visible++;
      });
      $("noCards").hidden = visible > 0;
    };
    $("findCamp").oninput = apply;
    $("filter").onchange = apply;
    $("findCamp").value = previousSearch;
    $("filter").value = previousStatus;
    apply();
  }
  if ($("handover")) $("handover").onclick = () => reportDesk(cards);
  $("new").onclick = create;
  $("scan").onclick = () => scanner();
  $("nearby").onclick = localSync;
  $("sync").onclick = syncSetup;
  if ($("setup")) {
    $("setup").onclick = $("ready").onclick;
  }
  app.onclick = (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const c = cardFor(b.closest("article").dataset.id);
    if (b.dataset.act === "show") display(c.id);
    else if (b.dataset.act === "move") reviewTransfer(c, b.dataset.to);
    else
      action(
        c,
        b.dataset.act,
        c.offers.find((o) => o.id === b.dataset.offer),
      );
  };
}
function dashboard() {
  const cards = fold(events);
  const tabs = [
    ["All", () => true],
    ["Open", (c) => c.open],
    ["Promised", (c) => c.pledged],
    ["Surplus", (c) => c.excess],
  ];
  const selected = Number(
    document.querySelector(".queueTabs [aria-pressed=true]")?.dataset.filter ||
      0,
  );
  app.innerHTML = `<section class="overview">
 <div class="dispatch"><div><small>${icon("relay")} ${esc(alias)}</small><h1>Dashboard</h1><p>${cards.length} ${cards.length === 1 ? "request" : "requests"} on this phone</p></div>
 <a href="#lab" aria-label="Open the flood drill"><img src="./island.webp" alt=""><span>Flood drill ↗</span></a></div>
 <div class="quick">${[
   ["new", "add", "New request", "Ask for supplies"],
   ["scan", "scan", "Scan QR", "Import a handoff"],
   ["nearby", "sync", "Nearby sync", "Pair two phones"],
 ]
   .map(
     ([key, symbol, title, note]) =>
       `<a href="#desk" data-tool="${key}">${icon(symbol)}<div><b>${title}</b><p>${note}</p></div>${icon("arrow")}</a>`,
   )
   .join("")}</div>
 <div class="bar queueTitle"><h2>Requests</h2><a href="#desk">Field desk ↗</a></div>
 <div class="queueTabs" role="group" aria-label="Filter requests">${tabs.map(([label, test], i) => `<button data-filter="${i}">${label} <span>${cards.filter(test).length}</span></button>`).join("")}</div>
 <div id="queue" aria-live="polite"></div></section>`;
  const buttons = [...app.querySelectorAll("[data-filter]")];
  function filter(i) {
    buttons.forEach((b, index) =>
      b.setAttribute("aria-pressed", String(i === index)),
    );
    const list = cards.filter(tabs[i][1]);
    $("queue").innerHTML = list.length
      ? list
          .map(
            (c) =>
              `<a href="#desk" data-record="${c.id}"><div><b>${esc(c.site)}</b><p>${c.qty} × ${esc(c.item)}</p></div><div><b>${c.arrived} received</b><p>${c.pledged} promised · ${c.open} open${c.excess ? " · " + c.excess + " extra" : ""}</p></div>${icon("arrow")}</a>`,
          )
          .join("")
      : `<div class="quiet">${icon("box")}<div><b>${["No requests yet", "No open needs", "No pending deliveries", "No surplus"][i]}</b><p>${cards.length ? "Try a different filter." : "Create a request or scan a code to get started."}</p></div></div>`;
  }
  buttons.forEach((b, i) => (b.onclick = () => filter(i)));
  filter(selected);
  app.onclick = (e) => {
    const link = e.target.closest("[data-tool],[data-record]");
    if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey)
      pendingTool = link.dataset.tool || link.dataset.record;
  };
}
let pendingTool = "";
async function navigate() {
  close();
  dispose();
  endPage();
  app.onclick = null;
  route = location.hash.slice(1) || "home";
  if (!["dashboard", "desk", "lab", "guide", "privacy", "home"].includes(route))
    route = "home";
  const oldTab = document
    .querySelector('nav [aria-current="page"]')
    ?.getBoundingClientRect();
  document.body.dataset.page = route;
  document.querySelector("nav").innerHTML = (
    route === "home"
      ? [
          ["lab", "Flood drill"],
          ["guide", "Field guide"],
        ]
      : [
          ["dashboard", "Dashboard"],
          ["desk", "Field desk"],
          ["lab", "Flood drill"],
          ["guide", "Guide"],
        ]
  )
    .map(([key, label]) => `<a href="#${key}">${label}</a>`)
    .join("");
  const tool = pendingTool;
  pendingTool = "";
  document
    .querySelectorAll("nav a")
    .forEach((a) =>
      a.setAttribute("aria-current", a.hash === "#" + route ? "page" : "false"),
    );
  const active = document.querySelector('nav [aria-current="page"]');
  if (
    oldTab &&
    active &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    const next = active.getBoundingClientRect();
    active.animate(
      [
        {
          transform: `translateX(${oldTab.left - next.left}px) scaleX(${oldTab.width / next.width})`,
          transformOrigin: "left",
        },
        { transform: "none", transformOrigin: "left" },
      ],
      { duration: 260, easing: "ease-out", pseudoElement: "::after" },
    );
  }
  const titles = {
    dashboard: "Dashboard",
    guide: "Field guide",
    privacy: "Privacy policy",
    desk: "Field desk",
    lab: "Flood drill",
  };
  document.title =
    (titles[route] || "Offline relief coordination") + " | BLACKOUT";
  window.scrollTo(0, 0);
  if (route === "desk" || route === "dashboard") {
    try {
      if (!id) {
        id = await myKey();
        alias =
          localStorage.getItem("bo-label") || "Desk " + finger(id).slice(-4);
      }
      events = await all();
      if (route === "desk") {
        desk();
        if (["new", "nearby", "scan"].includes(tool)) $(tool)?.click();
        else if (tool) {
          const row = [...app.querySelectorAll(".supply")].find(
            (row) => row.dataset.id === tool,
          );
          if (row) {
            row.tabIndex = -1;
            row.focus();
            row.scrollIntoView({ block: "center" });
          }
        }
      } else if (route === "dashboard") dashboard();
    } catch {
      app.innerHTML =
        "<h2>Local storage unavailable</h2><p>Use a modern browser on HTTPS with site data enabled.</p>";
    }
    return;
  }
  if (route === "guide" || route === "privacy") {
    app.innerHTML = route === "guide" ? guide : privacy;
    return;
  }
  if (route === "lab") endPage = await lab();
  else {
    endPage = home(app);
    if (location.hash === "#learn") $("learn").click();
    if (location.hash === "#handoff") $("trace").scrollIntoView();
  }
  const el = $("map") || $("orbit");
  if (el)
    $("orbit").onclick = async () => {
      show(
        "Flood valley",
        `<div id="valley"><canvas id="world" aria-label="Interactive flood relief route"></canvas><img id="still" hidden alt=""><span id="location3d">Loading terrain…</span></div>
 <div class="views"><button id="fly">Pause</button><button>Overview</button><button>River Camp</button><button>Warehouse</button><button>Hill Camp</button></div><div class="views extras"><button id="render3d">Blender render</button><button id="overlay3d" aria-pressed="false">Show route</button></div><p>Drag to orbit · Pinch or scroll to zoom. This fictional route demonstrates a handoff.</p>`,
      );
      const canvas = $("world");
      try {
        const scene = await import("./world.js");
        if (canvas.isConnected) await scene.openWorld(canvas);
      } catch {
        if (!canvas.isConnected) return;
        $("location3d").hidden =
          $("fly").hidden =
          $("overlay3d").hidden =
          $("render3d").hidden =
            true;
        $("still").hidden = false;
        $("valley").parentElement.querySelector("p").textContent =
          "Live 3D is unavailable here. Select a location to view a Blender render.";
        const tabs = [
          ...document.querySelectorAll(".views:not(.extras) button"),
        ].slice(1);
        tabs.forEach(
          (tab, i) =>
            (tab.onclick = () => {
              $("still").src =
                "./" +
                ["overview", "RiverCamp", "Warehouse", "HillCamp"][i] +
                ".webp";
              $("still").alt = tab.textContent;
              tabs.forEach((b) =>
                b.setAttribute("aria-pressed", String(b === tab)),
              );
            }),
        );
        tabs[0].click();
      }
    };
  if (el)
    import("./terrain.js")
      .then((m) => {
        if (el.isConnected) dispose = m.terrain(el.closest(".journey") || el);
      })
      .catch(() => {});
}
if (changes)
  changes.onmessage = async (e) => {
    if (e.data === "clear") disconnect();
    events = await all();
    invalidateReport();
    if (route === "desk") desk();
    else if (route === "dashboard") dashboard();
    peer?.flush();
    channel?.sync();
  };
window.addEventListener("hashchange", navigate);
navigate();
