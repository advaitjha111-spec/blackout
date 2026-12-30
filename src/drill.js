import { b64, unpack, sign, fold, packet, read } from "./relay.js";
import { paint, decode } from "./qr.js";

export function drill(panel, devices, update) {
  panel.innerHTML = `<h2>Can you cover Gate 3?</h2>
 <p>The gate needs 12 torches. The courier has four. Choose how many the depot offers before the two desks compare notes.</p>
 <label for="supplyRange">Depot offer <output id="amount" for="supplyRange"></output></label>
 <input type="range" id="supplyRange" min="1" max="12" value="12">
 <button class="primary wide" id="compare">Compare offers</button>
 <div id="proof" hidden>
 <div class="result" role="status"><strong id="balance"></strong><p id="why"></p></div>
 <div class="actions"><button class="outline" id="again">Scan again</button><button class="outline" id="alter">Change signed quantity</button></div>
 <p id="checkResult" role="status"></p></div>`;
  const get = (id) => panel.querySelector("#" + id),
    slider = get("supplyRange");
  const buttons = [...panel.querySelectorAll("button"), slider];
  const canvas = document.createElement("canvas");
  let request, offer, logs, scans;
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
    get("amount").textContent =
      slider.value + (slider.value === "1" ? " torch" : " torches");
    get("proof").hidden = true;
    get("compare").textContent = "Compare offers";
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
      "Gate 3",
      "need",
      "Gate 3",
      "Torches",
      12,
      1,
      "",
    );
    logs[0].set(request.id, request);
    await transmit(1, [request]);
    await transmit(2, [request]);
    const courier = await sign(devices[1], "Courier", "offer", request.id, 4);
    offer = await sign(
      devices[2],
      "Depot",
      "offer",
      request.id,
      slider.valueAsNumber,
    );
    logs[1].set(courier.id, courier);
    logs[2].set(offer.id, offer);
    await transmit(1, [request, offer]);
    const [c] = fold([...logs[1].values()]);
    get("balance").textContent = c.excess
      ? c.excess + " extra"
      : c.open
        ? c.open + " short"
        : "Exactly enough";
    get("why").textContent =
      c.pledged +
      " offered, " +
      c.arrived +
      " received. " +
      (c.excess
        ? "Reduce the depot offer by " + c.excess + " before dispatch."
        : c.open
          ? "Find " + c.open + " more before dispatch."
          : "Only Gate 3 can confirm delivery.");
    get("proof").hidden = false;
    get("compare").textContent = "Run again";
    get("checkResult").textContent =
      "The courier scanned the depot offer. Try scanning it twice or changing the quantity after signing.";
    update(logs, 6);
  });
  bind("again", async () => {
    const added = await transmit(1, [request, offer]);
    const [c] = fold([...logs[1].values()]);
    get("checkResult").textContent =
      "Scan " +
      ++scans +
      " added " +
      added +
      " records. The courier still sees " +
      c.pledged +
      " offered.";
    update(logs, 6);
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
        " invalidated the depot signature. The courier still sees " +
        fold([...logs[1].values()])[0].pledged +
        " offered.";
      return;
    }
    throw Error("Unexpected result. The modified offer was accepted.");
  });
  refresh();
  return refresh;
}
