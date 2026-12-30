import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { walker } from "./terrain.js";

async function load() {
  const r = await fetch("./field.mesh");
  if (!r.ok) throw Error();
  const view = new DataView(
    await new Response(
      r.body.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  if (!view.byteLength || view.byteLength % 27) throw Error("Invalid terrain");
  const p = new Float32Array(view.byteLength / 3),
    colors = new Uint8Array(p.length);
  const linear = Array.from({ length: 256 }, (_, i) =>
    Math.round(255 * (i / 255) ** 2.2),
  );
  for (let i = 0, j = 0; i < view.byteLength; i += 9) {
    for (let k = 0; k < 3; k++) {
      colors[j] = linear[view.getUint8(i + k)];
      p[j++] = view.getInt16(i + 3 + k * 2, true) / 100;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(p, 3));
  geo.setAttribute("color", new T.BufferAttribute(colors, 3, true));
  geo.computeVertexNormals();
  return geo;
}
export async function openWorld(canvas) {
  const [geometry, paths] = await Promise.all([
    load(),
    fetch("./paths.json").then((r) => r.json()),
  ]);
  if (!canvas.isConnected) return;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0xb7c7ca);
  scene.fog = new T.Fog(0xb7c7ca, 56, 139);
  const ground = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      side: T.DoubleSide,
    }),
  );
  ground.castShadow = ground.receiveShadow = true;
  const sun = new T.DirectionalLight(0xffe0ad, 2.45);
  sun.position.set(-18, 29, 14);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -25,
    right: 25,
    top: 25,
    bottom: -25,
    near: 0.2,
    far: 78,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.025;
  scene.add(ground, sun, new T.HemisphereLight(0xfffaff, 0xd4b38c, 1.65));
  const sea = new T.Mesh(
    new T.PlaneGeometry(170, 170),
    new T.MeshStandardMaterial({ color: 0x534f41 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.19;
  scene.add(sea);
  const cam = new T.PerspectiveCamera(32, 1, 0.12, 245);
  const controls = new OrbitControls(cam, canvas);
  controls.enablePan = false;
  controls.minDistance = 7;
  controls.maxDistance = 95;
  controls.maxPolarAngle = 1.33;
  const body = walker(),
    group = new T.Group();
  group.add(body.root);
  scene.add(group);
  const contact = new T.Mesh(
    new T.CircleGeometry(0.31, 16),
    new T.MeshBasicMaterial({
      color: 0x221a14,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.87;
  group.add(contact);
  // Blender samples the deck and the two branches of the relief track.

  const route = paths.map(
    (path) =>
      new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, z, -y))),
  );
  const steps = [0, 1, 1, 0];
  const point = (i, u) => route[steps[i]].getPointAt(i > 1 ? 1 - u : u);
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(0.069, 8, 6),
    new T.MeshBasicMaterial({ color: 0xff602a }),
    44,
  );
  for (let i = 0; i < 44; i++) {
    const q = i < 30 ? point(0, i / 30) : point(1, (i - 30) / 13);
    q.y += 0.105;
    dots.setMatrixAt(i, new T.Matrix4().makeTranslation(q.x, q.y, q.z));
  }
  dots.visible = false;
  scene.add(dots);
  const label = document.querySelector("#location3d"),
    buttons = [...document.querySelectorAll(".views:not(.extras) button")];
  let elapsed = 0,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    last = 0,
    dirty = true;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    dirty = true;
  }
  resize();
  const observer = new ResizeObserver(() => {
    resize();
    focus(selected);
  });
  observer.observe(canvas);
  const toggle = document.querySelector("#overlay3d"),
    photo = document.querySelector("#render3d"),
    still = document.querySelector("#still");
  let selected = 0;
  toggle.onclick = () => {
    dots.visible = !dots.visible;
    toggle.setAttribute("aria-pressed", String(dots.visible));
    toggle.textContent = dots.visible ? "Hide route" : "Show route";
    dirty = true;
  };
  const shots = ["overview", "RiverCamp", "Warehouse", "HillCamp"];
  function focus(i) {
    selected = i;
    const [at, eye] = [
      [
        [0, 1.1, 0],
        [-2, 36, 39],
      ],
      [
        [-12, 2.15, -8],
        [-13, 10, 10],
      ],
      [
        [12, 3, -8],
        [5, 10, 11],
      ],
      [
        [9, 3, 10],
        [1, 10, 26],
      ],
    ][i];
    controls.target.fromArray(at);
    cam.position
      .fromArray(eye)
      .sub(controls.target)
      .multiplyScalar(Math.max(1, 1.73 / cam.aspect))
      .add(controls.target);
    controls.update();
    still.src = "./" + shots[i] + ".webp";
    still.alt = buttons[i + 1].textContent + " · Blender view";
    buttons
      .slice(1)
      .forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    dirty = true;
  }
  photo.onclick = () => {
    still.hidden = !still.hidden;
    photo.textContent = still.hidden ? "Blender render" : "Back to 3D";
    label.hidden = buttons[0].hidden = toggle.hidden = !still.hidden;
    dirty = true;
  };
  buttons.slice(1).forEach((b, i) => (b.onclick = () => focus(i)));
  focus(0);
  controls.addEventListener("change", () => (dirty = true));
  buttons[0].textContent = paused ? "Play" : "Pause";
  buttons[0].onclick = () => {
    paused = !paused;
    buttons[0].textContent = paused ? "Play" : "Pause";
  };
  // Equal travel speed on both legs, with a turn at each stop.
  const sequence = [0, 1, 2, 1, 0];
  const durations = [7200, 2450, 2450, 7200];
  const names = ["River Camp", "Warehouse", "Hill Camp"];
  function tick(now) {
    if (!canvas.isConnected || !canvas.closest("dialog")?.open) {
      observer.disconnect();
      controls.dispose();
      contact.geometry.dispose();
      contact.material.dispose();
      body.dispose();
      geometry.dispose();
      ground.material.dispose();
      sea.geometry.dispose();
      sea.material.dispose();
      dots.dispose();
      dots.geometry.dispose();
      dots.material.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      return;
    }
    requestAnimationFrame(tick);
    const dt = last ? Math.min(now - last, 70) : 0;
    last = now;
    if (!still.hidden || (paused && !dirty)) return;
    if (!paused) elapsed = (elapsed + dt) % 24100;
    let t = elapsed,
      i = 0;
    while (i < 3 && t >= durations[i] + 1200) {
      t -= durations[i++] + 1200;
    }
    const u = Math.max(0, (t - 1200) / durations[i]);
    group.position.copy(point(i, u));
    group.position.y += 0.91;
    const heading = (idx, f) => {
      const tangent = route[steps[idx]].getTangentAt(idx > 1 ? 1 - f : f);
      if (idx > 1) tangent.negate();
      return Math.atan2(tangent.x, tangent.z);
    };
    const turn = heading((i + 3) % 4, 1),
      diff = heading(i, u) - turn;
    body.pose(
      u * route[steps[i]].getLength() * 4.4,
      Math.min(1, u * 20, (1 - u) * 20),
      turn + Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, t / 1000),
    );
    const caption =
      u > 0
        ? names[sequence[i]] + " → " + names[sequence[i + 1]]
        : names[sequence[i]];
    const text = "Volunteer · " + caption;
    if (label.textContent !== text) label.textContent = text;
    renderer.render(scene, cam);
    dirty = false;
  }
  requestAnimationFrame(tick);
}
