import { drill } from "./drill.js";
import { identity, sign, fold, packet, read } from "./relay.js";
import { paintPractice, decodePractice } from "./qr.js";
import { map, $, esc, icon } from "./ui.js";
export async function lab() {
  const labels = ["River Camp", "Local team", "Warehouse"];
  const devices = await Promise.all(labels.map(() => identity()));
  const logs = [new Map(), new Map(), new Map()];
  let active = true,
    timer,
    step = 0,
    playing = false,
    busy = false,
    req,
    x,
    y,
    receipt;
  const root = $("app");
  if (location.hash !== "#lab") return () => {};
  root.innerHTML = `<div class="title labtitle"><h1>Flood drill</h1><div class="switch"><button id="testMode" aria-pressed="true">Try it yourself</button><button id="tourMode" aria-pressed="false">Guided demo</button></div></div>
 <div class="lab"><div>${map()}<div class="nodes">${labels.map((l, i) => `<div><small>${l}</small><b id="summary${i}"></b><p id="count${i}"></p></div>`).join("")}</div></div>
 <section class="panel labpanel" id="challenge"></section>
 <section class="panel labpanel" id="tour" hidden><div class="actions"><button id="reset" class="outline">Reset</button><button class="primary" id="play">${icon("play")} Run demo</button></div><small id="step"></small><progress id="tourProgress" aria-label="Drill progress"></progress><h2 id="story"></h2><p id="explain"></p>
 <div class="raster"><canvas id="raster"></canvas><div><small>Practice QR verification</small><p id="evidence">Ready to generate a signed request.</p></div></div>
 <button id="advance" class="dark wide">Next step →</button><ol id="history"></ol></section></div>
 <p class="hint">Fictional flood exercise. Each handoff encodes and reads a QR in memory. No live dispatch, route guidance or changes to your field desk.</p>`;
  const raster = $("raster");
  const send = async (from, to, items) => {
    if (items.some((f) => !logs[from].has(f.id)))
      throw Error("Packet unavailable");
    await paintPractice(raster, packet(items));
    const data = decodePractice(raster);
    if (!data) throw Error("QR unreadable");
    const verified = await read(data);
    const n = logs[to].size;
    verified.forEach((f) => logs[to].set(f.id, f));
    $("evidence").textContent =
      verified.length +
      " verified · " +
      (logs[to].size - n) +
      " new · " +
      data.length +
      " bytes";
  };
  const record = (i, f) => {
    logs[i].set(f.id, f);
    return f;
  };
  const steps = [
    [
      "Floods cut phone service",
      "River Camp needs 200 blankets. Its phone signs the request offline. No broadcast is required.",
      async () => {
        req = record(
          0,
          await sign(
            devices[0],
            labels[0],
            "need",
            "River Camp",
            "Blankets",
            200,
            1,
            "For the shelter",
          ),
        );
        await paintPractice(raster, packet([req]));
        $("evidence").textContent = "Signed · " + req.id.slice(0, 9);
      },
    ],
    [
      "The relief team scans the request",
      "The relief team scans the camp phone. The browser checks the signature before storing the request.",
      () => send(0, 1, [req]),
    ],
    [
      "The warehouse receives the request",
      "On a scheduled trip, the team shows its saved QR at the warehouse. No mobile service is needed.",
      () => send(1, 2, [req]),
    ],
    [
      "Scan it twice",
      "A duplicate scan arrives. The content ID is unchanged. The warehouse still sees only one request.",
      () => send(1, 2, [req]),
    ],
    [
      "Two independent offers",
      "The relief team offers 120 blankets while the warehouse promises 200. Each acts on its own offline copy.",
      async () => {
        x = record(1, await sign(devices[1], labels[1], "offer", req.id, 120));
        y = record(2, await sign(devices[2], labels[2], "offer", req.id, 200));
        $("evidence").textContent = "Two signed offers · separate logs";
      },
    ],
    [
      "The relief team finds 120 extra",
      "The relief team scans the warehouse offer. Both commitments survive the merge. The desk flags the extra 120.",
      () => send(2, 1, [req, y]),
    ],
    [
      "The relief team withdraws 120",
      "The local team withdraws its offer of 120 blankets. The warehouse verifies the withdrawal. Neither side can cancel the other’s pledge.",
      async () => {
        const drop = record(
          1,
          await sign(devices[1], labels[1], "withdraw", req.id, x.id),
        );
        await send(1, 2, [req, x, drop]);
      },
    ],
    [
      "The offer reaches River Camp",
      "The relief team carries the warehouse pledge to River Camp. Promised supplies are still separate from confirmed deliveries.",
      () => send(1, 0, [req, y]),
    ],
    [
      "River Camp signs for delivery",
      "In this scenario 200 blankets arrive. River Camp signs the receipt and hands it to the relief team.",
      async () => {
        receipt = record(
          0,
          await sign(devices[0], labels[0], "received", req.id, y.id),
        );
        await send(0, 1, [req, y, receipt]);
      },
    ],
    [
      "All three desks agree",
      "All three desks now report 200 received. No server saw a request. Try it with real phones in Field desk.",
      () => send(1, 2, [req, y, receipt]),
    ],
  ];
  function renderDesks(records, preview) {
    root
      .querySelectorAll(".nodes small")
      .forEach((node, i) => (node.textContent = labels[i]));
    records.forEach((log, i) => {
      const [c] = fold([...log.values()]);
      $("summary" + i).textContent = !c
        ? ["200 needed", "Not yet shared", preview + " planned"][i]
        : c.excess
          ? c.excess + " extra"
          : c.arrived
            ? c.arrived + " received"
            : c.pledged
              ? c.pledged + " offered"
              : c.qty + " needed";
      $("summary" + i).classList.toggle("warn", !!c?.excess);
      $("count" + i).textContent = log.size
        ? log.size + (log.size === 1 ? " record" : " records")
        : "Before scan";
    });
  }
  function draw() {
    $("map").dataset.step = step;
    $("map").dataset.paused = "no";
    renderDesks(logs, 200);
    const [title, copy] = step
      ? steps[step - 1]
      : [
          "From camp to warehouse",
          "See a request travel across three isolated devices and a conflicting pledge get resolved. Run the demo or step through it.",
        ];
    $("step").textContent = "Step " + step + " of " + steps.length;
    $("tourProgress").max = steps.length;
    $("tourProgress").value = step;
    $("story").textContent = title;
    $("explain").textContent = copy;
    $("history").innerHTML = steps
      .slice(0, step)
      .map(([t], i) => `<li>${icon("check")} ${i + 1}. ${esc(t)}</li>`)
      .reverse()
      .join("");
    $("advance").textContent =
      step === steps.length ? "Open field desk →" : "Next step →";
    $("play").innerHTML = playing
      ? "Pause"
      : step === steps.length
        ? "Replay"
        : icon("play") + (step ? " Resume" : " Run demo");
  }
  const stop = () => {
    clearTimeout(timer);
    playing = false;
  };
  function reset() {
    stop();
    delete $("map").dataset.paused;
    logs.forEach((l) => l.clear());
    step = 0;
    raster.width = 1;
    $("evidence").textContent = "Ready to generate a signed request.";

    draw();
  }
  async function next() {
    if (busy || !active) return;
    if (step === steps.length) {
      location.hash = "desk";
      return;
    }
    busy = true;
    const controls = [$("play"), $("advance"), $("reset"), $("testMode")];
    controls.forEach((b) => (b.disabled = true));
    try {
      await steps[step][2]();
      if (!active) return;
      step++;
      if (step === steps.length) stop();
      draw();
      if (playing) timer = setTimeout(next, 3200);
    } catch (e) {
      stop();
      if (active) {
        draw();
        $("evidence").textContent = e.message;
      }
    } finally {
      busy = false;
      controls.forEach((b) => (b.disabled = false));
    }
  }
  $("play").onclick = () => {
    if (busy) return;
    if (playing) {
      stop();
      draw();
      $("map").dataset.paused = "yes";
      return;
    }
    if ($("map").dataset.paused === "yes") {
      playing = true;
      draw();
      timer = setTimeout(next, 3200);
      return;
    }
    if (step === steps.length) reset();
    playing = true;
    next();
  };
  $("advance").onclick = () => {
    stop();
    next();
  };
  $("reset").onclick = () => {
    if (!busy) reset();
  };
  const challenge = $("challenge"),
    tour = $("tour"),
    scene = $("map");
  const sites = ["River Camp", "Warehouse", "Hill Camp"];
  scene.insertAdjacentHTML(
    "beforeend",
    `<div class="places">${sites.map((name, i) => `<button class="place" id="place${i}" aria-label="Inspect ${name}" aria-controls="siteInfo" aria-pressed="false">+</button>`).join("")}</div>`,
  );
  scene.insertAdjacentHTML("afterend", '<p id="siteInfo" role="status"></p>');
  const info = $("siteInfo");
  let selected = -1,
    details = [];
  function inspect() {
    info.textContent =
      selected === -1
        ? "Tap a + on the map to inspect a location."
        : sites[selected] + " · " + details[selected];
    scene
      .querySelectorAll(".place")
      .forEach((b, i) =>
        b.setAttribute("aria-pressed", String(i === selected)),
      );
  }
  scene.querySelectorAll(".place").forEach((b, i) => {
    b.onclick = () => {
      selected = selected === i ? -1 : i;
      inspect();
    };
  });
  const refresh = drill(challenge, devices, (records, n, preview) => {
    if (!active || challenge.hidden) return;
    renderDesks(records, preview);
    const gate = fold([...records[0].values()])[0];
    const depot = fold([...records[2].values()]).find(
      (c) => c.site === "River Camp",
    );
    details = [
      gate
        ? `${gate.pledged} blankets promised, ${gate.arrived} received. Only this camp can sign for delivery.`
        : "Needs 200 blankets. No offers have reached the camp phone yet.",
      n === 11
        ? `All 150 allocated. ${preview.pledged + preview.arrived} for Hill Camp and ${depot.pledged + depot.arrived} for River Camp.`
        : `${depot?.pledged ?? preview} of 150 blankets earmarked for River Camp. The local team tracks its own supply.`,
      n === 11
        ? `${preview.arrived} received, ${preview.pledged} promised. The remaining gap is ${preview.open} blankets.`
        : "Needs 100 blankets. No warehouse offer has reached this camp yet.",
    ];
    inspect();
    if (n === 11) {
      const nodes = root.querySelectorAll(".nodes small");
      nodes[1].textContent = "Hill Camp";
      for (const [i, c] of [gate, preview].entries()) {
        $("summary" + i).textContent = c.arrived + " received";
        $("count" + i).textContent = c.pledged + " in transit";
      }
      $("summary2").textContent = "150 allocated";
      $("count2").textContent =
        preview.pledged + preview.arrived + " to Hill Camp";
    }
    scene.dataset.step = n;
    scene.dataset.complete = String(
      n === 11 && gate.arrived + preview.arrived === 270,
    );
    scene.dataset.paused = "no";
  });
  function mode(guided) {
    stop();
    challenge.hidden = guided;
    tour.hidden = !guided;
    info.hidden = guided;
    scene.querySelector(".places").hidden = guided;
    $("testMode").setAttribute("aria-pressed", String(!guided));
    $("tourMode").setAttribute("aria-pressed", String(guided));
    if (guided) reset();
    else refresh();
  }
  $("testMode").onclick = () => {
    if (challenge.hidden) mode(false);
  };
  $("tourMode").onclick = () => {
    if (tour.hidden) mode(true);
  };
  return () => {
    active = false;
    stop();
  };
}
