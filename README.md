# BLACKOUT

At a busy venue, Gate 3 needs twelve torches. A courier offers four while the depot independently offers twelve. How do the desks find the overlap when messages stop going through?

[Open the field desk](https://blackout-relay.onrender.com/#desk) · [Run the simulation](https://blackout-relay.onrender.com/#lab) · [Privacy policy](https://blackout-relay.onrender.com/#privacy)

![Gate 3 and the supply depot in the simulated venue](public/venue.webp)

## Try it with two phones

1. Open the field desk on both phones in a regular browser with internet access. Wait for **Offline ready** on each. Turn on airplane mode and reload both.
2. On phone A, choose **New request**. Create a request and display the signed QR.
3. On phone B, choose **Scan**, then **Start camera**. Check the details and short key identifier with A, then save. Scan the same code again and check the count.
4. On B, choose **Offer supplies**. Have A scan the offer. A promise counts separately from a delivery.
5. Once the goods arrive, choose **Received** on A. Scan that receipt on B.

A third phone can carry codes between the other two. Use **Show QR** and pass each numbered code. A saved QR image or copied packet works if a camera cannot focus.

## What the demo exercises

The lab creates three temporary signing identities. It generates and decodes QR images, verifies signatures and merges records using the same modules as the field desk. The scenario is scripted. The venue is illustrative and never tracks a volunteer.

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

The venue is an original Blender scene. Regenerate the included WebP with `uv run --no-project --python 3.11 --with bpy==4.5.3 python tools/venue.py`. Three.js animates the volunteer at runtime.

Project by Advait Jha. [Build notes and tooling](BUILD.md).
