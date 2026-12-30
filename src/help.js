export const guide = `
<article class="reading">
<a href="#home">← Home</a>
<h1>How to use BLACKOUT</h1>
<a href="#learn" id="guidePractice" class="dark">Practice a handoff ↗</a>
<p>Use this for routine relief supplies on existing, approved trips between camps and warehouses. Never cross floodwater to carry a message. Each phone keeps its own copy. A scan carries an update only as far as the next phone.</p>
<h2>Before you lose signal</h2>
<p>Open BLACKOUT online on each phone. Tap the status at the top to show a setup QR for another phone. Wait for <b>Offline ready</b>, then switch to airplane mode and reload to check. Stay in the same browser. Avoid private tabs.</p>
<h2>Sync two trusted desks nearby</h2>
<p>Use the same Wi-Fi or hotspot. If you switch to airplane mode, turn Wi-Fi back on. On both phones open <b>Field desk → Nearby sync</b>. Choose <b>Invite another phone</b> on the first and <b>Scan an invitation</b> on the second. On the first, tap <b>Scan reply</b> and scan the second screen. Wait for both desks to say <b>Nearby connected</b>.</p>
<p>All records now sync both ways. Compare the totals before disconnecting. Keep the tabs open and screens awake. Reloading or losing the connection requires pairing again. If the network isolates devices or the browser blocks local connections, use individual QR codes below.</p>
<h2>Try a handoff with two phones</h2>
<ol>
<li><b>Ask for supplies.</b> On the first phone, open <a href="#desk">Field desk</a> and tap <b>New request</b>. Enter River Camp, blankets and 200. Show the QR to the volunteer.</li>
<li><b>Pick up the request.</b> On the second phone, tap <b>Scan</b> and <b>Start camera</b>. Check the details and the short device code with the sender before saving. If the camera struggles, use <b>Read QR image</b> with a saved copy.</li>
<li><b>Offer what you have.</b> On the second phone, choose <b>Offer supplies</b>. Enter the quantity you can bring. The first phone must scan the updated QR to see the offer.</li>
<li><b>Confirm delivery.</b> When the supplies physically arrive, tap <b>Received</b> on the first phone. Show the receipt QR to the supplier so both copies agree.</li>
</ol>
<h2>What if only part arrives?</h2>
<p>Wait if more of this shipment is coming. For a final short delivery, enter the actual quantity and sign. This closes the offer and recalculates the gap. If nothing arrived, ask the supplier to withdraw. Update all phones online before a drill so they can read short receipts.</p>
<h2>Changing shifts</h2><p>Open <b>Shift handover</b> to review unresolved requests and download a CSV. The report includes only records on this device. Scan missing updates before relying on the totals.</p>
<h2>If the warehouse is further away</h2>
<p>A relief team can save a request and use <b>Show QR</b> at the warehouse. Bring the updated codes back the same way. Scan each numbered code when there are multiple offers. Scanning the same one twice is safe.</p>
<h2>What if two people offer too much?</h2>
<p>Compare updated codes before dispatch. BLACKOUT flags excess supplies once the offers meet. Only the desk that made an offer can withdraw it. When your own offer overlaps, the desk checks for open requests with the same supply label at other camps. It suggests possible matches using local records. Choose <b>Review transfer</b> on the supplying phone. Verify units, current needs and that stock has not left. Sign the revised offers, then scan every QR at each affected desk. A partial set can show the wrong total. A phone cannot see updates it hasn’t received.</p>
<p>This is a prototype for routine supplies. Keep a backup plan for urgent needs. BLACKOUT cannot call for help or guarantee delivery.</p>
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
