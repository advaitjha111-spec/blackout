import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { map, $, icon, show, close, toast, fail, esc, finger } from "./ui.js";
import { random, fold, frames, sign, read } from "./relay.js";
import { myKey, all, save, clear } from "./store.js";
import { paint, scan, capture } from "./qr.js";
import { connect } from "./sync.js";
import { lab } from "./lab.js";

const app = $("app");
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
  endLab = () => {};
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
if ("serviceWorker" in navigator && !import.meta.env.DEV) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      cache = true;
      network();
    })
    .catch(network);
} else network();
$("ready").onclick = async () => {
  show(
    "Phone setup",
    `<div class="setup"><canvas id="install"></canvas><div><small>${cache ? "APP CACHED" : "CACHE NOT CONFIRMED"}</small>
 <p>Open this address on every phone while online. Wait for <b>Offline ready</b> on each device before disconnecting.</p>
 <p class="break">${esc(location.origin + location.pathname)}</p></div></div><p>Turn on airplane mode and reload. Use <b>Field desk → Scan</b> to receive packets. The regular camera app can open this setup link, but only BLACKOUT reads supply packets.</p><p>Stay in the same browser. Private browsing, clearing site data or switching to a different browser can lose access to your device key.</p>`,
  );
  await paint($("install"), location.origin + location.pathname + "#desk");
};
$("guide").onclick = () =>
  show(
    "Run a relay",
    `<ol class="guide">
<li><b>Load before the outage.</b> Open this app on each phone. Tap the status in the header for a setup QR. You can also use Relay lab on one screen.</li>
<li><b>Request.</b> At Gate 3, open Field desk. Request 12 torches and show the QR.</li>
<li><b>Carry.</b> A volunteer scans the QR, checks the desk fingerprint, saves the signed record and walks to the depot. Show the saved QR there.</li>
<li><b>Promise.</b> The depot scans it and offers a quantity. Carry the updated QR back. Scan every numbered frame if there are multiple offers.</li>
<li><b>Confirm.</b> Once supplies arrive, only the requesting device can confirm receipt. Show the new QR to return proof.</li>
</ol><a class="dark" href="#lab" id="tryLab">Try the relay lab →</a>`,
  );
$("privacy").onclick = () =>
  show(
    "Privacy & limits",
    `<p>This prototype coordinates supplies between volunteers. It cannot contact emergency services, locate people or guarantee delivery. Use an independent backup for important operations.</p><p>QR packets are readable by anyone who sees them. Use public pickup points and desk labels. Do not include people’s names, medical details or private locations.</p><p>Each browser keeps a signing key and signed records in IndexedDB. A signature ties an action to a device. Check its short fingerprint in person before trusting the desk label. Different browsers have different identities.</p><p>Shared sync is optional. Anyone with the channel key can read its encrypted records and contribute. Sync copies the entire desk into that channel. Server caches expire in 24 hours or at restart. Local copies remain until cleared. Previously shared copies cannot be recalled.</p>`,
  );
$("close").onclick = close;
$("modal").onclose = () => {
  camera?.();
  camera = null;
  $("inside").replaceChildren();
};
$("modal").addEventListener("click", (e) => {
  if (e.target.closest("#tryLab")) close();
});
async function home() {
  app.innerHTML = `<div class="hero">
 <section class="intro"><small class="tag"><i></i> OFFLINE SUPPLY RELAY</small>
 <h1>No signal.<br>Pass it <em>on.</em></h1>
 <p>Move supply requests between phones with a QR code. A volunteer carries the message, even when the network is down.</p>
 <div class="actions"><a href="#desk" class="primary">Open field desk ${icon("arrow")}</a><a href="#lab" class="outline">${icon("play")} Try a relay</a></div>
 </section>${map()}</div>
 <div class="how"><div class="bar"><h2>How it travels</h2><small>NO SIM · NO WI-FI · NO ACCOUNT</small></div>
 <div class="flow">${[
   ["paper", "Request", "A desk signs a supply request on its own device."],
   ["qr", "Carry", "A volunteer scans the code and passes it on in person."],
   [
     "check",
     "Confirm",
     "The requester signs for delivery. Repeat scans count once.",
   ],
 ]
   .map(
     ([i, t, c], k) =>
       `<section><div class="badge">${icon(i)}</div><div><h3>${t}</h3><p>${c}</p></div><small>0${k + 1}</small></section>`,
   )
   .join("")}</div></div>`;
}
function setAlias() {
  show(
    "Name this desk",
    `<form id="profile"><label>Public desk label<input maxlength="30" required id="name" placeholder="e.g. North depot" value="${esc(alias)}"></label>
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
async function merge(list, remote = false) {
  const fresh = list.filter((f) => !events.some((e) => e.id === f.id));
  if (!fresh.length) return 0;
  await save(fresh);
  events = await all();
  changes?.postMessage("reload");
  if (route === "desk") desk();
  if (!remote) channel?.sync();
  return fresh.length;
}
function create() {
  show(
    "New request",
    `<form id="request">
 <label>Requesting desk<input id="by" required maxlength="32" placeholder="Gate staff" value="${esc(alias)}"></label>
 <label>Public pickup point<input id="site" required maxlength="54" placeholder="Gate 3"></label>
 <div class="duo"><label>Supply<input id="item" required maxlength="44" placeholder="Torches"></label>
 <label>Quantity<input id="qty" required type="number" min="1" max="9999" inputmode="numeric" value="1"></label></div>
 <label>Note <small>OPTIONAL</small><input id="note" maxlength="95" placeholder="e.g. With batteries"></label>
 <label class="tick"><input type="checkbox" id="urgent"> Mark as high priority</label>
 <p>Visible to anyone with the QR. Keep personal details out.</p>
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
      display(f.id);
    } catch (e) {
      fail(e.message);
      go.disabled = false;
    }
  };
}
const cardFor = (rid) => fold(events).find((f) => f.id === rid);
function display(rid, focus) {
  const c = cardFor(rid);
  if (!c) return fail("This request is no longer stored.");
  const list = frames(c, events);
  let i = Math.max(
    0,
    c.offers.findIndex((o) => o.id === focus),
  );
  show(
    "Pass this QR",
    `<p><b>${c.qty} × ${esc(c.item)}</b> · ${esc(c.site)}</p>
 <canvas id="packet"></canvas>
 <div id="pages" class="bar"><button id="back">←</button><small id="position"></small><button id="forward">→</button></div>
 <p id="caption"></p><p>Use <b>Field desk → Scan</b> on the next phone. Keep the entire white border visible.</p>
 <div class="actions"><button id="copy" class="outline">Copy packet</button><button id="download" class="dark">Save QR ↓</button></div>`,
  );
  function draw() {
    $("pages").hidden = list.length === 1;
    $("back").disabled = i === 0;
    $("forward").disabled = i === list.length - 1;
    $("position").textContent = "Scan each · " + (i + 1) + " / " + list.length;
    const o = c.offers[i];
    $("caption").textContent = o
      ? o.desk + " · " + o.qty + " " + o.state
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
    const list = await read(payload.trim());
    const [first, ...rest] = list;
    if (
      first.kind !== "need" ||
      rest.some((f) => f.root !== first.id) ||
      (rest.length &&
        (rest[0].kind !== "offer" ||
          (rest[1] &&
            (rest[1].offer !== rest[0].id ||
              rest[1].pub !==
                (rest[1].kind === "received" ? first.pub : rest[0].pub)))))
    )
      throw Error("Inconsistent record chain");
    const diff = list.filter((f) => !events.some((e) => e.id === f.id));
    show(
      diff.length ? "Review handoff" : "Already on this desk",
      `<small class="safe">✓ SIGNATURES VERIFIED</small>
  <h3>${first.qty} × ${esc(first.item)} · ${esc(first.site)}</h3><p>${esc(first.note)}</p>
  ${list.map((f) => `<div class="entry"><b>${esc(f.kind)} ${f.qty || ""}</b>${owner(f)}</div>`).join("")}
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
function scanner() {
  show(
    "Scan a handoff",
    `<video id="camera" muted playsinline></video>
 <p id="help">Centre a BLACKOUT QR in the camera. Frames stay on your phone.</p>
 <button id="cam" class="dark wide">${icon("scan")} Start camera</button>
 <button id="photo" class="outline wide">Read QR image</button><input id="image" type="file" accept="image/*" hidden>
 <details><summary>Paste packet text</summary><textarea id="raw" rows="3" placeholder="BR1:…" maxlength="2600"></textarea><button id="decode" class="dark">Verify packet</button></details>`,
  );
  $("cam").onclick = async () => {
    $("cam").disabled = true;
    try {
      camera?.();
      camera = await scan(receive, fail);
    } catch {
      fail("Allow camera access on HTTPS, or use a saved QR photo.");
    } finally {
      if ($("cam")) $("cam").disabled = false;
    }
  };
  $("photo").onclick = () => $("image").click();
  $("image").onchange = async (e) => {
    camera?.();
    try {
      const file = e.target.files[0];
      if (!file || file.size > 15000000) throw Error();
      const img = await createImageBitmap(file);
      const payload = capture(img);
      img.close();
      if (!payload) throw Error();
      await receive(payload);
    } catch {
      fail(
        "No readable QR. Try a sharp, tightly framed photo with a white border.",
      );
    }
    e.target.value = "";
  };
  $("decode").onclick = () => receive($("raw").value);
}
function action(c, kind, offer) {
  const giving = kind === "offer";
  const title = giving
    ? "Offer supplies"
    : kind === "received"
      ? "Confirm delivery"
      : "Withdraw offer";
  show(
    title,
    `<form id="update"><p>${c.qty} × ${esc(c.item)} for ${esc(c.site)}</p>
 ${giving ? `<label>Offering desk<input id="by" required maxlength="32" value="${esc(alias)}" placeholder="Depot"></label><label>Supply quantity<input id="qty" type="number" min="1" max="${c.open}" value="${c.open}" required></label>` : `<p>${kind === "received" ? "Sign only after you physically receive" : "Remove your pledge of"} <b>${offer.qty} units</b> from ${esc(offer.desk)}. This action creates a permanent signed record.</p>`}
 <button class="primary wide">${title}</button></form>`,
  );
  $("update").onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      const name = giving ? $("by").value.trim() : alias;
      const f = await sign(
        id,
        name,
        kind,
        c.id,
        giving ? +$("qty").value : offer.id,
      );
      if (giving) {
        alias = name;
        localStorage.setItem("bo-label", alias);
      }
      await merge([f]);
      display(c.id, giving ? f.id : offer.id);
    } catch (err) {
      fail(err.message);
      e.submitter.disabled = false;
    }
  };
}
function disconnect() {
  channel?.disconnect();
  channel = null;
  link = "";
  connection = "Local only";
  if (route === "desk") desk();
}
function syncSetup() {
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
function card(c) {
  const mine = c.pub === id.pub;
  const delivered = c.arrived >= c.qty;
  return `<article class="panel supply" data-id="${c.id}">
 <div class="bar"><small class="${c.urgent && !delivered ? "warn" : ""}">${delivered ? "DELIVERED" : c.urgent ? "HIGH PRIORITY" : "REQUEST"} · ${c.id.slice(0, 6)}</small><small>${new Date(c.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small></div>
 <h2>${c.qty} × ${esc(c.item)}</h2><h3>${esc(c.site)}</h3>${owner(c)}<p>${esc(c.note)}</p>
 <div class="progress"><i style="width:${Math.min(100, (c.arrived / c.qty) * 100)}%"></i><i style="width:${Math.min(100, (c.pledged / c.qty) * 100)}%"></i></div>
 <div class="numbers"><span>${c.open} open</span><span>${c.pledged} promised</span><span>${c.arrived} received</span></div>
 ${c.excess ? `<p class="warning">${c.excess} extra. Check with suppliers before dispatch. Only a supplier can withdraw its own offer.</p>` : ""}
 ${c.offers.map((o) => `<div class="entry"><div><b>${o.qty} ${o.state}</b>${owner(o)}</div>${o.state === "promised" ? (mine ? `<button class="outline" data-act="received" data-offer="${o.id}">Received</button>` : o.pub === id.pub ? `<button class="outline" data-act="withdraw" data-offer="${o.id}">Withdraw</button>` : "") : ""}</div>`).join("")}
 <div class="actions"><button class="dark" data-act="show">${icon("qr")} Show QR</button>
 ${!mine && c.open ? '<button class="outline" data-act="offer">Offer supplies</button>' : ""}</div></article>`;
}
function desk() {
  if (!id) {
    app.innerHTML = "<h2>Opening secure storage…</h2>";
    return;
  }
  const cards = fold(events);
  app.innerHTML = `<div class="title"><div><button id="profileBtn" class="tag">${esc(alias)} · ${finger(id)} ✎</button><h1>Field desk<span>.</span></h1></div><div class="actions"><button class="outline" id="scan">${icon("scan")} Scan</button><button class="primary" id="new">${icon("add")} New request</button></div></div>
 <div class="bar loghead"><small>${cards.length} REQUESTS &nbsp; / &nbsp; ${events.length} RECORDS</small><button id="sync">${icon("sync")}<span id="conn">${esc(connection)}</span> · Sync</button></div>
 <section class="cards">${cards.map(card).join("")}</section>
 ${cards.length ? "" : `<div class="empty panel"><div class="badge">${icon("box")}</div><h2>Your desk is empty.</h2><p>Request supplies here, or scan another desk’s QR to carry their request. Everything saves on this device.</p><button class="outline" id="setup">Set up another phone ${icon("phone")}</button></div>`}
 <p class="hint">QR codes are public. Use desk aliases and public pickup points. Device signatures cannot verify someone’s real identity.</p>`;
  $("profileBtn").onclick = setAlias;
  $("new").onclick = create;
  $("scan").onclick = scanner;
  $("sync").onclick = syncSetup;
  if ($("setup")) $("setup").onclick = $("ready").onclick;
  app.onclick = (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const c = cardFor(b.closest("article").dataset.id);
    if (b.dataset.act === "show") display(c.id);
    else
      action(
        c,
        b.dataset.act,
        c.offers.find((o) => o.id === b.dataset.offer),
      );
  };
}
async function navigate() {
  close();
  dispose();
  endLab();
  app.onclick = null;
  route = location.hash.slice(1) || "home";
  document
    .querySelectorAll("nav a")
    .forEach((a) =>
      a.setAttribute("aria-current", a.hash === "#" + route ? "page" : "false"),
    );
  window.scrollTo(0, 0);
  if (route === "desk") {
    try {
      if (!id) {
        id = await myKey();
        alias =
          localStorage.getItem("bo-label") || "Desk " + finger(id).slice(-4);
      }
      events = await all();
      if (route === "desk") desk();
    } catch {
      app.innerHTML =
        "<h2>Local storage unavailable</h2><p>Use a modern browser on HTTPS with site data enabled.</p>";
    }
    return;
  }
  if (route === "lab") endLab = await lab();
  else home();
  const el = $("map");
  if (el)
    import("./terrain.js")
      .then((m) => {
        if (el.isConnected) dispose = m.terrain(el);
      })
      .catch(() => {});
}
if (changes)
  changes.onmessage = async (e) => {
    if (e.data === "clear") disconnect();
    events = await all();
    if (route === "desk") desk();
    channel?.sync();
  };
window.addEventListener("hashchange", navigate);
navigate();
