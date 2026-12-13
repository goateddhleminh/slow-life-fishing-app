import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { playSfx } from '../systems/audio.js';
import { addWaterRipple, atmosphere, camera, scene } from './world.js';
import {
  barkMat,
  doorOpen,
  groundHeight,
  insideCabin,
  isWalkable,
  isWaterCastable,
  makeStandardMat,
  rockMat,
  softGlowTex,
  terrainHeight,
  woodMat
} from './environment.js';

const { hypot, sin, cos, abs, round } = Math;

// --- Companion dog "Mây" ---
const dogRoot = new THREE.Group();
const dogBodyGroup = new THREE.Group();
scene.add(dogRoot);
dogRoot.add(dogBodyGroup);

const FUR_GOLD = 0xc17c31;
const FUR_CREAM = 0xf6c982;
const FUR_EAR = 0x934c1e;
const FUR_DARK = 0x241915;

const dogMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
const unitSphere = new THREE.SphereGeometry(1, 14, 10);

function buildColoredPart(parent, specs, y = 0, z = 0) {
  const geo = mergeGeometries(
    specs.map(([hex, px, py, pz, sx, sy, sz, rx = 0, rz = 0]) => {
      const g = unitSphere.clone().scale(sx, sy, sz).rotateX(rx).rotateZ(rz).translate(px, py, pz);
      const col = new THREE.Color(hex);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) col.toArray(colors, i);
      return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    })
  );
  const mesh = new THREE.Mesh(geo, dogMat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.set(0, y, z);
  parent.add(mesh);
  return mesh;
}

const torsoSpecs = [
  [FUR_GOLD, 0, 0.38, 0, 0.163, 0.18, 0.355],
  [FUR_CREAM, 0, 0.39, 0.2, 0.148, 0.199, 0.147],
  [FUR_GOLD, 0, 0.51, 0.195, 0.16, 0.196, 0.152, 0.42],
  [0x286058, 0, 0.585, 0.242, 0.164, 0.048, 0.164, -0.21],
  [0xe7ac53, 0, 0.536, 0.383, 0.034, 0.041, 0.014]
];
for (let i = 0; i < 14; i++) {
  torsoSpecs.push([i % 2 ? FUR_GOLD : FUR_CREAM, sin(i * 3) * 0.11, 0.371 + 0.016 * i, 0.304, 0.028, 0.087, 0.044, 0.46, sin(i) * 0.25]);
}
buildColoredPart(dogBodyGroup, torsoSpecs);

const headSpecs = [
  [FUR_GOLD, 0, 0, 0, 0.166, 0.154, 0.161],
  [FUR_CREAM, 0, -0.05, 0.134, 0.104, 0.073, 0.117],
  [FUR_DARK, 0, -0.028, 0.236, 0.052, 0.037, 0.032],
  [FUR_DARK, 0, -0.104, 0.157, 0.068, 0.014, 0.067],
  [0xe58d87, 0, -0.125, 0.194, 0.039, 0.044, 0.019, 0.37]
];
for (const s of [-1, 1]) {
  headSpecs.push(
    [FUR_EAR, s * 0.15, -0.04, -0.013, 0.058, 0.14, 0.095, -0.27, s * 0.18],
    [FUR_DARK, s * 0.081, 0.018, 0.137, 0.022, 0.025, 0.023],
    [0xffffef, s * 0.082, 0.026, 0.156, 0.006, 0.006, 0.005],
    [FUR_CREAM, s * 0.082, 0.061, 0.121, 0.038, 0.014, 0.022, 0, s * 0.23]
  );
}
const dogHead = buildColoredPart(dogBodyGroup, headSpecs, 0.696, 0.281);
const dogTail = buildColoredPart(
  dogBodyGroup,
  [
    [FUR_GOLD, 0, 0.039, -0.104, 0.047, 0.052, 0.17, 0.4],
    [FUR_CREAM, 0, 0.069, -0.263, 0.037, 0.056, 0.141, -0.17]
  ],
  0.445,
  -0.263
);
const dogLegs = [-1, 1, -1, 1].map((side, idx) =>
  buildColoredPart(
    dogRoot,
    [
      [FUR_GOLD, side * 0.112, -0.07, 0, 0.063, 0.139, idx >= 2 ? 0.093 : 0.06, idx >= 2 ? 0.4 : -0.12],
      [FUR_CREAM, side * 0.112, -0.2, 0, 0.042, 0.127, 0.045],
      [FUR_CREAM, side * 0.112, -0.307, 0.025, 0.053, 0.041, 0.082]
    ],
    0.343,
    idx >= 2 ? -0.189 : 0.184
  )
);

export const dogState = { x: 0.4, z: 21.8, state: 'Idle' };
let petTimer = 0;
let walkCycle = 0;
let repathTimer = 0;
let dogPath = [];

export function petDog() {
  petTimer = 2.35;
  playSfx('pet');
}

export function resetDog() {
  dogState.x = 0.4;
  dogState.z = 21.8;
  petTimer = 0;
  repathTimer = 0;
  dogPath = [];
  dogState.state = 'Idle';
}

const dogWalkable = (x, z) => isWalkable(x, z) && hypot(x + 3.8, z - 28.5) > 0.93;

function computeDogPath(goalX, goalZ) {
  const start = round(dogState.x * 2) + 100 + (round(dogState.z * 2) + 100) * 201;
  const queue = [start];
  const prev = new Map([[start, start]]);
  let best = start;
  let bestDist = Infinity;

  for (let i = 0; i < queue.length && i < 3300; i++) {
    const node = queue[i];
    const nx = ((node % 201) - 100) / 2;
    const nz = (Math.floor(node / 201) - 100) / 2;
    const d = hypot(goalX - nx, goalZ - nz);
    if (d < bestDist) {
      best = node;
      bestDist = d;
    }
    if (d < 0.55) break;
    for (const step of [1, -1, 201, -201]) {
      const next = node + step;
      if (prev.has(next)) continue;
      const gx = ((next % 201) - 100) / 2;
      const gz = (Math.floor(next / 201) - 100) / 2;
      if (
        abs(gx) > 49 ||
        abs(gz) > 49 ||
        !dogWalkable(gx, gz) ||
        !dogWalkable((gx + nx) / 2, (gz + nz) / 2) ||
        abs(groundHeight(gx, gz) - groundHeight(nx, nz)) > 0.51
      ) {
        continue;
      }
      prev.set(next, node);
      queue.push(next);
    }
  }

  dogPath = [];
  let cur = best;
  while (cur !== start) {
    dogPath.push({ x: ((cur % 201) - 100) / 2, z: (Math.floor(cur / 201) - 100) / 2 });
    cur = prev.get(cur);
  }
}

export function updateDog(dt, playerX, playerZ, visible, aboardBoat) {
  dogRoot.visible = visible;
  if (!visible) return;

  const s = dogState;
  const sheltering = atmosphere.rain > 0.39 || (insideCabin(s.x, s.z) && !doorOpen);
  const targetX = sheltering ? (doorOpen ? 11.5 : 9) : aboardBoat ? 0.5 : playerX;
  const targetZ = sheltering ? (doorOpen ? 25 : 22) : aboardBoat ? 18 : playerZ;
  const distToTarget = hypot(targetX - s.x, targetZ - s.z);

  petTimer -= dt;
  repathTimer -= dt;

  const shouldFollow = distToTarget > (sheltering ? 0.91 : aboardBoat ? 1.05 : 1.64) && petTimer <= 0;
  if (shouldFollow && repathTimer <= 0) {
    computeDogPath(targetX, targetZ);
    repathTimer = 1.08;
  }
  if (!shouldFollow) dogPath = [];

  const wp = dogPath.at(-1);
  s.state = petTimer > 0 ? 'Interact' : wp ? 'Follow' : sheltering ? 'Rest' : s.z < 26 ? 'Sit' : 'Idle';

  const dx = (wp?.x ?? playerX) - s.x;
  const dz = (wp?.z ?? playerZ) - s.z;
  if (wp) {
    const segDist = hypot(dx, dz);
    const step = Math.min(1, (dt * Math.min(3.6, 1 + distToTarget * 0.39)) / Math.max(segDist, 0.001));
    const nx = s.x + dx * step;
    const nz = s.z + dz * step;
    if (dogWalkable(nx, nz)) {
      s.x = nx;
      s.z = nz;
      walkCycle += dt * 12;
      if (segDist < 0.105) dogPath.pop();
    } else {
      dogPath = [];
    }
  }

  const dyaw = Math.atan2(dx, dz) - dogRoot.rotation.y;
  dogRoot.rotation.y += Math.atan2(sin(dyaw), cos(dyaw)) * Math.min(1, dt * 7);
  dogRoot.position.set(s.x, groundHeight(s.x, s.z), s.z);

  const sitting = s.state === 'Sit' || s.state === 'Interact';
  const resting = s.state === 'Rest';
  dogBodyGroup.position.y += ((resting ? -0.185 : sitting ? -0.083 : 0) - dogBodyGroup.position.y) * Math.min(1, dt * 6);
  dogBodyGroup.rotation.x += ((sitting ? -0.33 : 0) - dogBodyGroup.rotation.x) * Math.min(1, dt * 6);

  dogLegs.forEach((leg, idx) => {
    const folded = resting || (sitting && idx >= 2);
    leg.scale.y = folded ? 0.43 : 1;
    leg.position.y = leg.scale.y * 0.343;
    leg.rotation.x = wp ? sin(walkCycle + (idx === 0 || idx === 3 ? 0 : Math.PI)) * 0.48 : folded ? -0.7 : 0;
  });

  dogTail.rotation.y = sin(atmosphere.t * (petTimer > 0 ? 17 : 7)) * (resting ? 0.03 : petTimer > 0 ? 0.95 : 0.49);
  dogHead.rotation.z = petTimer > 0 ? 0.3 : sin(atmosphere.t * 1.5) * 0.06;
  dogHead.rotation.x = resting ? 0.39 : -0.12 + sin(walkCycle) * 0.06;
}

// --- Rowboat ---
const BOAT_DOCK = { x: 2.96, z: 17.7 };
export const boatState = { aboard: false, returning: false, ...BOAT_DOCK, speed: 0 };
export const isBoatNearDock = () => hypot(boatState.x - BOAT_DOCK.x, boatState.z - BOAT_DOCK.z) < 0.68;

let boatVx = 0;
let boatVz = 0;
let oarPhase = 0;

const boatGroup = new THREE.Group();
scene.add(boatGroup);

export function resetBoat() {
  Object.assign(boatState, BOAT_DOCK, { speed: 0, aboard: false, returning: false });
  boatVx = 0;
  boatVz = 0;
  boatGroup.rotation.y = 0;
}

const hullWoodGeos = [];
const hullTrimGeos = [];
const HULL_PROFILE = [
  [0.39, -0.17],
  [0.53, 0.03],
  [0.61, 0.19],
  [0.66, 0.36],
  [0.7, 0.49],
  [0.72, 0.54]
];

for (const side of [-1, 1]) {
  for (let strake = 0; strake < 5; strake++) {
    const verts = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i <= 26; i++) {
      const f = i / 26;
      const l = 2 * f - 1;
      for (let e = 0; e < 2; e++) {
        const [hw, hy] = HULL_PROFILE[strake + e];
        const w = hw * (1 - 0.28 * l * l - 0.67 * Math.max(0, l) ** 2);
        verts.push(side * (w + (e ? 0.016 : 0)), hy + 0.19 * Math.pow(l, 4), -l * (1.55 + hy * 0.29));
        uvs.push(f, (strake + e) * 0.13);
      }
      const v = i * 2;
      if (i) idx.push(v - 2, v - 1, v, v, v - 1, v + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    (strake === 4 ? hullTrimGeos : hullWoodGeos).push(g);
  }
}

for (let i = -6; i <= 6; i++) {
  const z = i * 0.205;
  hullWoodGeos.push(new THREE.BoxGeometry(0.94 - 0.29 * z * z, 0.06, 0.198).translate(0, 0.105, z));
}
for (const z of [-0.76, 0.34, 0.98]) {
  hullWoodGeos.push(new THREE.BoxGeometry(1.23 - 0.19 * z * z, 0.06, 0.28).translate(0, 0.375, z));
}
hullWoodGeos.push(new THREE.BoxGeometry(0.93, 0.79, 0.09).rotateX(0.25).translate(0, 0.297, 1.59));
hullTrimGeos.push(new THREE.BoxGeometry(0.082, 0.75, 0.12).rotateX(-0.25).translate(0, 0.35, -1.63));

function addMergedBoatPart(parent, geos, mat) {
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
}

const boatWoodMat = woodMat.clone();
boatWoodMat.side = THREE.DoubleSide;
boatWoodMat.color.setRGB(6.8, 6.4, 5.4);
const boatTrimMat = makeStandardMat(0x284c49, { side: THREE.DoubleSide, roughness: 0.36 });
addMergedBoatPart(boatGroup, hullWoodGeos, boatWoodMat);
addMergedBoatPart(boatGroup, hullTrimGeos, boatTrimMat);

const oars = [-1, 1].map((side) => {
  const g = new THREE.Group();
  g.position.set(0.68 * side, 0.54, -0.28);
  boatGroup.add(g);
  const shaft = new THREE.CylinderGeometry(0.028, 0.036, 1.58, 9).rotateZ(Math.PI / 2).translate(side * 0.29, 0, 0);
  const blade = new THREE.SphereGeometry(1, 10, 6).scale(0.44, 0.032, 0.118).translate(1.33 * side, 0, 0);
  addMergedBoatPart(g, [shaft, blade], boatWoodMat);
  return g;
});

function canBoatOccupy(x, z) {
  if (z > 13.8) return x >= 2.83 && x <= 3.25 && z <= BOAT_DOCK.z;
  if (!isWaterCastable(x, z)) return false;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    if (!isWaterCastable(x + sin(a) * 2, z + cos(a) * 2)) return false;
  }
  return true;
}

export function steerBoat(dt, fwd, right, yaw, canMove) {
  if (!canMove) {
    boatState.speed = boatVx = boatVz = 0;
    return;
  }
  const s = boatState;
  let dx = right * cos(yaw) - fwd * sin(yaw);
  let dz = -fwd * cos(yaw) - right * sin(yaw);

  if (s.returning) {
    const aligned = abs(s.x - BOAT_DOCK.x) < 0.09;
    dx = BOAT_DOCK.x - s.x;
    dz = (aligned ? BOAT_DOCK.z : Math.min(12.6, s.z)) - s.z;
    if (isBoatNearDock()) {
      resetBoat();
      return;
    }
  }

  const spdScale = (s.returning ? 4 : 3.6) / Math.max(s.returning ? 0.1 : 1, hypot(dx, dz));
  const accel = 1 - Math.exp(-dt * (dx || dz ? 3 : 4.6));
  boatVx += (dx * spdScale - boatVx) * accel;
  boatVz += (dz * spdScale - boatVz) * accel;
  if (s.returning && abs(s.x - BOAT_DOCK.x) < 0.09) {
    s.x = BOAT_DOCK.x;
    boatVx = 0;
  }

  const nx = s.x + dt * boatVx;
  const nz = s.z + dt * boatVz;
  if (canBoatOccupy(nx, s.z)) s.x = nx;
  else boatVx = 0;
  if (canBoatOccupy(s.x, nz)) s.z = nz;
  else boatVz = 0;

  if (s.returning && hypot(boatVx, boatVz) < 0.02 && dt > 0) {
    resetBoat();
    return;
  }

  s.speed = hypot(boatVx, boatVz);
  if (!dx && !dz && s.speed < 0.1) s.speed = boatVx = boatVz = 0;
  if (s.speed > 0.16) {
    const dyaw = Math.atan2(-boatVx, -boatVz) - boatGroup.rotation.y;
    boatGroup.rotation.y += Math.atan2(sin(dyaw), cos(dyaw)) * Math.min(1, dt * 3);
    const prevPhase = oarPhase;
    oarPhase += (1.9 + s.speed * 0.82) * dt;
    if (sin(prevPhase) < 0 && sin(oarPhase) >= 0) {
      playSfx('paddle');
      addWaterRipple(s.x - boatVx * 0.41, s.z - boatVz * 0.41, 0.92);
    }
  }
}

export function updateBoatVisuals() {
  const wave = sin(atmosphere.t * 1.54) * Math.min(1.7, 0.65 + atmosphere.wind * 0.4);
  boatGroup.position.set(boatState.x, 0.032 * wave, boatState.z);
  boatGroup.rotation.x = 0.016 * wave;
  boatGroup.rotation.z = 0.024 * cos(atmosphere.t * 1.26);
  const strokeAmt = Math.min(1, boatState.speed * 0.8);
  oars.forEach((oar, idx) => {
    const sign = idx ? 1 : -1;
    oar.rotation.set(
      0.14,
      sign * (0.52 * sin(oarPhase) * strokeAmt + 0.92 * (1 - strokeAmt)),
      sign * (-0.08 - strokeAmt * (0.18 + 0.25 * cos(oarPhase))),
      'YXZ'
    );
  });
  return boatGroup.position.y;
}

// --- Coffee mug & Campfire ---
export const CAMPFIRE_POS = { x: -3.8, z: 28.5 };
export const mugState = { held: false };

const mugGroup = new THREE.Group();
const campfireGroup = new THREE.Group();
camera.add(mugGroup);
scene.add(campfireGroup);
campfireGroup.position.set(CAMPFIRE_POS.x, terrainHeight(CAMPFIRE_POS.x, CAMPFIRE_POS.z), CAMPFIRE_POS.z);

const ceramicMat = makeStandardMat(0x87ac99, { roughness: 0.3 });
function addMugPart(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  mugGroup.add(m);
  m.position.set(x, y, z);
  return m;
}
addMugPart(new THREE.CylinderGeometry(0.065, 0.053, 0.133, 36, 1, true), ceramicMat);
addMugPart(new THREE.TorusGeometry(0.065, 0.004, 8, 36), ceramicMat, 0, 0.068).rotation.x = Math.PI / 2;
addMugPart(new THREE.CylinderGeometry(0.061, 0.061, 0.004, 36), makeStandardMat(0x321806), 0, 0.058);
addMugPart(new THREE.TorusGeometry(0.038, 0.009, 10, 26), ceramicMat, 0.068);
addMugPart(new THREE.SphereGeometry(1, 16, 12), makeStandardMat(0x956554), 0.113, -0.033, 0.042).scale.set(0.054, 0.064, 0.078);
addMugPart(new THREE.CylinderGeometry(0.07, 0.082, 0.28, 20), makeStandardMat(0x354b4a), 0.16, -0.12, 0.159).rotation.x = -1.12;

const steamMat = new THREE.SpriteMaterial({ map: softGlowTex, opacity: 0.19, transparent: true, depthWrite: false });
const smokeMat = steamMat.clone();
const emberMat = new THREE.SpriteMaterial({
  map: softGlowTex,
  color: 0xff7c16,
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false
});

function makeSprites(parent, mat, count) {
  return Array.from({ length: count }, () => {
    const sp = new THREE.Sprite(mat);
    parent.add(sp);
    return sp;
  });
}

const flameMesh = new THREE.InstancedMesh(
  new THREE.ConeGeometry(0.093, 0.45, 9, 3),
  new THREE.MeshBasicMaterial({
    color: 0xffac3c,
    transparent: true,
    opacity: 0.83,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }),
  9
);
campfireGroup.add(flameMesh);

const mugSteam = makeSprites(mugGroup, steamMat, 5);
const fireEmbers = makeSprites(campfireGroup, emberMat, 8);
const fireSmoke = makeSprites(campfireGroup, smokeMat, 4);

const fireStones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16), rockMat, 13);
const fireLogs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.072, 0.091, 0.75, 8), barkMat, 5);
const fireDummy = new THREE.Object3D();
for (let i = 0; i < 13; i++) {
  const a = (i * 2 * Math.PI) / 13;
  fireDummy.position.set(0.54 * sin(a), 0.075, 0.54 * cos(a));
  fireDummy.rotation.set(0.2 * i, a, 0.1 * i);
  fireDummy.updateMatrix();
  fireStones.setMatrixAt(i, fireDummy.matrix);
  if (i < 5) {
    fireDummy.position.set(0, 0.15 + i * 0.042, 0);
    fireDummy.rotation.set(0, i * 2, 1.32, 'YXZ');
    fireDummy.updateMatrix();
    fireLogs.setMatrixAt(i, fireDummy.matrix);
  }
}
const fireLight = new THREE.PointLight(0xff9238, 0, 6);
fireLight.position.y = 0.72;
campfireGroup.add(fireStones, fireLogs, fireLight);

let fireIntensity = 0;
let crackleTimer = 0;
let sipAge = 0;

export function toggleMug() {
  mugState.held = !mugState.held;
  sipAge = 0;
  if (mugState.held) playSfx('sip');
}

export function updateCampfireAndMug(dt, lit, distToFire, isPlaying) {
  const t = atmosphere.t;
  mugGroup.visible = mugState.held && isPlaying;
  if (mugGroup.visible) {
    sipAge += dt;
    const raise = Math.max(0, sin(Math.min(Math.PI, sipAge * 1.46))) ** 2;
    mugGroup.position.set(0.235 - raise * 0.176, -0.206 + 0.004 * sin(t) + raise * 0.133, -0.43 + raise * 0.205);
    mugGroup.rotation.x = raise * 0.31;
    for (let i = 0; i < mugSteam.length; i++) {
      const p = (t * 0.59 + i * 0.2) % 1;
      const sp = mugSteam[i];
      sp.position.set(0.013 * sin(t * 3 + i), 0.07 + p * 0.17, 0);
      sp.scale.setScalar(0.066 * sin(Math.PI * p));
    }
  }

  fireIntensity += (Number(lit) - fireIntensity) * Math.min(1, dt * 4);
  fireLight.intensity = fireIntensity * (6 + 0.72 * sin(t * 19) + 0.46 * sin(t * 27));
  flameMesh.visible = fireIntensity > 0.03;
  if (flameMesh.visible) {
    for (let i = 0; i < 9; i++) {
      const a = 2.399 * i;
      const pulse = 0.5 + 0.26 * sin(t * 12 + i * 4) + 0.21 * cos(t * 17 + i);
      fireDummy.position.set(sin(a) * 0.143, 0.31 + pulse * 0.186, cos(a) * 0.135);
      fireDummy.rotation.set(0.17 * sin(a + t * 5), a, -0.24 * atmosphere.windX + 0.13 * sin(i + t * 8));
      fireDummy.scale.set(0.77, pulse * 1.39, 0.77).multiplyScalar(fireIntensity);
      fireDummy.updateMatrix();
      flameMesh.setMatrixAt(i, fireDummy.matrix);
    }
    flameMesh.instanceMatrix.needsUpdate = true;
  }

  emberMat.opacity = fireIntensity;
  smokeMat.opacity = 0.13 * fireIntensity;
  fireEmbers.forEach((sp, i) => {
    const p = (t * 1.54 + i * 0.17) % 1;
    sp.visible = fireIntensity > 0.01;
    sp.position.set(cos(i * 4) * 0.18 + atmosphere.windX * p * 0.11, 0.24 + p * 0.4, sin(i * 4) * 0.17);
    sp.scale.set(0.29 * (1 - p), 0.62 * (1 - p), 1);
  });
  fireSmoke.forEach((sp, i) => {
    const p = (t * 0.37 + i * 0.25) % 1;
    sp.visible = fireIntensity > 0.01 && atmosphere.q > 0;
    sp.position.set(atmosphere.windX * p * 0.57, 0.58 + p * 1.4, atmosphere.windZ * p * 0.57);
    sp.scale.setScalar(0.74 * sin(Math.PI * p));
  });

  if (lit && distToFire < 8 && (crackleTimer -= dt) < 0) {
    playSfx('fire', 1 - distToFire / 8);
    crackleTimer = 0.11 + Math.random() * 0.44;
  }
}
