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
  const p = new Float32Array((view.byteLength / 21) * 9),
    colors = new Float32Array(p.length);
  const tint = new T.Color();
  for (let i = 0, j = 0; i < view.byteLength; i += 21) {
    tint.setHex(view.getUint32(i) >>> 8);
    for (let v = 0; v < 3; v++) {
      tint.toArray(colors, j);
      for (let k = 0; k < 3; k++)
        p[j++] = view.getInt16(i + 3 + 6 * v + 2 * k, true) / 1000;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(p, 3));
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
export async function openWorld(canvas) {
  const geometry = await load();
  if (!canvas.isConnected) return;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0xbde3e3);
  scene.fog = new T.Fog(0xbde3e3, 29, 53);
  const ground = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
  );
  ground.castShadow = ground.receiveShadow = true;
  const sun = new T.DirectionalLight(0xffe0ad, 2.45);
  sun.position.set(-9, 15, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -14,
    right: 14,
    top: 14,
    bottom: -14,
    near: 0.2,
    far: 48,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.025;
  scene.add(ground, sun, new T.HemisphereLight(0xfffaff, 0xd4b38c, 1.65));
  const sea = new T.Mesh(
    new T.PlaneGeometry(170, 170),
    new T.MeshStandardMaterial({ color: 0x488fa0 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.19;
  scene.add(sea);
  const cam = new T.PerspectiveCamera(46, 1, 0.1, 85);
  const controls = new OrbitControls(cam, canvas);
  controls.enablePan = false;
  controls.minDistance = 4;
  controls.maxDistance = 36;
  controls.maxPolarAngle = 1.33;
  const body = walker(),
    group = new T.Group();
  group.add(body.root);
  scene.add(group);
  body.root.traverse((o) => (o.castShadow = true));
  const route = [
    [-5.7, 0.15, 2.9],
    [5.7, 0.15, -0.9],
    [6.65, 0.15, 3.1],
  ].map((v) => new T.Vector3(...v));
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(0.069, 8, 6),
    new T.MeshBasicMaterial({ color: 0xff602a }),
    44,
  );
  for (let i = 0; i < 44; i++) {
    const q =
      i < 32
        ? route[0].clone().lerp(route[1], i / 32)
        : route[1].clone().lerp(route[2], (i - 32) / 11);
    dots.setMatrixAt(i, new T.Matrix4().makeTranslation(q.x, q.y, q.z));
  }
  scene.add(dots);
  const label = document.querySelector("#location3d"),
    buttons = [...document.querySelectorAll(".views button")];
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
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function focus(i) {
    const [x, z, d] = [
      [0, 0, Math.max(20, 26 / cam.aspect)],
      [-6.6, 1, 8],
      [7.2, -2, 11],
      [6.7, 5, 9],
    ][i];
    controls.target.set(x, 0.55, z);
    cam.position.set(x + 0.08 * d, 0.55 + d * 0.64, z + d * 0.76);
    controls.update();
    buttons
      .slice(1)
      .forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    dirty = true;
  }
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
    if (paused && !dirty) return;
    if (!paused) elapsed = (elapsed + dt) % 24100;
    let t = elapsed,
      i = 0;
    while (i < 3 && t >= durations[i] + 1200) {
      t -= durations[i++] + 1200;
    }
    const a = route[sequence[i]],
      b = route[sequence[i + 1]],
      u = Math.max(0, (t - 1200) / durations[i]);
    group.position.lerpVectors(a, b, u);
    const x = group.position.x;
    group.position.y = 0.925 + (Math.abs(x) < 3.55 ? 0.11 : 0.035);
    const angle = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
    const prev = route[sequence[(i + 3) % 4]];
    const turn = angle(prev, a),
      diff = angle(a, b) - turn;
    body.pose(
      u * a.distanceTo(b) * 4.4,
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
