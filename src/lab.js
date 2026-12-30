import { drill } from "./drill.js";
import { identity, sign, fold, packet, read } from "./relay.js";
import { paint, decode } from "./qr.js";
import { map, $, esc, icon } from "./ui.js";
export async function lab() {
  const labels = ["Gate 3", "Courier", "Depot"];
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
  root.innerHTML = `<div class="title labtitle"><h1>Relay lab</h1><div class="switch"><button id="testMode" aria-pressed="true">Try it yourself</button><button id="tourMode" aria-pressed="false">Guided demo</button></div></div>
 <div class="lab"><div>${map()}<div class="nodes">${labels.map((l, i) => `<div><small>${l}</small><b id="summary${i}"></b><p id="count${i}"></p></div>`).join("")}</div></div>
 <section class="panel labpanel" id="challenge"></section>
 <section class="panel labpanel" id="tour" hidden><div class="actions"><button id="reset" class="outline">Reset</button><button class="primary" id="play">${icon("play")} Run demo</button></div><small id="step"></small><h2 id="story"></h2><p id="explain"></p>
 <div class="raster"><canvas id="raster"></canvas><div><small>QR verification</small><p id="evidence">Ready to generate a signed request.</p></div></div>
 <button id="advance" class="dark wide">Next step →</button><ol id="history"></ol></section></div>
 <p class="hint">Three temporary browser identities. Every handoff renders and decodes a real QR image in memory. No cameras or network calls. Sample records never enter your field desk.</p>`;
  const raster = $("raster");
  const send = async (from, to, items) => {
    if (items.some((f) => !logs[from].has(f.id)))
      throw Error("Packet unavailable");
    await paint(raster, packet(items));
    const data = decode(raster);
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
      "Power outage at Gate 3",
      "The gate needs 12 torches. Its phone signs the request offline. No broadcast is required.",
      async () => {
        req = record(
          0,
          await sign(
            devices[0],
            labels[0],
            "need",
            "Gate 3",
            "Torches",
            12,
            1,
            "For the exit route",
          ),
        );
        await paint(raster, packet([req]));
        $("evidence").textContent = "Signed · " + req.id.slice(0, 9);
      },
    ],
    [
      "The courier scans the request",
      "The courier scans the gate screen. The browser checks the signature before storing the request.",
      () => send(0, 1, [req]),
    ],
    [
      "The depot receives the request",
      "The courier reaches the depot and shows its copy. Gate 3 and the depot never have to meet.",
      () => send(1, 2, [req]),
    ],
    [
      "Scan it twice",
      "A duplicate scan arrives. The content ID is unchanged. The depot still sees only one request.",
      () => send(1, 2, [req]),
    ],
    [
      "Two independent offers",
      "The courier offers 4 torches while the depot promises 12. Each acts on its own offline copy.",
      async () => {
        x = record(1, await sign(devices[1], labels[1], "offer", req.id, 4));
        y = record(2, await sign(devices[2], labels[2], "offer", req.id, 12));
        $("evidence").textContent = "Two signed offers · separate logs";
      },
    ],
    [
      "The courier finds four extra",
      "The courier scans the depot offer. Both commitments survive the merge. The desk flags the extra four.",
      () => send(2, 1, [req, y]),
    ],
    [
      "The courier withdraws four",
      "The courier withdraws its four. The depot verifies the withdrawal. Neither side can cancel the other’s pledge.",
      async () => {
        const drop = record(
          1,
          await sign(devices[1], labels[1], "withdraw", req.id, x.id),
        );
        await send(1, 2, [req, x, drop]);
      },
    ],
    [
      "The offer reaches Gate 3",
      "The courier carries the depot pledge to Gate 3. Promised supplies are still separate from confirmed deliveries.",
      () => send(1, 0, [req, y]),
    ],
    [
      "Gate 3 signs for delivery",
      "In this scenario 12 torches arrive. Gate 3 signs the receipt and hands it to the courier.",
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
      "All three desks now report 12 received. No server saw a request. Try it with real phones in Field desk.",
      () => send(1, 2, [req, y, receipt]),
    ],
  ];
  function renderDesks(records, preview) {
    records.forEach((log, i) => {
      const [c] = fold([...log.values()]);
      $("summary" + i).textContent = !c
        ? ["12 needed", "4 available", preview + " available"][i]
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
    renderDesks(logs, 12);
    const [title, copy] = step
      ? steps[step - 1]
      : [
          "From gate to depot",
          "See a request travel across three isolated devices and a conflicting pledge get resolved. Run the demo or step through it.",
        ];
    $("step").textContent = "Step " + step + " of " + steps.length;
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
  const refresh = drill(challenge, devices, (records, n, preview) => {
    if (!active || challenge.hidden) return;
    renderDesks(records, preview);
    scene.dataset.step = n;
    scene.dataset.paused = "no";
  });
  function mode(guided) {
    stop();
    challenge.hidden = guided;
    tour.hidden = !guided;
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
