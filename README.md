# BLACKOUT

[Watch the 90-second demo](https://blackout-relay.onrender.com/demo.mp4) | [Try BLACKOUT](https://blackout-relay.onrender.com/) | [Build and AI disclosure](BUILD.md)

During a communications outage, a relief camp needs 200 blankets. A local team has offered 120. Across the river, a warehouse still sees the original request. How can both teams compare offers before dispatch?

BLACKOUT is an offline prototype for coordinating routine supplies on existing relief trips. It cannot send rescue alerts, establish safe routes or guarantee that goods arrive. Set it up before losing network access.

[Open the field desk](https://blackout-relay.onrender.com/#desk) · [Run the simulation](https://blackout-relay.onrender.com/#lab) · [Privacy policy](https://blackout-relay.onrender.com/#privacy)

![River Camp, Hill Camp and the warehouse in a fictional flood drill](public/venue.webp)

## What happened in three outage trials

We loaded the deployed app in three isolated Chrome sessions on one computer, cut their network access and exchanged signed QR images. All three runs produced the same outcome.

| Decision | Observed result |
| --- | --- |
| Compare offers | River needed 200. Offers of 120 and 150 exposed an overlap of **70 blankets**. |
| Revise the split | The warehouse redirected 70 to Hill, leaving River with 200 promised. |
| Count the delivery | Hill recorded 60 received against a need of 100. **40 remained open**. |
| Check a missed receipt | Shift codes differed. Importing the same receipt twice added zero duplicates. |
| Restore connectivity | After encrypted sync, all three desks agreed on **eight records**. |

The [AI-narrated walkthrough](public/demo.mp4) uses browser footage and trial screenshots. The quantities are fictional. Physical phone scans and field outcomes remain untested.

[Trial data](docs/browser-trials.json) | [Phone test plan](PHONE-TEST.md) | [Pitch and judge questions](PITCH.md)

To reproduce the exercise after local setup, run `python tools/outage_test.py http://127.0.0.1:8328 3` with the server listening on port 8328. Results go to `artifacts/proof/results.json`.

## Automatic sync with a nearby desk

Load this version on both phones. Leave local Wi-Fi enabled on the same network or hotspot. Internet access is optional after setup. In **Field desk → Nearby sync**, invite from A, scan on B and scan B’s reply on A. Check both screens say **Nearby connected**. New signed records sync automatically in both directions. Confirm the totals on both phones before leaving. Use **Manage → Disconnect nearby** to end sharing.

This mode shares the entire desk with one other browser, including imported data. Keep the pairing codes private. It uses WebRTC with host candidates and no STUN, TURN or signaling server. It does not discover strangers or run as a background Bluetooth service. Both tabs must stay open. Reloading requires a new pairing. Some browsers, VPNs and guest networks block direct connections. Use individual QR handoffs in that case.

## Try it with two phones

1. Open the field desk on both phones in a regular browser with internet access. Wait for **Offline ready** on each. Turn on airplane mode and reload both.
2. On phone A, choose **New request**. Create a request and display the signed QR.
3. On phone B, choose **Scan**, then **Start camera**. Check the details and short key identifier with A, then save. Scan the same code again and check the count.
4. On B, choose **Offer supplies**. Have A scan the offer. A promise counts separately from a delivery.
5. Once the goods arrive, choose **Received** on A. Scan that receipt on B.

A third phone can carry codes between the other two. Use **Show QR** and pass each numbered code. A saved QR image or copied packet works if a camera cannot focus.

## What the demo exercises

Choose a warehouse offer, exchange QR records and try a duplicate or an edited packet. The interactive exercise uses four temporary signing identities. The warehouse can withdraw an overlapping offer and split its 150 blankets between two camps. Choose how to distribute the 30-blanket shortage and confirm each delivery independently. Select a location on the Blender map to inspect its current information. A separate guided demo walks through a three-device handoff and receipt.

The fictional drill uses the field desk’s QR encoder, decoder, signature verification and record merging. No simulation data is saved to a real desk. The map does not track volunteers. On a real desk, suggestions match overlapping promises to open requests by normalized item label. Users must verify units, stock and current needs before withdrawing or replacing offers. Review transfer signs the withdrawal and replacement offers in one local transaction. Scan every resulting QR at each offline desk. Partial scans can leave desks temporarily inconsistent.

- **Offline** — a service worker caches the build. IndexedDB stores the device key and signed records. P-256 signatures bind the record to a key. Labels can be imitated, so check the identifier in person.
- **Merge** — duplicate content IDs count once. Only the supplier can withdraw its offer and only the requester can sign its receipt. A receipt takes precedence if conflicting records arrive out of order.
- **Optional sync** — a shared secret derives separate access, encryption and identifier keys. FastAPI exchanges encrypted records. WebSocket messages signal when to check for updates. Anyone with the channel secret can participate. Sync shares the entire local desk.
- **Limits** — isolated devices can overcommit before updates meet. QR contents are readable. Clearing browser data loses signing access. The single-worker server holds temporary channels in memory for up to 24 hours or until restart. Avoid personal information. Keep independent procedures for emergencies.

## Run locally

Use Node 24 and Python 3.14 in a virtual environment.

```sh
npm ci
npm run build
python -m pip install -r dev.txt
python -m uvicorn server:app --port 8328
```

Open http://127.0.0.1:8328/ in a browser. Camera access and service workers on other devices require a secure origin.

## Verify

With the server running, use a second terminal in the same environment.

```sh
npm test
python -m pytest -q
ruff check server.py test tools
python -m playwright install chromium
python tools/field_test.py
```

The browser suite uses installed Chrome on Windows and Chromium on Linux. It exercises isolated browser storage, network loss, simulated camera input, actual QR exports, conflicting offers and encrypted reconnection. Physical lens, glare and autofocus performance require phone trials.

The current Flood Valley model is generated entirely in [Blender Python](tools/flood_valley.py). Run `uv run --no-project --python 3.11 --with bpy==4.5.3 python tools/flood_valley.py --site --glb` from the repository root. Without flags, the script creates a scene and renders an overview. Preview mode uses 64 samples at 1280 × 720. Disable it for 256 samples at 1920 × 1080.

**Explore 3D** displays the model in Three.js. Local files include a gzip stream of vertex colors and coordinates (RGB8 and signed little-endian XYZ centimetres), sampled paths and four Cycles renders. Choose **Blender render** for the procedural materials and atmospheric lighting. The optional GLB uses simplified material colors. The unbaked procedural graphs are available in the generated Blender project.

Run `python tools/pair_test.py` with the local server running to test nearby exchange between isolated browser sessions with web requests blocked after loading.

Project by Advait Jha. [Build notes and tooling](BUILD.md).
