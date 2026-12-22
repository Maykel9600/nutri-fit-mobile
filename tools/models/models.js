import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SIZE = 420;
const FRAMES = 40;

const mat = (color, metalness, roughness, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra });
const mesh = (geometry, material, parent) => {
  const m = new THREE.Mesh(geometry, material);
  parent.add(m);
  return m;
};
/** Perfil (radio, altura) girado sobre el eje Y y suavizado con una spline. */
const lathe = (points, closed = false) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, 'centripetal');
  return new THREE.LatheGeometry(curve.getPoints(160).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 128);
};

function dumbbell() {
  const g = new THREE.Group();
  const steel = mat('#D5DCE3', 1, 0.22);
  const dark = mat('#2A313B', 0.35, 0.42, { clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const green = mat('#22B866', 0.15, 0.32, { clearcoat: 1, clearcoatRoughness: 0.15 });
  const disc = (r, w, material, x) => {
    const shape = new THREE.Shape().absarc(0, 0, r - 0.05, 0, Math.PI * 2);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w - 0.1, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 8, curveSegments: 96 });
    geo.translate(0, 0, -(w - 0.1) / 2);
    const m = mesh(geo, material, g);
    m.rotation.y = Math.PI / 2;
    m.position.x = x;
  };
  const bar = mesh(new THREE.CylinderGeometry(0.115, 0.115, 2.75, 64), steel, g);
  bar.rotation.z = Math.PI / 2;
  const grip = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.85, 64), dark, g);
  grip.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    disc(0.74, 0.26, green, s * 0.66);
    disc(0.6, 0.24, dark, s * 0.93);
    disc(0.42, 0.18, green, s * 1.15);
    disc(0.2, 0.14, steel, s * 1.33);
  }
  g.rotation.set(0.25, 0, 0.42);
  return g;
}

function trophy() {
  const g = new THREE.Group();
  const gold = mat('#F5B82E', 1, 0.2);
  const dark = mat('#2A313B', 0.3, 0.4, { clearcoat: 0.8 });
  mesh(lathe([[0, 0.02], [0.3, 0.06], [0.62, 0.42], [0.76, 1.0], [0.8, 1.3], [0.73, 1.31], [0.68, 1.0], [0.52, 0.5], [0, 0.22]]), gold, g).material.side = THREE.DoubleSide;
  mesh(lathe([[0.12, 0.1], [0.1, -0.1], [0.12, -0.3], [0.3, -0.42], [0.42, -0.5], [0, -0.51]]), gold, g);
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([[0.7, 1.12], [1.05, 1.18], [1.18, 0.88], [0.98, 0.52], [0.54, 0.36]].map(([x, y]) => new THREE.Vector3(s * x, y, 0)));
    mesh(new THREE.TubeGeometry(c, 80, 0.07, 24), gold, g);
  }
  const base = mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.32, 96), dark, g);
  base.position.y = -0.66;
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.12 : 0.27;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const white = mat('#FFF6DC', 0.2, 0.3);
  for (const s of [0, Math.PI]) {
    const holder = new THREE.Group();
    const geo = new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4 });
    const m = mesh(geo, white, holder);
    m.position.set(0, 0.86, 0.7);
    m.rotation.x = 0.16;
    holder.rotation.y = s;
    g.add(holder);
  }
  g.position.y = -0.28;
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(1.15);
  return wrap;
}

function apple() {
  const g = new THREE.Group();
  const skin = mat('#E23B3B', 0, 0.3, { clearcoat: 1, clearcoatRoughness: 0.12 });
  const body = mesh(lathe([[0, -0.8], [0.1, -0.84], [0.28, -0.93], [0.56, -0.86], [0.86, -0.5], [1.03, 0], [1.0, 0.46], [0.72, 0.84], [0.36, 0.9], [0.12, 0.7], [0, 0.62]]), skin, g);
  const pos = body.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Cinco lóbulos suaves en la base, como una manzana real.
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = 1 + 0.035 * Math.cos(5 * Math.atan2(z, x)) * Math.max(0, -y);
    pos.setXYZ(i, x * k, y, z * k);
  }
  body.geometry.computeVertexNormals();
  const stem = new THREE.CatmullRomCurve3([[0, 0.6], [0.02, 0.9], [0.12, 1.22]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  mesh(new THREE.TubeGeometry(stem, 40, 0.05, 20), mat('#6B4226', 0, 0.7), g);
  const leafGeo = new THREE.PlaneGeometry(1, 1, 48, 24);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    // u recorre la hoja de largo; v, de lado a lado. Ancha en el centro, con nervio hundido y punta caída.
    const u = lp.getX(i) + 0.5;
    const v = lp.getY(i) * 2;
    lp.setXYZ(i, u * 0.95, v * 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8), 0.12 * Math.abs(v) + 0.25 * Math.sin(u * Math.PI));
  }
  leafGeo.computeVertexNormals();
  const leaf = mesh(leafGeo, mat('#22A95B', 0, 0.4, { clearcoat: 0.6, side: THREE.DoubleSide }), g);
  leaf.position.set(0.05, 1.0, 0);
  leaf.rotation.set(-0.35, 0.2, 0.22);
  g.position.y = -0.1;
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(1.05);
  return wrap;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(SIZE, SIZE);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.8;
document.body.append(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;

/** Modelo, ángulo de reposo e intensidad de los reflejos (el metal necesita más). */
const MODELS = { dumbbell: [dumbbell, -0.45, 0.75], trophy: [trophy, -0.2, 1.7], apple: [apple, -0.3, 0.75] };

for (const [name, [build, rest, reflections]] of Object.entries(MODELS)) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = reflections;
  const key = new THREE.DirectionalLight('#ffffff', 1.8);
  key.position.set(3, 4, 5);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0.9, 6.6);
  camera.lookAt(0, 0, 0);
  const pivot = new THREE.Group();
  pivot.add(build());
  scene.add(pivot);
  for (let i = 0; i < FRAMES; i++) {
    // Una vuelta que frena y termina en la pose inicial.
    const t = i / (FRAMES - 1);
    pivot.rotation.y = rest + (1 - Math.pow(1 - t, 3)) * Math.PI * 2;
    renderer.render(scene, camera);
    await fetch(`/frame/${name}/${String(i).padStart(2, '0')}`, { method: 'POST', body: renderer.domElement.toDataURL('image/png') });
  }
}
await fetch('/done', { method: 'POST' });
