import { identity, b64, unpack, sign, fold, packet, read } from "./relay.js";
import { paintPractice, decodePractice } from "./qr.js";

export function drill(panel, devices, update) {
  panel.innerHTML = `<ol class="stages" aria-label="Drill progress"><li>Pack</li><li>Allocate</li><li>Receive</li><li>Review</li></ol><div id="plan">
 <h2>Where should 150 blankets go?</h2>
 <p>River Camp requests 200. Hill Camp requests 100. You have one truck and no signal. Set aside a first load for River before you meet the local team.</p>
 <label for="supplyRange">River Camp <output id="amount" for="supplyRange"></output></label>
 <input type="range" id="supplyRange" min="10" step="10" max="150" value="150">
 <div class="split"><span id="reserved"></span><span>150 in stock</span></div>
 <button class="primary wide" id="compare">Exchange offline records</button></div>
 <div id="proof" hidden>
 <div class="result" role="status"><strong id="balance"></strong><p id="why"></p></div>
 <div id="adjust">
 <label for="allocation">Choose the final split <output id="splitTotal"></output></label>
 <input type="range" id="allocation" min="50" max="80" value="80" step="5">
 <div id="tradeoff" aria-live="polite"></div>
 <button class="primary wide" id="redirect">Sign offers</button></div>
 <div id="arrivals" hidden><p>Simulate arrival at each camp. Only its own key can sign the receipt.</p>
 <div class="actions"><button class="primary" id="riverReceipt">Receive at River</button><button class="primary" id="hillReceipt">Receive at Hill</button></div>
 <a id="fieldLink" class="dark wide" href="#desk" hidden>Try a real handoff →</a></div>
 <div class="actions"><button class="outline" id="again">Scan again</button><button class="outline" id="alter">Test an edited QR</button></div>
 <p id="checkResult" role="status"></p>
 <button class="plain" id="restart">Start over</button></div>`;
  const get = (id) => panel.querySelector("#" + id),
    slider = get("supplyRange");
  const buttons = [...panel.querySelectorAll("button,input")];
  const canvas = document.createElement("canvas");
  let request, offer, logs, scans, localOffer, riverShare, hillShare;
  let hill, diverted;
  const allocation = get("allocation");
  const hillKey = identity();
  const river = () =>
    fold([...logs[1].values()]).find((c) => c.id === request.id);
  const transmit = async (to, items) => {
    await paintPractice(canvas, packet(items));
    const wire = decodePractice(canvas);
    if (!wire) throw Error("QR unreadable. Retry the handoff.");
    const facts = await read(wire);
    const before = logs[to].size;
    for (const fact of facts) logs[to].set(fact.id, fact);
    return logs[to].size - before;
  };
  function stage(index) {
    panel.querySelectorAll(".stages li").forEach((li, i) => {
      li.classList.toggle("past", i < index);
      if (i === index) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }
  function refresh() {
    stage(0);
    get("amount").textContent = slider.value + " blankets";
    get("reserved").textContent = 150 - slider.valueAsNumber + " held back";
    get("plan").hidden = false;
    get("adjust").hidden = false;
    get("arrivals").hidden = true;
    get("fieldLink").hidden = true;
    get("riverReceipt").hidden = get("hillReceipt").hidden = false;
    get("proof").hidden = true;
    get("compare").textContent = "Exchange offline records";
    get("checkResult").textContent = "";
    update([new Map(), new Map(), new Map()], 0, slider.valueAsNumber);
  }
  slider.oninput = refresh;
  get("restart").onclick = refresh;
  function split() {
    riverShare = allocation.valueAsNumber;
    hillShare = 150 - riverShare;
    get("splitTotal").textContent =
      riverShare + " River · " + hillShare + " Hill";
    const shortage = (name, qty, need) =>
      `<div><b>${name}</b><span>${qty} of ${need}</span><strong>${need - qty ? need - qty + " short" : "Covered"}</strong><meter min="0" max="${need}" value="${qty}" aria-label="${name} promised"></meter></div>`;
    get("tradeoff").innerHTML =
      shortage("River", localOffer.qty + riverShare, request.qty) +
      shortage("Hill", hillShare, 100);
    get("redirect").textContent = "Sign both offers";
  }
  allocation.oninput = split;
  const mode = document.getElementById("tourMode");
  function bind(id, task) {
    get(id).onclick = async () => {
      buttons.forEach((b) => (b.disabled = true));
      mode.disabled = true;
      try {
        await task();
      } catch (e) {
        get("proof").hidden = false;
        get("checkResult").textContent = e.message;
        get("checkResult").classList.add("warn");
      } finally {
        buttons.forEach((b) => (b.disabled = false));
        mode.disabled = false;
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
      "Your " +
      offer.qty +
      " plus the local team’s " +
      localOffer.qty +
      " makes " +
      c.pledged +
      " for River Camp. Across both camps, 300 are needed and only 270 are available. Decide where the 30-blanket gap falls.";
    stage(1);
    get("plan").hidden = true;
    get("proof").hidden = false;
    allocation.max = String(c.qty - localOffer.qty);
    allocation.min = String(150 - 100);
    allocation.value = String(
      Math.max(+allocation.min, Math.min(+allocation.max, offer.qty)),
    );
    split();
    get("checkResult").textContent =
      "Try a repeat scan or an altered quantity before dispatch.";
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
    hill = await sign(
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
    diverted = await grant("offer", hill.id, hillShare);
    await transmit(3, [hill, diverted]);
    get("adjust").hidden = true;
    get("arrivals").hidden = false;
    get("checkResult").textContent =
      "The camps have the offers. No delivery is confirmed yet.";
    report();
  });
  function report() {
    const [a] = fold([...logs[0].values()]),
      [b] = fold([...logs[3].values()]);
    const delivered = a.arrived + b.arrived;
    stage(delivered === 270 ? 3 : 2);
    get("balance").textContent =
      delivered === 270
        ? "270 received · 30 still needed"
        : delivered + " of 270 received";
    get("why").textContent =
      `River Camp received ${a.arrived} of 200. Hill Camp received ${b.arrived} of 100.` +
      (delivered === 270
        ? ""
        : ` Awaiting confirmation for ${a.pledged + b.pledged} blankets.`);
    for (const [key, c] of [
      ["riverReceipt", a],
      ["hillReceipt", b],
    ]) {
      get(key).hidden = c.pledged === 0;
      get(key).textContent =
        "Receive " +
        c.pledged +
        " at " +
        (key === "riverReceipt" ? "River" : "Hill");
    }
    get("fieldLink").hidden = delivered !== 270;
    get("arrivals").querySelector("p").textContent =
      delivered === 270
        ? "Both camps signed. Share the remaining needs with another supplier."
        : "Simulate arrival at each camp. Only its own key can sign the receipt.";
    update(logs.slice(0, 3), 11, b);
  }
  async function confirm(index, key, req, offers) {
    for (const [pledge, supplier] of offers) {
      const receipt = await sign(key, req.site, "received", req.id, pledge.id);
      await transmit(supplier, [req, pledge, receipt]);
      logs[index].set(receipt.id, receipt);
    }
    get("checkResult").textContent =
      req.site + " signed. The supplier verified the receipt QR.";
    report();
  }
  bind("riverReceipt", () =>
    confirm(0, devices[0], request, [
      [localOffer, 1],
      [offer, 2],
    ]),
  );
  bind("hillReceipt", async () =>
    confirm(3, await hillKey, hill, [[diverted, 2]]),
  );
  bind("again", async () => {
    const added = await transmit(1, [request, offer]);
    const c = river();
    get("checkResult").textContent =
      "Scan " +
      ++scans +
      " added " +
      added +
      " records. River Camp still has " +
      (c.pledged + c.arrived) +
      " committed.";
    if (logs[3]) report();
    else update(logs, 6);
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
        " invalidated the warehouse signature. River Camp still has " +
        (river().pledged + river().arrived) +
        " committed.";
      return;
    }
    throw Error("Unexpected result. The modified offer was accepted.");
  });
  refresh();
  return refresh;
}
