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
 <div class="actions"><a class="primary" href="#desk">Enter field desk ↗</a><button id="learn">How to use ↓</button></div>
 </div>
 <button id="orbit" class="island" aria-label="Explore Flood Valley in 3D"><img src="./island.webp" alt="River Camp and Hill Camp beside a flooded river, connected to the warehouse by a bridge"><span>${icon("box")} Explore 3D</span></button>
 <div class="chapter"><span>01 &nbsp; The handoff</span><button id="jump">Try it yourself ↓</button></div>
 </section>
 <section id="lesson" aria-labelledby="howTitle">
 <div class="chapter"><span>02 &nbsp; Practice</span><span>No field records saved</span></div>
 <div class="lessonBody">
 <h2 id="howTitle" tabindex="-1">How to use BLACKOUT</h2>
 <ol id="steps">${["Request", "Offer", "Receive", "Check"].map((v) => `<li>${v}</li>`).join("")}</ol>
 <div id="exercise"></div>
 <p id="feedback" role="status"></p>
 </div></section>
 <section class="walk"><div class="chapter"><span>03 &nbsp; In the field</span><a href="#lab">Try the flood drill ↗</a></div>
 <h2>Before you lose signal</h2><p>Open BLACKOUT on each phone. Wait for <b>Offline ready</b>, then reload in airplane mode to check. Keep Wi-Fi on for Nearby sync.</p>
 <div class="actions"><a class="primary" href="#desk">Enter field desk ↗</a><a href="#guide">Two-phone guide ↗</a></div>
 </section>`;
  const el = app.querySelector("#lesson"),
    panel = el.querySelector("#exercise"),
    status = el.querySelector("#feedback");
  const get = (id) => el.querySelector("#" + id);
  function jump() {
    get("howTitle").focus({ preventScroll: true });
    el.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  app.querySelector("#learn").onclick = app.querySelector("#jump").onclick =
    jump;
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
    el.querySelectorAll("#steps li").forEach((li, i) => {
      li.classList.toggle("done", i < index);
      if (i === index) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    panel.innerHTML = body;
    status.textContent = "";
    if (index) panel.querySelector("h3").focus({ preventScroll: true });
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
  function begin() {
    stage(
      0,
      `<h3 tabindex="-1">River Camp needs blankets.</h3>
 <p>You’re at camp. On the field desk, choose <b>New request</b>, enter the location and quantity, then show the QR to a volunteer.</p>
 <div class="slip"><span>River Camp</span><b>200 blankets</b></div>
 <button class="primary" id="nextLesson">Create practice QR ↗</button>`,
    );
    forward(async () => {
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
      stage(
        1,
        `<h3 tabindex="-1">How many should you send?</h3>
 <p>Switch to the warehouse. Use <b>Scan</b> to read the request. A local team has promised 120 of the 200 blankets. Choose your offer.</p>
 <div class="offerLab"><div id="sampleCode"></div><div><label for="stock">Warehouse offer <output id="quantity"></output></label>
 <input type="range" id="stock" min="0" max="150" step="10" value="150">
 <p id="outcome" aria-live="polite"></p><button id="balanceOffer">Balance load</button></div></div>
 <button class="primary" id="nextLesson">Sign offer ↗</button>`,
      );
      get("sampleCode").append(qr);
      const slider = get("stock");
      slider.oninput = () => {
        const qty = slider.valueAsNumber,
          delta = qty + 120 - 200;
        get("quantity").textContent = qty;
        get("outcome").textContent =
          delta > 0
            ? delta + " extra. Reduce your offer."
            : delta < 0
              ? "River Camp still needs " + -delta + "."
              : "Exactly 200 promised. 70 stay at the warehouse.";
        get("balanceOffer").textContent = delta
          ? "Balance load"
          : "Reset offer";
        get("nextLesson").disabled = !!delta;
      };
      get("balanceOffer").onclick = () => {
        slider.value = slider.value === "80" ? 150 : 80;
        slider.oninput();
      };
      slider.oninput();
      forward(async () => {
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
                get("retryLesson").onclick = begin;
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
      });
    });
  }
  begin();
}
