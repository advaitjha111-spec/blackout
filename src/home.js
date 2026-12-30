import { identity, sign, read, fold, packet } from "./relay.js";
import { paint, decode } from "./qr.js";
import { icon } from "./ui.js";

export function home(app) {
  app.innerHTML = `
 <section class="opening">
 <div class="intro">
 <p class="category">Offline relief coordination</p>
 <h1>No signal.<br>Pass it on.</h1>
 <p>Send a supply request from camp to warehouse by QR. See what’s promised and what actually arrives.</p>
 <div class="actions"><button class="primary" id="learn">How to use ↓</button></div>
 </div>
 <div class="journey"><button id="orbit" class="island" aria-label="Explore Flood Valley in 3D"><i class="cut"><img src="./island.webp" alt="River Camp and Hill Camp beside a flooded river, connected to the warehouse by a bridge"><i class="walker"><canvas aria-hidden="true"></canvas></i></i><span>${icon("box")} Explore 3D</span></button>
 <button class="motion" aria-label="Pause relief simulation">Pause</button></div>
 <div class="chapter"><span>01 &nbsp; The handoff</span><span>River Camp → Warehouse</span></div>
 </section>
 <section id="lesson" aria-labelledby="howTitle">
 <div class="chapter"><span>02 &nbsp; Practice</span><span>No field records saved</span></div>
 <div class="lessonBody">
 <h2 id="howTitle" tabindex="-1">How many would you send?</h2>
 <p>River Camp needs 200 blankets. One team has promised 120. Adjust your offer in bundles of ten.</p>
 <div class="loads" aria-hidden="true">${"<i></i>".repeat(27)}</div>
 <div class="offerLab"><div><label for="stock">Warehouse offer <output id="quantity"></output></label>
 <input type="range" id="stock" min="0" max="150" step="10" value="150">
 <p id="outcome" aria-live="polite"></p><button id="balanceOffer">Balance load</button></div></div>
 <button class="primary" id="sendOffer">Sign offer ↓</button>
 </div></section>
 <section class="walk" id="trace"><div class="chapter"><span>03 &nbsp; Delivery check</span><a href="#lab">Flood drill ↗</a></div>
 <div class="handoff"><div><h2>Follow the handoff.</h2><p>On the field desk, create a request and show its QR. The warehouse scans it and signs an offer. At camp, record what arrives.</p>
 <div id="sampleCode"></div><small>Practice QR · No field records saved</small></div>
 <div><ol id="steps"><li>Request</li><li>Offer</li><li>Receive</li><li>Check</li></ol><div id="exercise"></div>
 <p id="feedback" role="status"></p></div></div>
 </section>`;
  const el = app.querySelector("#lesson"),
    panel = app.querySelector("#exercise"),
    status = app.querySelector("#feedback");
  const get = (id) => app.querySelector("#" + id);
  function jump(target) {
    target.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  get("learn").onclick = () => {
    get("howTitle").focus({ preventScroll: true });
    jump(el);
  };
  let keys, request, local, offer, accepted;
  const qr = document.createElement("canvas");
  async function exchange(records) {
    // Practice codes can never be imported by a real desk.
    await paint(qr, "PRACTICE:" + packet(records));
    const data = decode(qr);
    if (!data?.startsWith("PRACTICE:")) throw Error();
    return read(data.slice(9));
  }
  function stage(index, body) {
    if (!el.isConnected) return;
    app.querySelectorAll("#steps li").forEach((li, i) => {
      li.classList.toggle("done", i < index);
      if (i === index) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    panel.innerHTML = body;
    status.textContent = "";
  }
  function forward(fn) {
    const b = get("nextLesson");
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch {
        b.disabled = false;
        status.textContent =
          "Couldn’t verify this practice handoff. Try again in a secure browser.";
      }
    };
  }
  const slider = get("stock");
  slider.oninput = () => {
    const qty = slider.valueAsNumber,
      delta = qty - 80;
    app
      .querySelectorAll(".loads i")
      .forEach(
        (block, i) =>
          (block.className =
            i < 12
              ? "fixed"
              : i >= 12 + qty / 10
                ? ""
                : i < 20
                  ? "filled"
                  : "extra"),
      );
    get("quantity").textContent = qty;
    get("outcome").textContent =
      delta > 0
        ? delta + " extra. Reduce your offer."
        : delta < 0
          ? "River Camp still needs " + -delta + "."
          : "Exactly 200 promised. 70 stay at the warehouse.";
    get("balanceOffer").textContent = delta ? "Balance load" : "Reset offer";
    get("sendOffer").disabled = !!delta;
  };
  get("balanceOffer").onclick = () => {
    slider.value = slider.value === "80" ? 150 : 80;
    slider.oninput();
  };
  slider.oninput();

  function begin() {
    stage(
      0,
      '<h3>Ready to receive?</h3><p>Balance the warehouse offer above, then sign it to generate a practice QR.</p><button id="returnOffer">Adjust offer ↑</button>',
    );
    get("returnOffer").onclick = () => jump(el);
    qr.remove();
  }
  begin();
  get("sendOffer").onclick = async () => {
    const send = get("sendOffer");
    send.disabled = slider.disabled = get("balanceOffer").disabled = true;
    jump(get("trace"));
    stage(1, "<h3>Signing offer…</h3>");
    try {
      keys = await Promise.all([identity(), identity(), identity()]);
      request = await sign(
        keys[0],
        "Camp",
        "need",
        "River Camp",
        "Blankets",
        200,
        0,
        "",
      );
      await exchange([request]);
      local = await sign(keys[1], "Team", "offer", request.id, 120);
      get("sampleCode").append(qr);
      offer = await sign(
        keys[2],
        "Warehouse",
        "offer",
        request.id,
        slider.valueAsNumber,
      );
      const list = await exchange([request, offer]);
      accepted = [...list, local];
      stage(
        2,
        `<h3 tabindex="-1">Only 60 arrived.</h3><p>Back at camp, scan the offer. The warehouse promised 80, but its final shipment contained 60. The local team’s 120 are still on the way. Tap <b>Received</b> and choose the count you can confirm.</p>
 <div class="choices">${[60, 80, 200].map((n) => `<button class="outline" data-count="${n}">${n} blankets</button>`).join("")}</div>`,
      );
      panel.querySelectorAll("[data-count]").forEach(
        (btn) =>
          (btn.onclick = async () => {
            const count = +btn.dataset.count;
            if (count !== 60) {
              status.textContent =
                count === 80
                  ? "80 was the promise. Count only the blankets you unloaded."
                  : "200 was the request. The other team hasn’t arrived yet.";
              return;
            }
            btn.disabled = true;
            try {
              const receipt = await sign(
                keys[0],
                "Camp",
                "short",
                request.id,
                offer.id,
                count,
              );
              const returned = await exchange([request, offer, receipt]);
              accepted.push(...returned);
              const [card] = fold(accepted);
              stage(
                3,
                `<h3 tabindex="-1">${card.open} blankets still needed.</h3>
 <p>The signed receipt closes the warehouse offer. Pass it back to the warehouse. Scan the same receipt twice to see what changes.</p>
 <div class="slip"><span>${card.arrived} received</span><span>${card.pledged} promised</span><b>${card.open} open</b></div>
 <div class="actions"><button class="primary" id="nextLesson">Scan receipt again</button><button id="retryLesson">Start over</button></div>`,
              );
              get("retryLesson").onclick = () => {
                begin();
                slider.value = 150;
                slider.oninput();
                jump(el);
              };
              forward(async () => {
                const [again] = fold([
                  ...accepted,
                  ...(await exchange(returned)),
                ]);
                status.textContent =
                  "Duplicate ignored. Still " +
                  again.arrived +
                  " received and " +
                  again.open +
                  " open.";
                get("nextLesson").outerHTML =
                  '<a class="primary" href="#desk">Enter field desk ↗</a>';
              });
            } catch {
              btn.disabled = false;
              status.textContent = "Couldn’t sign the receipt. Try again.";
            }
          }),
      );
    } catch {
      begin();
      status.textContent =
        "Couldn’t verify this practice QR. Try again in a secure browser.";
    } finally {
      slider.disabled = get("balanceOffer").disabled = false;
      slider.oninput();
    }
  };
}
