import { identity, b64, unpack, sign, fold, packet, read } from "./relay.js";
import { paint, decode } from "./qr.js";

export function drill(panel, devices, update) {
  panel.innerHTML = `<h2>Split the blanket shipment</h2>
 <p>Mobile service is down. River Camp needs 200 blankets and Hill Camp needs 100. You have 150 at the warehouse. Another team is working offline.</p>
 <label for="supplyRange">For River Camp <output id="amount" for="supplyRange"></output></label>
 <input type="range" id="supplyRange" min="10" step="10" max="150" value="150">
 <div class="split"><span id="reserved"></span><span>150 in stock</span></div>
 <button class="primary wide" id="compare">Exchange offline records</button>
 <div id="proof" hidden>
 <div class="result" role="status"><strong id="balance"></strong><p id="why"></p></div>
 <button class="dark wide" id="redirect">Rebalance offers</button>
 <div class="actions"><button class="outline" id="again">Scan again</button><button class="outline" id="alter">Test an edited QR</button></div>
 <p id="checkResult" role="status"></p></div>`;
  const get = (id) => panel.querySelector("#" + id),
    slider = get("supplyRange");
  const buttons = [...panel.querySelectorAll("button"), slider];
  const canvas = document.createElement("canvas");
  let request, offer, logs, scans, localOffer, riverShare, hillShare;
  const hillKey = identity();
  const river = () =>
    fold([...logs[1].values()]).find((c) => c.id === request.id);
  const transmit = async (to, items) => {
    await paint(canvas, packet(items));
    const wire = decode(canvas);
    if (!wire) throw Error("QR unreadable. Retry the handoff.");
    const facts = await read(wire);
    const before = logs[to].size;
    for (const fact of facts) logs[to].set(fact.id, fact);
    return logs[to].size - before;
  };
  function refresh() {
    get("amount").textContent = slider.value + " blankets";
    get("reserved").textContent = 150 - slider.valueAsNumber + " held back";
    get("redirect").hidden = false;
    get("proof").hidden = true;
    get("compare").textContent = "Exchange offline records";
    get("checkResult").textContent = "";
    update([new Map(), new Map(), new Map()], 0, slider.valueAsNumber);
  }
  slider.oninput = refresh;
  function bind(id, task) {
    get(id).onclick = async () => {
      buttons.forEach((b) => (b.disabled = true));
      try {
        await task();
      } catch (e) {
        get("proof").hidden = false;
        get("checkResult").textContent = e.message;
        get("checkResult").classList.add("warn");
      } finally {
        buttons.forEach((b) => (b.disabled = false));
      }
    };
  }
  bind("compare", async () => {
    get("checkResult").classList.remove("warn");
    get("checkResult").textContent = "";
    scans = 1;
    logs = devices.map(() => new Map());
    request = await sign(
      devices[0],
      "River Camp",
      "need",
      "River Camp",
      "Blankets",
      200,
      1,
      "",
    );
    logs[0].set(request.id, request);
    await transmit(1, [request]);
    await transmit(2, [request]);
    localOffer = await sign(devices[1], "Local team", "offer", request.id, 120);
    offer = await sign(
      devices[2],
      "Warehouse",
      "offer",
      request.id,
      slider.valueAsNumber,
    );
    logs[1].set(localOffer.id, localOffer);
    logs[2].set(offer.id, offer);
    await transmit(1, [request, offer]);
    const c = river();
    get("balance").textContent = c.excess
      ? c.excess + " extra"
      : c.open
        ? c.open + " short"
        : "Exactly enough";
    get("why").textContent =
      "The local team offered 120. River Camp now has " +
      c.pledged +
      " promised and zero confirmed. Hill Camp is still waiting for 100.";
    get("proof").hidden = false;
    get("redirect").hidden = false;
    riverShare = Math.min(150, c.qty - localOffer.qty);
    hillShare = Math.min(100, 150 - riverShare);
    get("redirect").textContent =
      `Offer ${riverShare} to River and ${hillShare} to Hill`;
    get("compare").textContent = "Restart with this split";
    get("checkResult").textContent =
      "Scan the warehouse offer again or change its signed quantity to test verification.";
    update(logs, 6);
  });
  bind("redirect", async () => {
    // Only a warehouse signature may replace its original offer.
    const warehouse = devices[2];
    const grant = async (kind, id, value) => {
      const record = await sign(warehouse, "Warehouse", kind, id, value);
      logs[2].set(record.id, record);
      return record;
    };
    await transmit(2, [request, localOffer]);
    if (offer.qty !== riverShare) {
      const withdrawal = await grant("withdraw", request.id, offer.id);
      await transmit(1, [request, offer, withdrawal]);
      offer = await grant("offer", request.id, riverShare);
      await transmit(1, [request, offer]);
      scans = 1;
    }
    await transmit(0, [request, localOffer]);
    await transmit(0, [request, offer]);
    const hill = await sign(
      await hillKey,
      "Hill Camp",
      "need",
      "Hill Camp",
      "Blankets",
      100,
      1,
      "",
    );
    logs[3] = new Map([[hill.id, hill]]);
    await transmit(2, [hill]);
    const diverted = await grant("offer", hill.id, hillShare);
    await transmit(3, [hill, diverted]);
    const [other] = fold([...logs[3].values()]);
    const current = river();
    get("balance").textContent = "Hill Camp still needs " + other.open;
    get("why").textContent =
      "River Camp has " +
      current.pledged +
      " promised. Hill Camp has " +
      other.pledged +
      ". All 150 warehouse blankets are allocated. Neither camp has signed a receipt.";
    get("checkResult").textContent =
      "Both camps now have the signed offers. Repeat scans remain safe.";
    get("redirect").hidden = true;
    slider.value = String(riverShare);
    get("amount").textContent = riverShare + " blankets";
    get("reserved").textContent = hillShare + " for Hill Camp";
    get("compare").textContent = "Start a new round";
    update(logs.slice(0, 3), 11, other.pledged);
  });
  bind("again", async () => {
    const added = await transmit(1, [request, offer]);
    const c = river();
    get("checkResult").textContent =
      "Scan " +
      ++scans +
      " added " +
      added +
      " records. The team still sees " +
      c.pledged +
      " offered.";
    update(logs.slice(0, 3), logs[3] ? 11 : 6, logs[3] ? hillShare : undefined);
  });
  bind("alter", async () => {
    const [body, sig] = offer.wire.split(".");
    const fields = JSON.parse(new TextDecoder().decode(unpack(body)));
    fields[7] = offer.qty + 1;
    const changed = {
      wire: b64(new TextEncoder().encode(JSON.stringify(fields))) + "." + sig,
    };
    try {
      await transmit(1, [request, changed]);
    } catch (err) {
      if (err.message !== "Signature does not match") throw err;
      get("checkResult").textContent =
        "Rejected. Changing " +
        offer.qty +
        " to " +
        fields[7] +
        " invalidated the warehouse signature. The team still sees " +
        river().pledged +
        " offered.";
      return;
    }
    throw Error("Unexpected result. The modified offer was accepted.");
  });
  refresh();
  return refresh;
}
