# BLACKOUT · Two-phone field trial

**Tomorrow, allow 15 minutes.** Use fictional supply requests. Keep both phones with you. No travel or actual dispatch is involved.

## 1. Prepare while online

1. Use a regular browser on each phone. Open [the dashboard](https://blackout-relay.onrender.com/#dashboard). If you see an older build, reload while online. Keep the same browser and tab for the trial.
2. Wait for **Offline ready** on both. Tap the status and wait for **3D saved** if you also want the model offline. Close setup.
3. On both phones, open **Field desk**, tap the desk name, and save **Camp A** or **Warehouse B**. Use a new fictional site name for each run, such as River 01. Keep existing data intact.
4. Start a screen recording on each phone if you can. Do not record private QR invitations, channel keys or real relief records.
5. Turn on airplane mode and switch Wi-Fi off on both phones. Reload the field desk. Both should show **Offline mode**.

## 2. Exchange a request with no network

| Step | Phone A · Camp | Phone B · Warehouse |
|---|---|---|
| 1 | Tap **New request**. Enter River 01, Blankets, 12. Tap **Sign & show QR** and leave the QR open. | Tap **Scan → Start camera**. Allow access and scan A. Check the label, device code and quantity. Tap **Save**. |
| 2 | Close your QR. | Tap **Offer supplies** on River 01. Enter 5, sign and show the QR. |
| 3 | Scan B’s code and save. You should see **7 open, 5 promised, 0 received**. | Close your QR. Compare the code under the same request on both screens. They should match. |
| 4 | Pretend the final delivery contained only 3. Tap **Received**, enter 3, then **Sign short delivery**. | Before scanning, compare the request code with A. They should differ. |
| 5 | Keep the receipt QR open. | Scan and save the receipt. Scan it again. Expect **Already on this desk**. |
| 6 | Close the QR and reload offline. | Reload offline too. |

**Pass condition** — Both show **9 open, 0 promised, 3 received** and the same request code. The second scan changes nothing. A short receipt closes the offer. In actual use, wait if more of that shipment is coming.

## 3. Test nearby sync separately

Only pair trusted test desks. Pairing exchanges **all** existing and future saved records. Skip this part on a phone with private records. Stop screen recording during pairing.

1. Leave mobile data off. Connect both phones to the same Wi-Fi or hotspot that permits communication between devices.
2. Open **Field desk → Nearby sync** on both. A taps **Invite another phone**. B taps **Scan an invitation** and scans A. A taps **Scan reply** and scans B.
3. Keep both tabs open and awake until both say **Nearby connected**. If the network blocks pairing, record that as a failed pairing test. Individual QR transfers remain available.
4. A creates a second request for 4 lamps. B should receive it without another scan. B offers 4. A should see 4 promised. Record the time each way.
5. Open **Shift handover** on each. Compare the full desk codes after sync. Only expect a match if both should have identical records. A match cannot prove delivery or detect updates neither phone has received.
6. Disconnect Nearby sync. Restore normal network settings. Export a CSV from Shift handover if you want a local record of the test.

## 4. Capture results

| Measure | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Phone models, browsers and OS versions | | | |
| Seconds to Offline ready | | | |
| Offline reload on both | | | |
| Successful first scans / 3 | | | |
| Duplicate left totals unchanged | | | |
| Missing receipt caused different codes | | | |
| Final counts and matching request codes | | | |
| Nearby paired and updates arrived both ways | | | |
| Seconds from request to receipt | | | |
| Failure, retry or fallback used | | | |

**If the camera struggles**, raise screen brightness and include the whole white border. Check camera permissions. A saved image imported via **Read QR image** is a separate fallback result. Keep the original failure in your notes. Never clear site data as a troubleshooting shortcut. It can remove the signing key.
