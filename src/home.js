import { identity, sign, read, fold, packet } from "./relay.js";
import { paintPractice, decodePractice } from "./qr.js";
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
 <div class="handoff"><div><h2>Follow the handoff.</h2>
 <div class="routeDemo">
 <div><svg viewBox="0 0 96 76" aria-hidden="true"><path d="M5 66h86M10 66 42 14l31 52M42 14h16l30 52M30 66l12-24 12 24M42 14V3l17 4-17 4"/></svg>River Camp</div>
 <div class="track"><span id="parcel" aria-hidden="true"></span></div>
 <div><svg viewBox="0 0 96 76" aria-hidden="true"><path d="M4 66h88M10 66V30L48 9l38 21v36M5 27 48 3l43 24M24 66V33h48v33M24 41h48M24 49h48M36 66V55h12v11M48 55h12v11"/></svg>Warehouse</div>
 </div>
 <div class="routeCaption"><b id="routeLabel"></b><button id="pauseRoute">Pause</button><button id="replayRoute">Replay ↻</button></div>
 <details id="practiceCode" hidden><summary>View practice QR</summary><div id="sampleCode"></div></details></div>
 <div><ol id="steps">${["Request", "Offer", "Receive", "Check"].map((label) => `<li><i aria-hidden="true"></i><button>${label}</button></li>`).join("")}</ol><div id="exercise"></div><button class="primary" id="returnOffer">Try it yourself ↑</button>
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
    await paintPractice(qr, packet(records));
    const data = decodePractice(qr);
    return read(data);
  }
  const preview = [
    [
      "Request → 200 blankets",
      "Camp asks for 200.",
      "River Camp sends a signed request to the warehouse.",
    ],
    [
      "← 80 promised",
      "The warehouse offers 80.",
      "Another team has promised 120. Together, the two offers cover all 200.",
    ],
    [
      "← 60 delivered",
      "Only 60 arrive.",
      "Camp counts the blankets and signs a receipt for the 60 it received.",
    ],
    [
      "Receipt → 60 received",
      "20 are still needed.",
      "The receipt replaces the offer. With 120 still on the way, the gap reopens.",
    ],
  ];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const parcel = get("parcel"),
    pause = get("pauseRoute"),
    replay = get("replayRoute");
  const steps = [...app.querySelectorAll("#steps li")];
  let current = 0,
    demo = true,
    paused = motion.matches,
    visible = false,
    trip,
    clock;
  function syncPlayback() {
    pause.textContent = paused ? "Play" : "Pause";
    for (const animation of [trip, clock]) {
      if (!animation || animation.playState === "finished") continue;
      if (!visible || document.hidden || (paused && demo)) animation.pause();
      else animation.play();
    }
  }
  function run() {
    trip?.cancel();
    clock?.cancel();
    const inbound = current === 1 || current === 2;
    if (!motion.matches) {
      trip = parcel.animate(
        [{ left: inbound ? "100%" : "0%" }, { left: inbound ? "0%" : "100%" }],
        { duration: 3500, easing: "ease-in-out" },
      );
    }
    if (demo) {
      clock = steps[current].firstElementChild.animate(
        [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
        { duration: 5300, fill: "forwards" },
      );
      clock.onfinish = () => {
        if (demo && el.isConnected) showPreview((current + 1) % 4);
      };
    }
    syncPlayback();
  }
  function stage(index, body) {
    if (!el.isConnected) return;
    current = index;
    steps.forEach((li, i) => {
      li.classList.toggle("done", i < index);
      li.querySelector("button").disabled = !demo;
      if (i === index) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    get("steps").classList.toggle("preview", demo);
    pause.hidden = !demo;
    get("routeLabel").textContent =
      !demo && index === 1 ? "Signing offer…" : preview[index][0];
    get("practiceCode").hidden = demo || index < 2;
    get("practiceCode").open = false;
    parcel.innerHTML = icon(["paper", "qr", "box", "check"][index]);
    parcel.classList.toggle("inbound", index === 1 || index === 2);
    panel.innerHTML = body;
    status.textContent = "";
    run();
  }
  function showPreview(index) {
    const [, title, copy] = preview[index];
    stage(index, `<h3>${title}</h3><p>${copy}</p>`);
  }
  steps.forEach(
    (li, index) =>
      (li.querySelector("button").onclick = () => {
        paused = true;
        showPreview(index);
      }),
  );
  pause.onclick = () => {
    paused = !paused;
    syncPlayback();
  };
  replay.onclick = () => {
    if (demo) {
      paused = false;
      showPreview(0);
    } else run();
  };
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    },
    { threshold: 0.25 },
  );
  observer.observe(get("steps"));
  document.addEventListener("visibilitychange", syncPlayback);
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
    get("sendOffer").disabled = false;
    get("sendOffer").textContent = delta
      ? "Balance & sign 80 ↓"
      : "Sign offer ↓";
  };
  get("balanceOffer").onclick = () => {
    slider.value = slider.value === "80" ? 150 : 80;
    slider.oninput();
  };
  slider.oninput();

  const back = get("returnOffer");
  back.onclick = () => jump(el);
  function begin() {
    demo = true;
    paused = motion.matches;
    back.hidden = false;
    qr.remove();
    showPreview(0);
  }
  begin();
  get("sendOffer").onclick = async () => {
    if (slider.valueAsNumber !== 80) {
      slider.value = 80;
      slider.oninput();
    }
    demo = false;
    back.hidden = true;
    const send = get("sendOffer");
    send.textContent = "Signing…";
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
        `<h3 tabindex="-1">Only 60 arrived.</h3><p>The truck is empty. How many blankets can you mark as <b>Received</b>?</p>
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
 <p>The other 120 are still on the way. What happens if you scan this receipt twice?</p>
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
                get("routeLabel").textContent = "✓ Receipt already counted";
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
  return () => {
    demo = false;
    observer.disconnect();
    trip?.cancel();
    clock?.cancel();
    document.removeEventListener("visibilitychange", syncPlayback);
  };
}
