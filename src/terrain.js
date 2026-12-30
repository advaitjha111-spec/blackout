import * as T from "three";

// The camera matches the Blender orthographic view. Only the relief team needs a
// live WebGL surface; the buildings and their shadows are baked into venue.webp.
function volunteer(canvas, lab) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  renderer.setSize(192, 192, false);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, 0.1, 100);
  camera.position.set(...(lab ? [-2, 35, 39] : [-21, 43.45, 49]));
  camera.lookAt(0, 0, 0);
  const sun = new T.DirectionalLight(0xfff0d8, 2.55);
  sun.position.set(-4, 7, 3);
  scene.add(sun, new T.HemisphereLight(0xfffafa, 0xffdbb5, 1.68));
  const body = walker();
  scene.add(body.root);
  return {
    pose(...args) {
      body.pose(...args);
      renderer.render(scene, camera);
    },
    dispose() {
      body.dispose();
      renderer.dispose();
    },
  };
}
export function walker() {
  const root = new T.Group();

  const skin = 0xb4663d,
    hi = 0xff5309,
    navy = 0x152331;
  function piece(parent, color, x, y, z, w, h, d, round = false) {
    const mesh = new T.Mesh(
      round ? new T.SphereGeometry(0.5, 16, 12) : new T.BoxGeometry(),
      new T.MeshStandardMaterial({ color }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  piece(root, hi, 0, 0.16, 0, 0.54, 0.65, 0.37, true);
  piece(root, 0xfffbd2, 0, 0.13, 0, 0.55, 0.085, 0.38, true);
  piece(root, navy, 0, 0.17, -0.22, 0.42, 0.51, 0.23);
  piece(root, 0xffbd36, 0, 0.18, -0.35, 0.31, 0.16, 0.03);
  piece(root, skin, 0, 0.63, 0.04, 0.43, 0.48, 0.44, true);
  piece(root, navy, 0, 0.73, -0.04, 0.47, 0.4, 0.45, true);
  piece(root, hi, 0, 0.865, 0, 0.52, 0.26, 0.52, true);
  piece(root, hi, 0, 0.82, 0.22, 0.48, 0.06, 0.3, true);
  const limbs = [-1, 1].map((side) => {
    const hip = new T.Group(),
      arm = new T.Group(),
      knee = new T.Group();
    root.add(hip, arm);
    hip.add(knee);
    hip.position.set(side * 0.125, -0.1, 0);
    knee.position.y = -0.38;
    arm.position.set(side * 0.275, 0.37, 0);
    piece(hip, navy, 0, -0.19, 0, 0.2, 0.43, 0.22, true);
    piece(knee, navy, 0, -0.17, 0, 0.16, 0.4, 0.19, true);
    piece(knee, 0x101318, 0, -0.36, 0.055, 0.2, 0.14, 0.33, true);
    piece(arm, hi, 0, -0.13, 0, 0.18, 0.34, 0.2, true);
    piece(arm, skin, 0, -0.36, 0.05, 0.14, 0.27, 0.16, true);
    if (side === 1) {
      piece(arm, navy, 0, -0.45, 0.14, 0.18, 0.26, 0.07);
      piece(arm, 0xffffff, 0, -0.45, 0.18, 0.14, 0.21, 0.01);
    }
    return { side, hip, knee, arm };
  });
  return {
    root,
    pose(stride, amount, rotation) {
      root.rotation.y = rotation;
      root.position.y = 0.035 * Math.cos(stride * 2) * amount;
      for (const { side, hip, knee, arm } of limbs) {
        hip.rotation.x = side * 0.57 * Math.sin(stride) * amount;
        knee.rotation.x = 0.62 * Math.max(0, -side * Math.cos(stride)) * amount;
        arm.rotation.x = -hip.rotation.x - 0.18;
      }
    },
    dispose() {
      root.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    },
  };
}
const smooth = (x) => x * x * (3 - 2 * x);
export function terrain(el) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const actor = el.querySelector(".walker"),
    label = el.querySelector(".trip"),
    button = el.querySelector(".motion");
  const lab = !!el.closest(".lab");
  let model;
  try {
    model = volunteer(actor.querySelector("canvas"), lab);
  } catch {
    /* CSS marker on devices without WebGL */
  }
  actor.classList.toggle("marker", !model);
  let screen;
  const controller = new AbortController();
  fetch("./crossing.json", { signal: controller.signal })
    .then((r) => r.json())
    .then((data) => {
      screen = lab ? data.lab : [data.home];
      request();
    })
    .catch(() => {});
  let visible = false,
    paused = reduced.matches && !lab,
    frame = 0,
    last = 0,
    elapsed = 0,
    from = 0,
    to = 0,
    pos = 0,
    step = -1,
    turn = 1.89,
    phase = 0;
  const stops = [0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 2];
  const titles = [
    "At River Camp",
    "Request created",
    "Request scanned",
    "Taking request to warehouse",
    "Duplicate ignored",
    "Two separate offers",
    "Comparing offers",
    "Withdrawal shared",
    "Returning to River Camp",
    "Receipt signed",
    "Taking receipt to warehouse",
    "Sharing the Hill Camp offer",
  ];
  function playLabel() {
    button.textContent = paused ? "Play route" : "Pause";
    button.setAttribute(
      "aria-label",
      paused ? "Play relief simulation" : "Pause relief simulation",
    );
  }
  function request() {
    if (!frame && visible && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || !screen) return;
    const dt = last ? Math.min(65, now - last) : 0;
    last = now;
    const old = pos;
    let caption;
    if (lab) {
      const current = Number(el.dataset.step || 0);
      if (step !== current) {
        step = current;
        from = old;
        to = stops[step];
        elapsed = 0;
        if (!step) from = 0;
      }
      if (el.dataset.paused !== "yes") elapsed += dt;
      pos =
        from +
        (to - from) * smooth(reduced.matches ? 1 : Math.min(1, elapsed / 1750));
      caption =
        pos === to
          ? ["River Camp", "Warehouse", "Hill Camp offer shared"][to]
          : titles[step];
      if (stops[step] === stops[step - 1] || !step) caption = titles[step];
    } else {
      if (!paused) elapsed += dt;
      const back = elapsed % 18400 >= 9200;
      const u = elapsed % 9200;
      // Cross at a steady speed with a brief planted turn at either end.
      const t = Math.max(0, Math.min(1, (u - 800) / 8200));
      const ease =
        t < 0.08
          ? (t * t) / 0.16
          : t > 0.92
            ? 0.92 - (1 - t) ** 2 / 0.16
            : t - 0.04;
      pos = ((back ? 1 - ease / 0.92 : ease / 0.92) * 55) / 80;
      turn = (back ? -1 : 1) * Math.PI * (smooth(Math.min(1, u / 750)) - 0.5);
    }
    const delta = pos - old;
    if (lab && Math.abs(delta) > 0.000001) turn = delta > 0 ? 1.89 : -1.25;
    if (lab && !step) turn = 1.89;
    if (pos > 1) turn = 0.15;
    phase += Math.abs(delta) * (lab ? 78 : 57);
    const leg = pos > 1 ? 1 : 0;
    const samples = screen[leg];
    const at = Math.max(
      0,
      Math.min(samples.length - 1, (pos - leg) * (samples.length - 1)),
    );
    const idx = Math.min(samples.length - 2, Math.floor(at));
    const [x, y] = samples[idx].map(
      (n, k) => n + (samples[idx + 1][k] - n) * (at - idx),
    );
    actor.style.left = x + "%";
    actor.style.top = y + "%";
    if (lab && step === 11 && el.dataset.complete === "true")
      caption = "Both receipts verified";
    if (label && label.textContent !== caption) label.textContent = caption;
    model?.pose(
      phase,
      Math.min(1, (Math.abs(delta) * 6200) / Math.max(dt, 1)),
      turn,
    );
    if (lab ? pos !== to && el.dataset.paused !== "yes" : !paused) request();
  }
  button.hidden = lab;
  if (!lab) button.hidden = false;
  playLabel();
  button.onclick = () => {
    paused = !paused;
    playLabel();
    last = 0;
    request();
  };
  const view = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    last = 0;
    request();
  });
  view.observe(el);
  const state = new MutationObserver(() => {
    last = 0;
    request();
  });
  state.observe(el, {
    attributes: true,
    attributeFilter: ["data-step", "data-paused"],
  });
  function resume() {
    last = 0;
    request();
  }
  document.addEventListener("visibilitychange", resume);
  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
    view.disconnect();
    state.disconnect();
    document.removeEventListener("visibilitychange", resume);
    model?.dispose();
  };
}
