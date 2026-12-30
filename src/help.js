const topics = [
  [
    "Prepare both phones",
    [
      "Open BLACKOUT online. Tap the status at the top to show the setup QR for the second phone.",
      "Wait for <b>Offline ready</b> on both phones. For the full 3D drill, tap that status and wait for <b>3D saved</b>.",
      "Turn on airplane mode and reload. Use the same browser and avoid private tabs.",
    ],
  ],
  [
    "Pass a request by QR",
    [
      "<b>Camp</b> · Tap <b>New request</b>. Enter River Camp, blankets and 200. Show the QR.",
      "<b>Warehouse</b> · Tap <b>Scan → Start camera</b>. Confirm the details and device code with the sender before saving.",
      "<b>Warehouse</b> · Select <b>Offer supplies</b>. Enter the quantity and show the updated QR.",
      "<b>Camp</b> · Scan the offer. Tap <b>Received</b> when supplies arrive. Show the receipt QR to the supplier.",
    ],
  ],
  [
    "Sync nearby phones",
    [
      "Only pair trusted phones. <b>All records sync both ways.</b>",
      "Join the same Wi-Fi or hotspot. In airplane mode, turn Wi-Fi back on.",
      "On both phones open <b>Field desk → Nearby sync</b>.",
      "<b>Phone 1</b> · Tap <b>Invite another phone</b>.",
      "<b>Phone 2</b> · Select <b>Scan an invitation</b> and scan phone 1.",
      "<b>Phone 1</b> · Tap <b>Scan reply</b> and scan phone 2.",
      "Wait for <b>Nearby connected</b>. Keep both screens awake and tabs open. Compare totals before disconnecting.",
      "Pair again after a reload or disconnect. If the network blocks pairing, use individual QR codes.",
    ],
  ],
  [
    "Move updates between distant desks",
    [
      "Each phone keeps its own copy. A scan updates only the receiving phone.",
      "Save the request. Use <b>Show QR</b> at the warehouse and bring the updated codes back.",
      "Scan every numbered code. Repeats are safe. If the camera struggles, use <b>Read QR image</b> with a saved copy.",
    ],
  ],
  [
    "Record a short delivery",
    [
      "Update both phones online before a drill so they can read short receipts.",
      "<b>More coming?</b> Wait until the shipment is complete.",
      "<b>Final delivery?</b> Sign for the actual count. This closes the offer and updates the gap.",
      "<b>Nothing arrived?</b> Ask the supplier to withdraw the offer.",
    ],
  ],
  [
    "Resolve overlapping offers",
    [
      "Exchange all updated codes before dispatch to reveal excess stock. Only the original supplier can withdraw an offer.",
      "On the supplying phone, use <b>Review transfer</b> to check other camps with the same supply label.",
      "Verify units, current needs and that stock has not left. Sign the revised offers.",
      "Scan every updated QR at each affected desk. Missing records can give incorrect totals.",
    ],
  ],
  [
    "Hand over a shift",
    [
      "Compare the code below the same request on both phones. Different codes mean the saved records differ. Exchange missing codes in both directions.",
      "Use the Shift handover code to compare entire desks. A match cannot prove physical delivery or reveal an update neither phone has seen.",
      "Scan missing updates first. Reports only include records on this phone.",
      "Open <b>Shift handover</b> to review open requests and download a CSV.",
    ],
  ],
];
export const guide = `
<article class="reading fieldGuide">
<a href="#home">← Home</a>
<h1>How to use BLACKOUT</h1>
<div class="actions"><a href="#learn" id="guidePractice" class="dark">Practice a handoff ↗</a><a href="#desk">Open field desk ↗</a></div>
<aside><b>Routine supplies only</b><br>Use approved trips. Never cross floodwater to carry a message.</aside>
${topics.map(([title, items], i) => `<details ${i === 0 ? "open" : ""}><summary><span>0${i + 1}</span>${title}</summary><ol>${items.map((item) => `<li>${item}</li>`).join("")}</ol></details>`).join("")}
<p>This prototype can’t call for help or guarantee delivery. Keep a backup plan for urgent needs.</p>
<div class="actions"><a class="dark" href="#lab">Try the flood drill</a><a class="outline" href="#privacy">Privacy policy</a></div>
</article>`;
export const privacy = `
<article class="reading">
<a href="#home">← Home</a>
<h1>Privacy policy</h1>
<p>Use public desk names and meeting points. Anyone who sees or photographs a supply QR can read it. Leave out personal names, phone numbers, medical information and private addresses.</p>
<h2>What stays on your device</h2>
<p>BLACKOUT stores your desk label, signing key, requests, offers and receipts in your browser. A service worker saves the app for offline use. The demo uses temporary records separate from your field desk.</p>
<p>The scanner processes camera frames and imported images on your device. BLACKOUT does not upload the images, request GPS access or use advertising trackers. The flood exercise uses fictional camps and simulated deliveries.</p>
<h2>What others can see</h2>
<p>Shared codes contain the request details, times, desk labels, public keys and signatures, plus the selected offer and any receipt or withdrawal. A signature establishes which device key signed an update. It cannot verify a person’s identity or prove a delivery happened.</p>
<h2>Nearby sync</h2>
<p>Pairing shares network connection details with the other phone. Keep both invitation and reply private. Paired browsers exchange all existing and new signed records directly using an encrypted WebRTC channel. No relay server is configured for this mode. Only pair with trusted people. Either desk can retain and later share the records.</p>
<h2>What happens online</h2>
<p>When you load the site, the hosting provider receives connection information such as your IP address. The relay also uses network addresses for rate limits. <a href="https://render.com/privacy" rel="noopener" target="_blank">Render’s privacy policy ↗</a></p>
<p>Choosing <b>Connect &amp; sync all</b> shares your entire desk, including imported records, with the channel. Records are encrypted in your browser. Everyone with the channel key can read and contribute. The server sees encrypted records, access credentials derived from the key, record counts and timing. Keep the channel key private.</p>
<p>The relay keeps channels in memory for up to 24 hours from creation, or until a restart. Connected devices can upload their copies again. Disconnecting stops future sync on this device.</p>
<h2>How to delete your copy</h2>
<p>In <a href="#desk">Field desk</a>, tap your desk name, then <b>Clear local records</b>. This keeps your label and key. To remove both, clear this site’s data in your browser. You will lose the ability to sign for outstanding requests with that key. Copies on other devices, screenshots and downloaded files remain.</p>
<p>For questions, contact <a href="https://github.com/advaitjha111-spec/blackout/issues">the project maintainer</a>. Issues are public. Never post a QR image, channel key or private details.</p>
</article>`;
