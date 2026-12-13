import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp } from '../data/fish.js';
import {
  applyWindSway,
  atmosphere,
  camera,
  isLowSpec,
  isMobile,
  loadTexture,
  scene
} from './world.js';

const { sin, cos, abs, hypot, atan2, PI } = Math;

let rngState = 426;
const rand = () => ((rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0)) / 4294967296;
const randRange = (min, max) => min + (max - min) * rand();

export const makeStandardMat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.79, ...opts });

function makeTexturedMat(prefix, color, normalScale = 0.7) {
  return makeStandardMat(color, {
    map: loadTexture(prefix + '_diff_1k.jpg'),
    normalMap: loadTexture(prefix + '_nor_gl_1k.jpg', false),
    normalScale: new THREE.Vector2(normalScale, normalScale)
  });
}

export const woodMat = makeTexturedMat('wood_table_001', 0xffe4b5);
export const rockMat = makeTexturedMat('rock_boulder_dry', 0xa8a7df);
export const barkMat = makeTexturedMat('bark_willow', 0x967d62);
woodMat.color.setRGB(4.8, 9.7, 14);
woodMat.roughness = 0.55;
const grassGroundMat = makeTexturedMat('aerial_grass_rock', 0xb8bb71);
const forestGroundMat = makeTexturedMat('forest_ground_04', 0xb6ab6c);

export function lakeSDF(x, z) {
  const a = atan2(x, z);
  return (
    hypot(x * 0.81, z) -
    26 -
    (0.98 * sin(a * 7) + 1.43 * sin(a * 5 + 0.5) + 0.55 * sin(17 * a) + 0.22 * cos(31 * a)) *
      clamp(abs(a) * 2.1 - 0.65)
  );
}

export function terrainHeight(x, z) {
  const bank = lakeSDF(x, z);
  const base = bank < 0 ? Math.max(-4, bank * 0.49) : 0.84 * (1 - Math.exp(-bank * 0.86));
  const hillMask = clamp((bank - 2) / 9) * clamp((hypot(x * 0.9, z - 27) - 14) / 6);
  const micro =
    (0.11 * sin(x * 2 + z) + 0.1 * cos(x - z * 2.1) + 0.035 * sin(x * 4 - z * 6)) *
    clamp((hypot(x, z - 27) - 2) / 6);
  const hills =
    hillMask *
    (2.7 +
      1.75 * sin(x * 0.17 + z * 0.13) +
      1.1 * sin(z * 0.27 - x * 0.14) +
      0.48 * cos(x * 0.73 + z * 0.31) +
      0.13 * sin(x * 1.5 + z * 1.3));
  return base + micro + hills;
}

export const onDock = (x, z) => abs(x) < 1.64 && z >= 16 && z <= 28;
export const onBridge = (x, z) => x > 5.48 && x <= 7.31 && z > 21.08 && z < 27.49;
export const onCabinFootprint = (x, z) => x > 7.3 && x < 14.7 && z > 20.8 && z < 29.4;
export const insideCabin = (x, z) => x > 7.6 && x < 14.4 && z > 23 && z < 29;
export const pathZ = (x) => 28 - 0.037 * x * x;

export function groundHeight(x, z) {
  if (onCabinFootprint(x, z)) return 1.03;
  if (onDock(x, z)) return 0.82;
  if (onBridge(x, z)) return 0.924;
  return terrainHeight(x, z) + (x >= 0 && x < 7 && abs(z - pathZ(x)) < 0.8 ? 0.09 : 0);
}

export let doorOpen = false;
export let lightsOn = true;
const boxColliders = [];
const circleColliders = [];

function addBoxCollider(x, z, w, d) {
  boxColliders.push([x, z, w * 0.5 + 0.23, d * 0.5 + 0.23]);
}

export function isWalkable(x, z) {
  if (
    abs(x) > 49 ||
    abs(z) > 49 ||
    groundHeight(x, z) < 0.055 ||
    (!doorOpen && abs(x - 11) < 0.96 && abs(z - 23) < 0.36) ||
    (doorOpen && abs(x - 10.3) < 0.25 && z > 22.82 && z < 24.6)
  ) {
    return false;
  }
  return (
    !boxColliders.some(([cx, cz, hw, hd]) => abs(x - cx) < hw && abs(z - cz) < hd) &&
    !circleColliders.some(([cx, cz, rSq]) => (x - cx) ** 2 + (z - cz) ** 2 < rSq)
  );
}

export function isWaterCastable(x, z) {
  return lakeSDF(x, z) < -0.45 && !onDock(x, z) && !onCabinFootprint(x, z) && !onBridge(x, z);
}

function addMesh(geo, mat, parent = scene, castShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

// Terrain dual-layer meshes (grass + forest/shoreline path)
for (const [mat, isForestLayer] of [
  [grassGroundMat, false],
  [forestGroundMat, true]
]) {
  const segs = isLowSpec ? 192 : 320;
  const geo = new THREE.PlaneGeometry(148, 148, segs, segs);
  geo.rotateX(-PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const bank = lakeSDF(x, z);
    const onPath = x > -0.5 && x < 7.5 && abs(z - pathZ(x)) < 1 + sin(x * 3) * 0.2;
    const offset = isForestLayer
      ? onPath
        ? 0.015
        : clamp((1.7 - bank + sin(x * 3 - z) * 0.43) * 0.047, -0.095, 0.045)
      : 0;
    pos.setY(i, terrainHeight(x, z) + offset);
    geo.attributes.uv.setXY(i, x / 5, z / 5);
  }
  geo.computeVertexNormals();
  addMesh(geo, mat, scene, false);
}

// 4 layered distant mountain rings
const mountainMats = [];
for (let layer = 0; layer < 4; layer++) {
  const geo = new THREE.PlaneGeometry(1, 1, 2304, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const angle = ((i % 2305) / 2304) * 2 * PI;
    const s = angle + layer * 1.8;
    const radius = 71 + layer * 42;
    const h =
      0.133 +
      layer * 0.052 +
      0.054 * sin(4 * s) +
      0.042 * sin(s * 7 + 1) +
      0.013 * sin(s * 21) +
      0.006 * sin(57 * s) +
      0.003 * cos(113 * s) +
      rand() * 0.008;
    pos.setXYZ(i, radius * sin(angle), i >= 2305 ? -14 : h * radius, radius * cos(angle));
  }
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  mountainMats.push(mat);
  addMesh(geo, mat, scene, false);
}

const dummy = new THREE.Object3D();
function buildInstanced(geo, mat, list, castShadow) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, sx, sy, sz, ry, shade], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
    mesh.setColorAt(idx, new THREE.Color(shade * (1 + 0.13 * sin(x * 3)), shade, shade * (1 + 0.13 * cos(z * 2))));
  });
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function makeFoliageMat(texName, swayStrength) {
  const mat = makeStandardMat(0xffffff, {
    map: loadTexture(texName + '.png'),
    alphaTest: 0.38,
    side: THREE.DoubleSide
  });
  mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  mat.map.anisotropy = 2;
  applyWindSway(mat, swayStrength);
  return mat;
}

const quadGeo = new THREE.PlaneGeometry(1, 1);
for (let i = 0; i < 4; i++) quadGeo.attributes.normal.setXYZ(i, 0, 1, 0);

// Pine trees & trunks
const pineGroups = [[], [], []];
const trunkInstances = [];
const rockInstances = [];

function placePine(x, z, height) {
  height *= 1 + 0.12 * sin(x * 2.38 + z);
  const y = terrainHeight(x, z) - 0.23;
  const width = height * randRange(0.34, 0.67);
  const rot = randRange(0, PI);
  const shade = randRange(0.53, 1.06);
  const isNear = hypot(x, z) < 55;
  const cards = isNear ? 3 : 2;
  const bucket = pineGroups[Math.floor(rand() * 3)];
  for (let i = 0; i < cards; i++) {
    bucket.push([x, y + height / 2, z, width, height, 1, rot + (i * PI) / cards, shade]);
  }
  if (isNear) {
    trunkInstances.push([x, y + height * 0.32, z, height * 0.011, height * 0.69, height * 0.011, rot, shade]);
    circleColliders.push([x, z, (0.21 + height * 0.011) ** 2]);
  }
}

for (let i = 0; i < 1850; i++) {
  const a = rand() * PI * 2;
  const r = 27 + Math.pow(rand(), 0.87) * 46;
  const x = r * 1.08 * sin(a);
  const z = r * cos(a);
  if (
    lakeSDF(x, z) < 1.3 ||
    (abs(x) < 16 && z > 14 && z < 32) ||
    (r < 47 && circleColliders.some(([cx, cz]) => (x - cx) ** 2 + (z - cz) ** 2 < 3.2))
  ) {
    continue;
  }
  const h =
    randRange(4, r > 49 ? 14 : 16) *
    (1 - 0.56 * clamp(1.55 - abs(a - 2.2) * 2.6) - 0.49 * clamp(1.3 - abs(a - 3.24) * 3));
  placePine(x, z, h);
}

for (const [x, z, h] of [
  [-6, 28, 16],
  [-11, 25.7, 13],
  [-4, 30, 12],
  [4.7, 29, 17],
  [6, 31, 13],
  [15.6, 24, 15],
  [17, 22, 12],
  [15.5, 29, 18],
  [9, 31, 15],
  [13, 32, 16]
]) {
  placePine(x, z, h);
}

const nearPineCounts = pineGroups.map((list) => {
  const isFar = (item) => Math.hypot(item[0], item[2]) >= 55;
  list.sort((a, b) => Number(isFar(a)) - Number(isFar(b)));
  return list.filter((item) => !isFar(item)).length;
});
const pineMeshes = pineGroups.map((list, idx) =>
  buildInstanced(quadGeo, makeFoliageMat('pine' + idx, 0.009), list, true)
);
buildInstanced(new THREE.CylinderGeometry(0.55, 1, 1, 9), barkMat, trunkInstances, true);

// Grass & flowers
const grassGroups = [[], [], [], []];
function placeGrass(x, z, kind, height) {
  const y = terrainHeight(x, z);
  const w = height * (kind === 3 ? 1.12 : 1.55);
  const rot = rand() * PI;
  const shade = randRange(0.66, 1.32);
  const planes = kind === 3 ? 3 : 2;
  for (let i = 0; i < planes; i++) {
    grassGroups[kind].push([x, y + height * 0.46 - 0.034, z, w, height, 1, rot + (i * PI) / planes, shade]);
  }
}

for (let i = 0; i < 24200; i++) {
  const x = randRange(-48, 48);
  const z = randRange(-46, 46);
  const bank = lakeSDF(x, z);
  if (
    bank < -0.25 ||
    bank > 14 ||
    onCabinFootprint(x, z) ||
    onBridge(x, z) ||
    onDock(x, z) ||
    (x > -0.6 && x < 7.4 && abs(z - pathZ(x)) < 1.02) ||
    (x > 6 && x < 8 && z < 23)
  ) {
    continue;
  }
  const n = sin(x * 1.2 + z * 0.76) + cos(z * 2 - x * 0.34);
  placeGrass(x, z, bank < 0.67 ? 1 : n > 1.4 ? 2 : 0, bank < 0.67 ? randRange(0.4, 1.15) : randRange(0.24, 0.62) + n * 0.09);
}

for (const [fx, fz] of [
  [-3, 27.7], [3, 26], [4.5, 25.7], [8, 29.8], [15, 24], [-8, 26.1], [-9, 27],
  [-13, 25], [17, 22], [5, 29.7], [11, 31], [-26, 19], [26, 18]
]) {
  for (let i = 0; i < 9; i++) {
    placeGrass(fx + randRange(-0.95, 0.95), fz + randRange(-0.6, 0.6), 3, randRange(0.62, 1.32));
  }
}
for (let i = 0; i < 156; i++) {
  placeGrass(-7.62 + rand() * 3.3, 24.66 + rand() * 0.55, 1, randRange(0.84, 1.53));
}

const grassMeshes = grassGroups.map((list, idx) =>
  buildInstanced(quadGeo, makeFoliageMat(idx === 3 ? 'flower' : 'grass' + idx, idx === 3 ? 0.024 : 0.097), list, false)
);

// Shoreline boulders & stepping stones
for (let i = 0; i < 960; i++) {
  const a = rand() * PI * 2;
  const r = randRange(24.5, 30);
  const x = (sin(a) * r) / 0.81;
  const z = cos(a) * r;
  const s = 0.08 + Math.pow(rand(), 4) * 0.88;
  if (abs(x) < 2 || onCabinFootprint(x, z) || (z > 24 && x > 0 && x < 9)) continue;
  rockInstances.push([x, terrainHeight(x, z) - 0.07, z, s, s * randRange(0.5, 0.93), s * 0.81, a, randRange(0.65, 1.27)]);
  if (s > 0.5) circleColliders.push([x, z, s * s * 0.7]);
}
for (let i = 0; i < 14; i++) {
  const x = i * 0.55;
  const z = pathZ(x);
  for (let j = -1; j < 2; j++) {
    rockInstances.push([x, terrainHeight(x, z), z + j * 0.49 + randRange(-0.05, 0.05), 0.4, 0.11, 0.34, rand(), randRange(0.88, 1.39)]);
  }
}

const rockGeo = new THREE.IcosahedronGeometry(1, 1);
for (let i = 0; i < rockGeo.attributes.position.count; i++) {
  const v = new THREE.Vector3().fromBufferAttribute(rockGeo.attributes.position, i);
  v.multiplyScalar(1 + 0.104 * sin(v.x * 6 + v.y * 8 + v.z * 4));
  rockGeo.attributes.position.setXYZ(i, v.x, v.y, v.z);
}
rockGeo.computeVertexNormals();
buildInstanced(rockGeo, rockMat, rockInstances, true);

// Merged static architecture (dock, chair, cooler, bucket, bridge, cabin, interior)
const staticBatches = new Map();
function addStatic(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz);
  dummy.scale.setScalar(1);
  dummy.updateMatrix();
  geo.applyMatrix4(dummy.matrix);
  if (!staticBatches.has(mat)) staticBatches.set(mat, []);
  staticBatches.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
}

const darkTrimMat = makeStandardMat(0x302822);
const ironMat = makeStandardMat(0x313636, { metalness: 0.64 });
const brassMat = makeStandardMat(0xc28a2a, { metalness: 0.52 });
const darkWoodMat = makeTexturedMat('wood_table_001', 0x9d705d);
const ropeMat = makeStandardMat(0xb69969);
const linenMat = makeStandardMat(0xe1d0ad);
const slateGreenMat = makeStandardMat(0x364d40);
darkWoodMat.color.setRGB(2.1, 3.48, 4.4);

const lanternGlassMat = makeStandardMat(0xffd751);
const windowGlassMat = makeStandardMat(0x736233, {
  roughness: 0.23,
  transparent: true,
  opacity: 0.42
});

function addBox(x, y, z, w, h, d, mat = woodMat, rz = 0, rx = 0, ry = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvOff = rand();
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const isTop = abs(norm.getY(i)) > 0.5;
    const sideCoord = abs(norm.getX(i)) > 0.5 ? pz : px;
    const tall = h > Math.max(w, d);
    const u = isTop ? (w > d ? pz : px) : tall ? sideCoord : py;
    const v = isTop ? (w > d ? px : pz) : tall ? py : sideCoord;
    uv.setXY(i, u * 0.53 + uvOff, v * 0.46 + uvOff);
  }
  addStatic(geo, mat, x, y, z, rx, ry, rz);
}

function addCyl(x, y, z, r, h, mat = darkWoodMat) {
  addStatic(new THREE.CylinderGeometry(r, r * 1.04, h, 14), mat, x, y, z);
}

function addRing(x, y, z, r, mat, vertical = false) {
  addStatic(new THREE.TorusGeometry(r, 0.016, 6, 24), mat, x, y, z, vertical ? 0 : PI / 2);
}

// Dock planks
for (let i = 0; i < 48; i++) {
  addBox(0, 0.751, 16.125 + i * 0.25, 3.33 + randRange(-0.05, 0.05), 0.138, 0.243, i % 7 === 0 ? darkWoodMat : woodMat);
}

// Lantern glow sprite texture
const lanternSprites = [];
const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 128;
const glowCtx = glowCanvas.getContext('2d');
const glowGrad = glowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
glowGrad.addColorStop(0, '#fff5b6');
glowGrad.addColorStop(0.18, '#ffac4a80');
glowGrad.addColorStop(1, '#ff932300');
glowCtx.fillStyle = glowGrad;
glowCtx.fillRect(0, 0, 128, 128);
const lanternGlowTex = new THREE.CanvasTexture(glowCanvas);

function addLantern(x, y, z) {
  addCyl(x, y, z, 0.1, 0.26, lanternGlassMat);
  for (const sy of [-1, 1]) {
    addCyl(x, y + sy * 0.149, z, 0.134, 0.047, ironMat);
    for (const sz of [-1, 1]) {
      addCyl(x + sy * 0.078, y, z + sz * 0.078, 0.011, 0.29, ironMat);
    }
  }
  addStatic(new THREE.ConeGeometry(0.154, 0.13, 8), ironMat, x, y + 0.22, z);
  addRing(x, y + 0.276, z, 0.056, brassMat, true);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: lanternGlowTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true
    })
  );
  sprite.position.set(x, y + 0.01, z);
  sprite.scale.setScalar(1.68);
  scene.add(sprite);
  lanternSprites.push(sprite);
}

// Dock pilings, ropes, lanterns
for (const side of [-1, 1]) {
  addBox(side * 1.31, 0.56, 22, 0.18, 0.28, 12, darkWoodMat);
  for (let i = 0; i < 5; i++) {
    const pz = 16.24 + i * 2.85;
    const px = side * 1.54;
    addBoxCollider(px, pz, 0.22, 0.22);
    addCyl(px, 0.34, pz, 0.114, 2.16);
    addCyl(px, 1.427, pz, 0.121, 0.024, woodMat);
    for (let w = 0; w < 4; w++) addRing(px, 1.12 + w * 0.037, pz, 0.12, ropeMat);
    if (i === 0 || i === 3) addLantern(px, 1.61, pz);
    if (i > 0) {
      const pts = Array.from({ length: 11 }, (_, k) => new THREE.Vector3(px, 1.2 - 0.22 * sin(k * 0.314), pz - k * 0.285));
      addStatic(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.023, 6), ropeMat, 0, 0, 0);
    }
  }
}

// Adirondack chair on dock
for (const side of [-1, 1]) {
  const cx = -0.84 + side * 0.31;
  for (const dz of [-1, 1]) addBox(cx, 1.05, 18.8 + dz * 0.28, 0.066, 0.55, 0.08, darkWoodMat);
  addBox(cx, 1.4, 18.8, 0.105, 0.06, 0.82);
}
for (let i = 0; i < 6; i++) {
  addBox(-0.84, 1.19 - i * 0.012, 18.46 + i * 0.119, 0.68, 0.05, 0.11);
  addBox(-1.13 + i * 0.116, 1.53, 19.14, 0.105, 0.93 - abs(i - 2.5) * 0.057, 0.06, woodMat, 0, 0.26);
}
addBoxCollider(-0.84, 18.84, 0.77, 0.89);

// Cooler, bucket & rope coil on dock
addBox(1.03, 0.99, 19.6, 0.61, 0.34, 0.4, slateGreenMat);
addBox(1.03, 1.18, 19.6, 0.63, 0.09, 0.42, linenMat);
addBox(1.03, 1.25, 19.6, 0.22, 0.06, 0.05, ironMat);
addBox(1.03, 1.12, 19.38, 0.094, 0.13, 0.025, brassMat);
addCyl(1.1, 1.02, 18.93, 0.175, 0.4, ironMat);
addRing(1.1, 1.22, 18.93, 0.18, brassMat);
addCyl(1.1, 1.225, 18.93, 0.153, 0.015, darkTrimMat);
for (let i = 0; i < 6; i++) addRing(1.18, 0.85 + i * 0.036, 17.34, 0.176 + i * 0.013, ropeMat);
addBoxCollider(1.04, 19.32, 0.59, 1.16);

// Cabin porch, deck, bridge & walls
addBox(11, 0.44, 25.1, 7.36, 1, 8.6, darkWoodMat);
for (let i = 0; i < 34; i++) addBox(11, 0.975, 20.94 + i * 0.252, 7.44, 0.11, 0.245);
for (let i = 0; i < 26; i++) addBox(6.39, 0.85, 21.2 + i * 0.246, 1.84, 0.146, 0.24);
for (const bx of [5.61, 7.13]) {
  addBox(bx, 0.68, 24.28, 0.134, 0.21, 6.45, darkWoodMat);
  for (const bz of [21.23, 23.32, 25.65]) {
    addCyl(bx, 0.12, bz, 0.081, 2.91);
    addBoxCollider(bx, bz, 0.155, 0.155);
    if (bx < 6) addRing(bx, 1.46, bz, 0.085, ropeMat);
  }
}
addBox(5.61, 1.57, 23.43, 0.11, 0.11, 4.6);
addLantern(5.61, 1.8, 21.23);

for (const side of [-1, 1]) {
  const wx = 11 + 3.4 * side;
  addBoxCollider(wx, 26, 0.16, 6.1);
  addBoxCollider(11 + side * 2.05, 23, 2.72, 0.16);
  for (let row = 0; row < 14; row++) {
    const wy = 1.14 + row * 0.221;
    addBox(11, wy, 29, 6.9, 0.217, 0.17, row % 3 ? woodMat : darkWoodMat);
    if (row >= 4 && row <= 10) {
      for (const s of [-1, 1]) addBox(wx, wy, 26 + s * 2.3, 0.17, 0.217, 1.49);
      for (const s of [-1, 1]) addBox(11 + side * 2.05 + s * 1.118, wy, 23, 0.49, 0.217, 0.17);
    } else {
      addBox(wx, wy, 26, 0.17, 0.217, 6);
      addBox(11 + side * 2.05, wy, 23, 2.71, 0.217, 0.17);
    }
    if (row >= 10 && side === 1) addBox(11, wy, 23, 1.4, 0.217, 0.18);
  }
  addBox(wx, 2.69, 26, 0.041, 1.58, 3.18, windowGlassMat);
  addBox(11 + side * 2.05, 2.69, 23, 1.79, 1.58, 0.034, windowGlassMat);
  for (let m = -2; m <= 2; m++) {
    addBox(wx, 2.69, 26 + m * 0.78, 0.23, 1.67, 0.063, darkWoodMat);
    addBox(11 + side * 2.05 + m * 0.445, 2.69, 23, 0.063, 1.67, 0.23, darkWoodMat);
  }
  for (const m of [-1, 0, 1]) {
    addBox(wx, 2.69 + m * 0.79, 26, 0.24, 0.072, 3.26, darkWoodMat);
    addBox(11 + side * 2.05, 2.69 + m * 0.79, 23, 1.91, 0.072, 0.24, darkWoodMat);
  }
  for (const pz of [21, 23, 29]) {
    addBox(wx, 2.58, pz, 0.252, 3.23, 0.25, darkWoodMat);
    addBoxCollider(wx, pz, 0.25, 0.25);
  }
  addBox(11 + side * 0.71, 2.15, 23, 0.14, 2.29, 0.26, darkWoodMat);
  addBox(wx, 4.13, 25.1, 0.28, 0.23, 9, darkWoodMat);
  addBox(11 + 2 * side, 5.39, 25.1, 4.94, 0.15, 9.28, ironMat, -side * 0.611);
  for (let r = 0; r < 34; r++) {
    addBox(11 + 2 * side, 5.477, 20.5 + r * 0.28, 4.93, 0.053, 0.031, darkTrimMat, -side * 0.611);
  }
  for (const ez of [20.45, 22.88, 29.7]) {
    addBox(11 + 2 * side, 5.29, ez, 5.1, 0.26, 0.18, darkWoodMat, -side * 0.611);
  }
  addLantern(11 + side * 0.99, 2.81, 22.71);
}

for (const gz of [23, 29]) {
  for (let t = 0; t < 11; t++) addBox(11, 4.21 + t * 0.225, gz, 6.7 - t * 0.625, 0.23, 0.18);
  addBox(11, 4.08, gz, 7.4, 0.19, 0.3, darkWoodMat);
}
for (let i = 0; i < 5; i++) {
  const bz = 23.2 + i * 1.4;
  addBox(11, 4.14, bz, 6.96, 0.18, 0.18, darkWoodMat);
  for (const s of [-1, 1]) addBox(11 + s * 1.68, 5.36, bz, 4.27, 0.15, 0.15, darkWoodMat, -s * 0.611);
}
addBox(11, 4.1, 20.84, 7.27, 0.22, 0.21, darkWoodMat);
for (let i = 0; i < 9; i++) addBox(11, 4.15 + i * 0.25, 20.82, 0.115, 0.27, 0.133, darkWoodMat);
addBox(11, 6.8, 25.1, 0.23, 0.2, 9.5, darkWoodMat);
addBoxCollider(11, 29, 6.78, 0.22);

// Hinged cabin door
const doorPivot = new THREE.Group();
doorPivot.position.set(10.34, 1.03, 23);
scene.add(doorPivot);
for (let i = 0; i < 7; i++) {
  addMesh(new THREE.BoxGeometry(0.186, 2.19, 0.112), i % 2 ? darkWoodMat : woodMat, doorPivot).position.set(
    0.094 + i * 0.188,
    1.095,
    0
  );
}
for (const s of [-1, 1]) {
  addMesh(new THREE.SphereGeometry(0.061), brassMat, doorPivot).position.set(1.15, 1.02, s * 0.088);
}

// Cabin interior (shelves, books, mug, bed, rug, stove, desk, lanterns)
for (let i = 0; i < 2; i++) {
  const sy = 2.27 + i * 0.67;
  addBox(11.44, sy, 28.76, 1.98, 0.089, 0.36, darkWoodMat);
  for (let b = 0; b < 8; b++) {
    const bh = 0.27 + 0.11 * sin(b * 3.46 + i);
    const bx = 10.64 + b * 0.103;
    addBox(bx, sy + 0.043 + bh * 0.5, 28.7, 0.096, bh, 0.216, [darkWoodMat, linenMat, slateGreenMat, darkTrimMat][(b + i) % 4]);
    addBox(bx, sy + 0.1, 28.587, 0.091, 0.013, 0.015, brassMat);
  }
  addCyl(12.06, sy + 0.188, 28.71, 0.112, 0.283, linenMat);
  addCyl(12.06, sy + 0.341, 28.71, 0.128, 0.035, brassMat);
}
for (let i = 0; i < 3; i++) {
  addBox(13.76, 1.979 + i * 0.073, 26.04, 0.39, 0.068, 0.259, i === 1 ? linenMat : slateGreenMat, 0, 0, i * 0.15);
}
addCyl(13.45, 2.045, 25, 0.099, 0.204, linenMat);
addCyl(13.45, 2.15, 25, 0.09, 0.01, darkTrimMat);
addRing(13.568, 2.045, 25, 0.058, linenMat, true);

addBox(9, 1.24, 27.51, 1.89, 0.4, 2.54, darkWoodMat);
addBox(9, 1.5, 27.51, 1.84, 0.23, 2.49, linenMat);
addBox(9, 1.64, 27.15, 1.87, 0.135, 1.78, slateGreenMat);
for (const px of [8.57, 9.45]) addBox(px, 1.72, 28.36, 0.77, 0.21, 0.49, linenMat);
addBoxCollider(9, 27.51, 1.89, 2.54);

addBox(11, 1.044, 26, 1.9, 0.02, 2.72, makeStandardMat(0x90472c));
for (let i = 0; i < 14; i++) addBox(11, 1.06, 24.8 + i * 0.184, 1.84, 0.01, 0.026, linenMat);

addBox(13.33, 1.53, 28, 0.94, 1.02, 0.84, ironMat);
addBox(13.33, 1.55, 27.57, 0.63, 0.48, 0.05, lanternGlassMat);
addCyl(13.33, 3.98, 28, 0.14, 4.1, ironMat);
addCyl(13.33, 6.04, 28, 0.22, 0.095, ironMat);
addBoxCollider(13.33, 28, 0.98, 0.9);

addBox(13.64, 1.89, 25.4, 0.95, 0.115, 1.85);
for (const lx of [13.3, 13.98]) {
  for (const lz of [24.62, 26.18]) addBox(lx, 1.47, lz, 0.1, 0.89, 0.1, darkWoodMat);
}
addBoxCollider(13.64, 25.4, 0.96, 1.85);

addLantern(13.6, 2.13, 25.4);
addLantern(11, 3.59, 26);
addCyl(11, 4.99, 26, 0.018, 2.4, ironMat);

for (const [mat, geos] of staticBatches) {
  addMesh(mergeGeometries(geos), mat);
}
staticBatches.clear();

const warmLights = [
  [11, 3.21, 22, 12],
  [11.2, 3.34, 26, 11],
  [0, 1.84, 16.33, 4]
].map(([x, y, z, intensity]) => {
  const light = new THREE.PointLight(0xffac51, intensity, 8, 1.8);
  light.position.set(x, y, z);
  scene.add(light);
  return { light, base: intensity };
});

export function toggleDoor() {
  doorOpen = !doorOpen;
}

export function toggleLights() {
  lightsOn = !lightsOn;
}

let wasNight = false;
let lightLevel = 1;

export function updateEnvironment(dt) {
  if (atmosphere.night && !wasNight) lightsOn = true;
  wasNight = atmosphere.night;

  woodMat.roughness = 0.55 - atmosphere.wetness * 0.29;
  rockMat.roughness = 0.79 - atmosphere.wetness * 0.38;
  grassGroundMat.roughness = 0.89 - atmosphere.wetness * 0.26;
  forestGroundMat.roughness = 0.9 - atmosphere.wetness * 0.3;
  woodMat.color.setRGB(4.8, 9.7, 14).multiplyScalar(1 - atmosphere.wetness * 0.24);
  rockMat.color.set(0xa8a7df).multiplyScalar(1 - atmosphere.wetness * 0.28);

  doorPivot.rotation.y += ((doorOpen ? -1.55 : 0) - doorPivot.rotation.y) * (1 - Math.exp(-dt * 8));
  lightLevel += (Number(lightsOn) - lightLevel) * (1 - Math.exp(-dt * 6));

  lanternGlassMat.emissive.set(0xff9b37).multiplyScalar(lightLevel * 3.1);
  windowGlassMat.emissive.set(0xff902e).multiplyScalar(lightLevel * (1.8 - atmosphere.light));
  lanternSprites.forEach((sp) => {
    sp.material.opacity =
      lightLevel * ((0.78 - 0.26 * atmosphere.light) * clamp((sp.position.distanceTo(camera.position) - 1.5) / 5, 0.09, 1));
  });
  warmLights.forEach(({ light, base }) => {
    light.intensity = base * lightLevel * (1 + 0.04 * sin(atmosphere.t * 9));
  });
  mountainMats.forEach((mat, idx) => {
    mat.color
      .set(0x23413a)
      .multiplyScalar(0.16 + atmosphere.light * 0.84)
      .lerp(scene.fog.color, clamp(0.18 + 0.185 * idx + atmosphere.fog * 0.63 + atmosphere.rain * 0.26));
  });
  pineMeshes.forEach((mesh, idx) => {
    const nearCount = nearPineCounts[idx];
    const farFrac = (isMobile ? [0.12, 0.36, 0.68] : [0.24, 0.64, 1])[atmosphere.q];
    mesh.count = nearCount + Math.floor((mesh.instanceMatrix.count - nearCount) * farFrac);
  });
  grassMeshes.forEach((mesh, idx) => {
    const frac = idx === 3 ? 1 : (isMobile ? [0.29, 0.48, 0.76] : [0.57, 0.81, 1])[atmosphere.q];
    mesh.count = Math.floor(mesh.instanceMatrix.count * frac);
  });
}

// Shoreline ferns & cattails, mist, sunbeams, butterflies, fireflies, rain drips
const lifeDummy = new THREE.Object3D();

function makeCanvasTex(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const softGlowTex = makeCanvasTex((c2d) => {
  const g = c2d.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, '#ffffffff');
  g.addColorStop(0.45, '#ffffff60');
  g.addColorStop(1, '#ffffff00');
  c2d.fillStyle = g;
  c2d.fillRect(0, 0, 256, 256);
});

const shorePlants = [true, false].map((isFern) => {
  const tex = makeCanvasTex((c2d) => {
    for (let s = -5; s <= 5; s++) {
      c2d.save();
      c2d.translate(128 + s * 6, 256);
      c2d.rotate(s * (isFern ? 0.23 : 0.075));
      const h = 140 + 78 * cos(s * 4.1);
      c2d.strokeStyle = isFern ? '#69913b' : '#91834b';
      c2d.lineWidth = 2;
      c2d.beginPath();
      c2d.moveTo(0, 0);
      c2d.quadraticCurveTo(s, -h * 0.6, 0, -h);
      c2d.stroke();
      if (isFern) {
        for (let l = 2; l <= 15; l++) {
          for (const side of [-1, 1]) {
            const ly = (l * h) / 16;
            c2d.fillStyle = l % 3 ? '#537829' : '#76963b';
            c2d.beginPath();
            c2d.ellipse(s * 0.4 + side * 7, -ly, 3, 15 - l * 0.46, side * 0.99, 0, PI * 2);
            c2d.fill();
          }
        }
      } else {
        c2d.fillStyle = '#6f7d34';
        c2d.beginPath();
        c2d.moveTo(0, 0);
        c2d.quadraticCurveTo(s * 12, -92, s * 17, -145);
        c2d.quadraticCurveTo(s * 8, -70, 0, 0);
        c2d.fill();
        if (s % 2 === 0) {
          c2d.fillStyle = '#814821';
          c2d.fillRect(-3, -h, 6, 30);
        } else {
          c2d.fillStyle = '#efdb9c';
          for (let l = 0; l < 6; l++) {
            c2d.beginPath();
            c2d.arc(4 * cos(l * 1.04), 4 * sin(l * 1.04) - h, 2.5, 0, 7);
            c2d.fill();
          }
        }
      }
      c2d.restore();
    }
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.42 });
  applyWindSway(mat, isFern ? 0.045 : 0.09);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), mat, 260);
  let count = 0;
  for (let i = 0; i < 255; i++) {
    const a = i * 2.39996;
    const r = 26 + (isFern ? 1.3 : 0.12) + sin(i * 8.21) * 0.5;
    let x = (sin(a) * r) / 0.81;
    let z = cos(a) * r;
    const snap = (r - lakeSDF(x, z) + (r - 26)) / r;
    x *= snap;
    z *= snap;
    if (z > 16 && x > -2 && x < 16) continue;
    const scale = (isFern ? 0.51 : 1.08) + 0.17 * cos(i * 123);
    lifeDummy.position.set(x, terrainHeight(x, z) + scale * 0.43, z);
    lifeDummy.scale.set(scale, scale, 1);
    lifeDummy.rotation.y = i * 2.51;
    lifeDummy.updateMatrix();
    mesh.setMatrixAt(count++, lifeDummy.matrix);
  }
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, total: count };
});

const mistQuad = new THREE.PlaneGeometry();
function makeMistLayer(count, additive = false) {
  const mat = new THREE.MeshBasicMaterial({
    map: softGlowTex,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    color: additive ? 0xffd997 : 0xffffff
  });
  const mesh = new THREE.InstancedMesh(mistQuad, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

const lakeMist = makeMistLayer(isMobile ? 5 : 12);
const sunBeams = isMobile ? null : makeMistLayer(5, true);
const butterflies = new THREE.InstancedMesh(
  new THREE.SphereGeometry(1, 6, 4),
  new THREE.MeshBasicMaterial({ color: 0xffcf78, side: THREE.DoubleSide }),
  28
);
const fireflies = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(),
  new THREE.MeshBasicMaterial({
    map: softGlowTex,
    color: 0xffef78,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }),
  40
);
const roofDrips = new THREE.InstancedMesh(
  butterflies.geometry,
  new THREE.MeshBasicMaterial({ color: 0xcde4e9, transparent: true, opacity: 0.6 }),
  108
);
scene.add(butterflies, fireflies, roofDrips);
for (const m of [butterflies, fireflies, roofDrips]) m.frustumCulled = false;

let mistWindOffset = 0;

export function updateAmbientLife(dt) {
  const { q, t, light, rain, fog: fogAmt, cloud, windX } = atmosphere;
  mistWindOffset += dt * windX;

  for (const { mesh, total } of shorePlants) {
    mesh.count = Math.floor(total * (q === 0 ? 0.25 : q === 1 ? 0.59 : 1));
  }

  lakeMist.visible = q > 0;
  if (lakeMist.visible) {
    lakeMist.count = q === 1 || isMobile ? 5 : 12;
    lakeMist.material.opacity = (0.075 + fogAmt * 0.36 + rain * 0.055) * (0.24 + light * 0.76);
    lifeDummy.quaternion.copy(camera.quaternion);
    for (let i = 0; i < lakeMist.count; i++) {
      lifeDummy.position.set(
        18 * sin(i * 7.1 + mistWindOffset * 0.021),
        0.53 + 0.24 * sin(t * 0.21 + i),
        19 * cos(i * 2.4 + t * 0.013)
      );
      lifeDummy.scale.set(17 + (i % 4), 1.65 + (i % 3), 1);
      lifeDummy.updateMatrix();
      lakeMist.setMatrixAt(i, lifeDummy.matrix);
    }
    lakeMist.instanceMatrix.needsUpdate = true;
  }

  if (sunBeams) {
    sunBeams.material.opacity = 0.065 * (1 - cloud) * light * (1 - abs(atmosphere.solar - 15) / 5);
    sunBeams.visible = q === 2 && sunBeams.material.opacity > 0.002;
    if (sunBeams.visible) {
      lifeDummy.quaternion.copy(camera.quaternion);
      lifeDummy.rotateZ(-0.51);
      for (let i = 0; i < sunBeams.count; i++) {
        lifeDummy.position.set(-7 - i * 2.4, 5.6, 28 + (i % 2));
        lifeDummy.scale.set(0.85 + (i % 3), 16, 1);
        lifeDummy.updateMatrix();
        sunBeams.setMatrixAt(i, lifeDummy.matrix);
      }
      sunBeams.instanceMatrix.needsUpdate = true;
    }
  }

  const isDuskNight = light < 0.34;
  butterflies.count = fireflies.count = roofDrips.count = 0;
  const bugCount = q === 0 ? 0 : isMobile ? 6 : q === 2 ? 14 : 9;
  if (rain < 0.2) {
    for (let i = 0; i < bugCount * (isDuskNight ? 2 : 1); i++) {
      const bx = sin(i * 4.8) * 12 + sin(t * 0.78 + i) * 1.8;
      const bz = 20 + (i % 9) + cos(t * 0.76 + i * 2);
      const by = Math.max(0.25, terrainHeight(bx, bz)) + 0.73 + 0.39 * sin(t * 2 + i);
      if (bx > 5 && bz > 20) continue;
      lifeDummy.position.set(bx, by, bz);
      if (isDuskNight) {
        lifeDummy.quaternion.copy(camera.quaternion);
        lifeDummy.scale.setScalar(0.03 + 0.18 * (0.5 + 0.5 * sin(i + t * 2.4)));
        lifeDummy.updateMatrix();
        fireflies.setMatrixAt(fireflies.count++, lifeDummy.matrix);
      } else {
        for (const s of [-1, 1]) {
          lifeDummy.rotation.set(0.28, i + t, s * (0.67 + sin(t * (i % 2 ? 29 : 52)) * 0.72));
          lifeDummy.position.x = bx + s * 0.025;
          lifeDummy.scale.set(i % 2 ? 0.038 : 0.067, i % 2 ? 0.022 : 0.008, 0.006);
          lifeDummy.updateMatrix();
          butterflies.setMatrixAt(butterflies.count++, lifeDummy.matrix);
        }
      }
    }
  }

  if (rain > 0.02) {
    const dripCount = Math.floor(108 * rain * (q === 2 ? 1 : 0.48));
    for (let i = 0; i < dripCount; i++) {
      const p = (t * 3 + i * 0.618) % 1;
      lifeDummy.rotation.set(0, 0, 0);
      lifeDummy.scale.set(0.013, 0.067, 0.013);
      if (i % 2) {
        lifeDummy.position.set(sin(i * 56) * 1.47, 0.83 + 4 * p * (1 - p) * 0.094, 16.3 + ((i * 0.57) % 11));
      } else {
        lifeDummy.position.set(11 + sin(i * 7.44) * 3.6, 4.14 - p * p * 3.14, 20.58);
      }
      lifeDummy.updateMatrix();
      roofDrips.setMatrixAt(roofDrips.count++, lifeDummy.matrix);
    }
  }

  for (const m of [butterflies, fireflies, roofDrips]) {
    m.visible = m.count > 0;
    if (m.visible) m.instanceMatrix.needsUpdate = true;
  }
}
