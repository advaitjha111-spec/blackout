export const $ = (id) => document.getElementById(id);
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const icons = {
  scan: "M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M4 12h16M8 8h.01M16 8h.01M8 16h.01M16 16h.01",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  play: "M7 4v16l13-8z",
  add: "M12 4v16M4 12h16",
  phone: "M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2",
  relay: "M12 20V9M9 12l3-3 3 3M8 17a6 6 0 1 1 8 0M5 20a10 10 0 1 1 14 0",
  sync: "M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6M4 14a8 8 0 0 0 14 3l3-3m0 6v-6h-6",
  check: "m4 12 5 5L20 6",
  paper: "M5 2h10l4 5v15H5zM9 12h6M9 16h4M14 3v5h5",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v4h4v3m-7-1v1m7-7v1",
  box: "m3 7 9-5 9 5v10l-9 5-9-5zm0 0 9 5 9-5m-9 5v10M7 5l9 5",
  shield: "M12 2 3 6v5c0 6 4 9 9 11 5-2 9-5 9-11V6zM8 12l3 3 5-6",
};
export const icon = (n) =>
  `<svg aria-hidden="true" width="19" height="19" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[n]}"/></svg>`;
let timer;
export function toast(t) {
  $("toast").hidden = false;
  $("toast").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3900);
}
export function show(title, html) {
  $("dialogTitle").textContent = title;
  $("inside").innerHTML = html + '<p id="error" role="alert"></p>';
  if (!$("modal").open) $("modal").showModal();
}
export function fail(s) {
  if ($("error") && $("modal").open) $("error").textContent = s;
  else toast(s);
}
export const close = () => $("modal").close();
export const finger = (f) => f.pub.slice(-7);
export function map() {
  return `<div class="terrain" id="map" aria-label="Illustrative relay route from gate via courier to depot">
 <canvas aria-hidden="true"></canvas>
 <div class="mapGrid"></div>
 <svg class="route" viewBox="0 0 600 440" preserveAspectRatio="none" fill="none">
 <path id="leg1" d="M100 297 Q120 108 300 182"/><path id="leg2" d="M300 182 Q480 252 506 102"/>
 <circle r="6" fill="#ff5018"><animateMotion dur="5s" repeatCount="indefinite" path="M100 297 Q120 108 300 182 Q480 252 506 102"/></circle>
 </svg>
 <div class="pin a"><span>A</span><b>Gate 3</b></div>
 <div class="pin b"><span>B</span><b>Courier</b></div>
 <div class="pin c"><span>C</span><b>Depot</b></div>
 <span class="tag mapTag"><i></i> RELAY SIMULATION</span><div class="north">N<span>↑</span></div>
 <span class="tag mapBottom">03 DEVICES &nbsp; / &nbsp; 02 HOPS</span>
 </div>`;
}
