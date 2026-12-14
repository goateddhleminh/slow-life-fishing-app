import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, SPECIES_BY_ID } from '../data/fish.js';
import { FishingController } from '../systems/fishing.js';
import {
  addWaterRipple,
  atmosphere,
  camera,
  isMobile,
  loadTexture,
  scene
} from './world.js';
import { isWaterCastable, lakeSDF, makeStandardMat, onCabinFootprint, woodMat } from './environment.js';

const PI = Math.PI;
export const fishing = new FishingController();

const rodGroup = new THREE.Group();
const bobberGroup = new THREE.Group();
camera.add(rodGroup);
scene.add(bobberGroup);

const gunmetalMat = makeStandardMat(0x343433, { metalness: 0.56 });
const goldMat = makeStandardMat(0xda9451, { metalness: 0.38 });
const ivoryMat = makeStandardMat(0xfff4cf);
const bobberRedMat = makeStandardMat(0xff4c19, { emissive: 0xdd2200 });
const sleeveMat = makeStandardMat(0x344f41);
const skinMat = makeStandardMat(0x594330, {
  roughness: 0.9,
  bumpMap: loadTexture('noise.png', false),
  bumpScale: 0.0025
});
const nailMat = makeStandardMat(0xbe957b);
const corkMat = woodMat.clone();
corkMat.color.multiplyScalar(1.6);

function addPart(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addEllipsoid(parent, mat, x, y, z, sx, sy, sz) {
  const m = addPart(parent, new THREE.SphereGeometry(1, 24, 16), mat, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

function addHandleCyl(z, radius, len, mat) {
  const m = addPart(rodGroup, new THREE.CylinderGeometry(radius, radius, len, 24), mat, 0, 0, z);
  m.rotation.x = PI / 2;
  return m;
}

// Cork grip, rings, hand & sleeve
addHandleCyl(0, 0.023, 0.53, corkMat);
for (const z of [-0.23, -0.216, -0.1, 0.085, 0.12, 0.125, 0.189, 0.238]) {
  addHandleCyl(z, 0.024, 0.007, goldMat);
}
addHandleCyl(0.28, 0.025, 0.08, gunmetalMat);
addEllipsoid(rodGroup, skinMat, 0.036, -0.011, 0.013, 0.05, 0.055, 0.087);
for (let i = 0; i < 4; i++) {
  const f1 = addEllipsoid(rodGroup, skinMat, -0.014, -0.016, 0.049 - i * 0.03, 0.041, 0.025, 0.0175);
  f1.rotation.y = 0.11;
  f1.rotation.z = 0.62;
  addEllipsoid(rodGroup, skinMat, -0.028, 0.004, 0.049 - i * 0.03, 0.017, 0.023, 0.016).rotation.z = -0.21;
}
addEllipsoid(rodGroup, skinMat, 0.023, 0.027, -0.006, 0.028, 0.021, 0.064).rotation.y = 0.31;
addEllipsoid(rodGroup, skinMat, 0.001, 0.033, -0.046, 0.024, 0.019, 0.04).rotation.y = 0.61;
for (let i = 0; i < 9; i++) {
  addEllipsoid(rodGroup, nailMat, 0.014 + i * 0.003, 0.046, -0.025 + i * 0.006, 0.0009, 0.0009, 0.0022).rotation.y = 0.42;
}
addEllipsoid(rodGroup, skinMat, 0.065, -0.044, 0.092, 0.047, 0.053, 0.113).rotation.y = 0.44;

const sleeve = addHandleCyl(0.225, 0.072, 0.27, sleeveMat);
sleeve.position.set(0.143, -0.088, 0.218);
sleeve.rotation.set(1.92, 0.52, 0, 'YXZ');
for (let i = 0; i < 5; i++) {
  const cuff = addHandleCyl(0.128, 0.064, 0.009, i === 1 ? goldMat : sleeveMat);
  cuff.position.set(0.089 + i * 0.004, -0.056 - i * 0.002, 0.13 + i * 0.007);
  cuff.rotation.copy(sleeve.rotation);
}

// Spinning reel
addPart(rodGroup, new THREE.CylinderGeometry(0.012, 0.012, 0.09), gunmetalMat, 0, -0.051, -0.132);
const reelSpool = new THREE.Group();
rodGroup.add(reelSpool);
reelSpool.position.set(0, -0.101, -0.132);
for (let i = -2; i <= 2; i++) {
  const r = Math.abs(i) === 2 ? 0.058 : 0.049;
  addPart(reelSpool, new THREE.CylinderGeometry(r, r, 0.014, 32), i === 0 ? goldMat : gunmetalMat, i * 0.014).rotation.z = PI / 2;
}
addPart(reelSpool, new THREE.TorusGeometry(0.047, 0.004, 8, 32), goldMat, -0.036).rotation.y = PI / 2;
addPart(reelSpool, new THREE.BoxGeometry(0.012, 0.085, 0.012), goldMat, -0.045);
addPart(reelSpool, new THREE.CylinderGeometry(0.01, 0.01, 0.046), corkMat, -0.07, 0.038).rotation.z = PI / 2;

function mergeGroupMeshes(group) {
  const byMat = new Map();
  for (const child of [...group.children]) {
    if (child instanceof THREE.Mesh) {
      child.updateMatrix();
      if (!byMat.has(child.material)) byMat.set(child.material, []);
      byMat.get(child.material).push(child.geometry.applyMatrix4(child.matrix));
      group.remove(child);
    }
  }
  for (const [mat, geos] of byMat) {
    group.add(new THREE.Mesh(mergeGeometries(geos), mat));
  }
}

for (let i = 0; i < 10; i++) {
  const a = (i * PI) / 5;
  addEllipsoid(reelSpool, gunmetalMat, -0.039, 0.035 * Math.sin(a), 0.035 * Math.cos(a), 0.003, 0.006, 0.006);
}
for (let i = 0; i < 8; i++) {
  addPart(reelSpool, new THREE.TorusGeometry(0.05, 0.0015, 5, 28), ivoryMat, -0.017 + i * 0.005).rotation.y = PI / 2;
}

const rodBlankMat = makeStandardMat(0x253217, {
  roughness: 0.32,
  metalness: 0.38,
  bumpMap: loadTexture('noise.png', false),
  bumpScale: 0.0007
});

mergeGroupMeshes(rodGroup);
mergeGroupMeshes(reelSpool);

// 20 flexible blank segments + eyelets + tip node
const rodSegments = Array.from({ length: 20 }, (_, i) => {
  const rad = 0.014 - i * 0.00054;
  const seg = addPart(rodGroup, new THREE.CylinderGeometry(rad - 0.00054, rad, 0.104, 12), i % 6 === 0 ? goldMat : rodBlankMat);
  const ring = i % 4 === 3 ? addPart(rodGroup, new THREE.TorusGeometry(rad * 0.95, 0.0022, 6, 16), goldMat) : null;
  return { rod: seg, ring };
});
const rodTip = new THREE.Object3D();
rodGroup.add(rodTip);

// Bobber
addEllipsoid(bobberGroup, ivoryMat, 0, 0, 0, 0.068, 0.09, 0.068);
addEllipsoid(bobberGroup, bobberRedMat, 0, 0.063, 0, 0.065, 0.065, 0.065);
addPart(bobberGroup, new THREE.CylinderGeometry(0.014, 0.016, 0.22), bobberRedMat, 0, 0.174);
addPart(bobberGroup, new THREE.CylinderGeometry(0.017, 0.017, 0.056), ivoryMat, 0, 0.19);
addPart(bobberGroup, new THREE.CylinderGeometry(0.07, 0.07, 0.026), gunmetalMat, 0, 0.034);

// Fishing line
const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(93), 3));
const lineMesh = new THREE.Line(
  lineGeo,
  new THREE.LineBasicMaterial({ color: 0xfff4d7, transparent: true, opacity: 0.72 })
);
lineMesh.frustumCulled = false;
scene.add(lineMesh);

// Aim reticle ring on water
const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.33, 0.39, 48),
  new THREE.MeshBasicMaterial({ color: 0xfff6db, side: THREE.DoubleSide, transparent: true, opacity: 0.89 })
);
aimRing.rotation.x = -PI / 2;
scene.add(aimRing);

const castOrigin = new THREE.Vector3();
const castTarget = new THREE.Vector3();
const castStartTip = new THREE.Vector3();
const castDir = new THREE.Vector3();
const bobberPos = bobberGroup.position;
const tipWorldPos = new THREE.Vector3();

export function validateCastTarget() {
  const yaw = camera.rotation.y;
  aimRing.position.set(camera.position.x - Math.sin(yaw) * fishing.aim, 0.062, camera.position.z - Math.cos(yaw) * fishing.aim);
  const { x, z } = aimRing.position;
  let valid = isWaterCastable(x, z) && camera.rotation.x < 0.34 && camera.rotation.x > -1.25;
  for (let d = 1; d < fishing.aim && valid; d += 0.7) {
    const px = camera.position.x - Math.sin(yaw) * d;
    const pz = camera.position.z - Math.cos(yaw) * d;
    if (onCabinFootprint(px, pz) || lakeSDF(px, pz) > 2.45) valid = false;
  }
  aimRing.material.color.set(valid ? 0xffefba : 0xfd6443);
  return valid;
}

export function beginCast() {
  castOrigin.copy(camera.position);
  castOrigin.y = 0;
  castTarget.copy(aimRing.position);
  castTarget.y = 0;
  castDir.subVectors(castTarget, castOrigin).normalize();
  rodTip.getWorldPosition(castStartTip);
}

export function beginRetrieve() {
  castStartTip.copy(bobberPos);
}

export function getCastDepth() {
  return clamp(1 - Math.hypot(castTarget.x / 32, castTarget.z / 26));
}

// Splash droplets
const splashMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 4), ivoryMat, 58);
splashMesh.frustumCulled = false;
splashMesh.count = 0;
scene.add(splashMesh);

const splashDummy = new THREE.Object3D();
splashDummy.scale.set(0.014, 0.03, 0.014);
const splashDrops = Array.from({ length: 58 }, () => ({
  pos: new THREE.Vector3(),
  v: new THREE.Vector3(),
  age: 5
}));

export function spawnSplash(scale = 1) {
  const center = fishing.phase === 'wait' ? castTarget : bobberPos;
  addWaterRipple(center.x, center.z, scale);
  const maxDrops = (isMobile ? [12, 22, 34] : [22, 36, 58])[atmosphere.q];
  splashDrops.forEach((drop, idx) => {
    if (idx >= maxDrops) {
      drop.age = 5;
      return;
    }
    const a = idx * 2.4;
    const spd = Math.random() * 1.6 + 0.33;
    drop.pos.copy(center);
    drop.pos.y = 0.048;
    drop.v.set(spd * Math.cos(a), 1 + Math.random() * 2.6, spd * Math.sin(a)).multiplyScalar(scale);
    drop.age = 0;
  });
}

// Procedural 3D leaping fish
const fishGroup = new THREE.Group();
const fishBodyMat = makeStandardMat(0x8b95af, { roughness: 0.29, metalness: 0.28 });
const fishFinMat = makeStandardMat(0x715439);
scene.add(fishGroup);

const fishBody = addEllipsoid(fishGroup, fishBodyMat, 0, 0, 0, 0.1, 0.15, 0.416);
const fishHead = addEllipsoid(fishGroup, fishBodyMat, 0, 0, -0.28, 0.084, 0.09, 0.128);
const fishTail = new THREE.Group();
const catfishBarbels = new THREE.Group();
const sturgeonScutes = new THREE.Group();
fishTail.position.z = 0.26;
fishGroup.add(fishTail, catfishBarbels, sturgeonScutes);

addEllipsoid(fishTail, fishBodyMat, 0, 0, 0.04, 0.052, 0.065, 0.14);
const dorsalFin = addEllipsoid(fishGroup, fishFinMat, 0, 0.14, 0.07, 0.015, 0.056, 0.13);
const scuteMat = makeStandardMat(0xece0ae, { metalness: 0.3 });

for (const side of [-1, 1]) {
  addEllipsoid(fishTail, fishFinMat, 0, side * 0.058, 0.17, 0.018, 0.06, 0.14).rotation.x = -side * 0.6;
  addEllipsoid(fishGroup, gunmetalMat, side * 0.072, 0.032, -0.307, 0.016, 0.016, 0.016);
  addEllipsoid(fishGroup, fishFinMat, side * 0.09, -0.046, -0.12, 0.028, 0.024, 0.105).rotation.y = side * 0.48;
  for (let b = 0; b < 2; b++) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.042, 0, -0.38),
      new THREE.Vector3(side * 0.18, -0.09 + b * 0.16, -0.51),
      new THREE.Vector3(side * 0.22, -0.14 + b * 0.14, -0.19)
    );
    addPart(catfishBarbels, new THREE.TubeGeometry(curve, 9, 0.005, 4, false), gunmetalMat);
  }
  for (let s = 0; s < 10; s++) {
    addPart(sturgeonScutes, new THREE.OctahedronGeometry(0.019), scuteMat, side * 0.054, 0.06 - 0.001 * s, -0.19 + s * 0.049);
  }
}
mergeGroupMeshes(sturgeonScutes);
mergeGroupMeshes(catfishBarbels);

const FISH_PROFILES = {
  carp: [0.1, 0.163, 0.12],
  perch: [0.082, 0.19, 0.22],
  catfish: [0.12, 0.093, 0.077],
  snakehead: [0.084, 0.082, 0.24],
  trout: [0.087, 0.114, 0.113],
  sturgeon: [0.075, 0.09, 0.083]
};
let activeFishModelId;

function applyFishAppearance(speciesId) {
  if (speciesId === activeFishModelId) return;
  activeFishModelId = speciesId;
  const { modelProfile: prof, color } = SPECIES_BY_ID[speciesId];
  const [sx, sy, dorsalZ] = FISH_PROFILES[prof];
  fishBody.scale.set(sx, sy, 0.41);
  fishHead.scale.set(prof === 'catfish' ? 0.13 : 0.085, prof === 'catfish' ? 0.06 : sy * 0.65, prof === 'sturgeon' ? 0.211 : 0.143);
  dorsalFin.scale.z = dorsalZ;
  dorsalFin.position.set(0, sy * 0.93, prof === 'sturgeon' ? 0.21 : 0.04);
  catfishBarbels.visible = prof === 'catfish';
  sturgeonScutes.visible = prof === 'sturgeon';
  fishBodyMat.color.set(color);
  fishFinMat.color.set(color).multiplyScalar(0.52);
}

let leapTimer = 1;
let leapDir = 1;
let bendAmount = 0;
let lastRippleTime = -2;

export function updateFishingRig(dt, active, showRod, walkBob) {
  const f = fishing;
  const phase = f.phase;
  const t = atmosphere.t;

  rodGroup.visible = showRod && active;
  aimRing.visible = active && phase === 'charge';
  lineMesh.visible = bobberGroup.visible =
    active && ['fly', 'wait', 'bite', 'fight', 'retrieve'].includes(phase);

  const castSwing =
    phase === 'charge'
      ? f.power
      : phase === 'fly'
        ? Math.max(-0.2, 1 - f.age * 7) * clamp(1 - f.age)
        : phase === 'wait'
          ? f.shakeKick * 0.42
          : 0;
  const tension = phase === 'fight' ? f.tension : 0;
  bendAmount += (tension * 1.06 + Math.max(0, -castSwing) * 2 + f.shakeKick * 0.35 - bendAmount) * clamp(dt * 8);

  rodGroup.position.set(0.255, -0.222 + Math.sin(t * 1.63) * 0.004 + walkBob + f.shakeKick * 0.025, -0.448);
  rodGroup.rotation.set(
    0.096 + castSwing * 0.86 + tension * 0.32 + Math.sin(t * 1.76) * 0.01,
    0.008 + castSwing * 0.18,
    0.11,
    'YXZ'
  );
  if ((phase === 'fight' && f.onTarget) || phase === 'retrieve') {
    reelSpool.rotation.x += dt * 13;
  }

  let cy = 0;
  let cz = -0.26;
  rodSegments.forEach(({ rod, ring }, idx) => {
    const a = -bendAmount * (idx / 20) ** 1.7;
    const dy = Math.sin(a) * 0.1;
    const dz = -Math.cos(a) * 0.1;
    rod.position.set(0, cy + dy * 0.5, cz + dz * 0.5);
    rod.rotation.x = a - PI / 2;
    cy += dy;
    cz += dz;
    if (ring) {
      ring.position.set(0, cy - 0.014, cz);
      ring.rotation.x = a;
    }
  });
  rodTip.position.set(0, cy - 0.014, cz);
  rodTip.getWorldPosition(tipWorldPos);

  if (phase === 'fly') {
    const p = clamp(f.age / f.duration);
    bobberPos.lerpVectors(castStartTip, castTarget, p);
    bobberPos.y += 4 * p * (1 - p) * (1 + f.distance * 0.1);
  } else if (phase === 'retrieve') {
    const p = clamp(f.age / 0.55);
    bobberPos.lerpVectors(castStartTip, tipWorldPos, p);
    bobberPos.y += Math.sin(p * PI);
  } else if (phase === 'wait' || phase === 'bite') {
    bobberPos.copy(castTarget);
    bobberPos.y =
      (0.011 + 0.017 * atmosphere.wind) * Math.sin(t * 3.5) +
      0.016 * atmosphere.rain * Math.sin(t * 9) +
      f.shakeKick * 0.14 +
      (f.nibble ? 0.057 * Math.sin(t * 23) : 0) -
      (phase === 'bite' ? clamp(f.age * 5) * 0.39 : 0);
    bobberPos.x += 0.033 * atmosphere.windX * Math.sin(t * 1.2);
    bobberPos.z += 0.033 * atmosphere.windZ * Math.sin(t * 1.2);
    bobberGroup.rotation.z = f.nibble ? 0.33 * Math.sin(t * 18) : 0.076 * atmosphere.wind * Math.sin(t * 3.4);
    if (t - lastRippleTime > (f.nibble || phase === 'bite' ? 0.34 : 2.1)) {
      addWaterRipple(bobberPos.x, bobberPos.z, 0.31 + 0.13 * atmosphere.wind + 0.09 * atmosphere.rain);
      lastRippleTime = t;
    }
  } else if (phase === 'fight') {
    bobberPos.copy(castOrigin).addScaledVector(castDir, Math.max(1.55, f.remaining));
    bobberPos.x += castDir.z * f.drift;
    bobberPos.z -= castDir.x * f.drift;
    bobberPos.y = Math.sin(t * 16) * 0.087;
    if (t - lastRippleTime > 0.46 && f.surge > 0.062) {
      spawnSplash(0.83 + f.surge);
      lastRippleTime = t;
      if (leapTimer > 0.95 && f.remaining > 2) {
        leapTimer = 0;
        leapDir = Math.sign(f.drift) || 1;
      }
    }
  }

  leapTimer += dt;
  fishGroup.visible = phase === 'fight' && leapTimer < 0.56;
  if (fishGroup.visible) {
    const scale = f.fish.cm / 100;
    applyFishAppearance(f.fish.speciesId);
    fishTail.rotation.y = Math.sin(t * 36) * 0.62;
    fishGroup.scale.setScalar(scale);
    fishGroup.position.copy(bobberPos);
    fishGroup.position.y = 2.7 * leapTimer - 4.91 * leapTimer ** 2 - 0.04;
    fishGroup.rotation.set(
      0.84 - leapTimer * 3.3,
      Math.atan2(castDir.x, castDir.z) + leapDir * 1.05 + 0.24 * Math.sin(t * 24),
      0.42 * Math.sin(t * 17),
      'YXZ'
    );
    if (leapTimer + dt >= 0.56) addWaterRipple(bobberPos.x, bobberPos.z, 1.1);
  }

  const visBoost = atmosphere.fog * 0.34 + atmosphere.rain * 0.22 + (1 - atmosphere.light) * 0.26;
  bobberGroup.scale.setScalar(Math.max(1, bobberPos.distanceTo(camera.position) / 13) * (1 + visBoost));
  bobberRedMat.emissiveIntensity = 0.9 + visBoost * 2;

  if (lineMesh.visible) {
    const pos = lineGeo.attributes.position;
    for (let i = 0; i <= 30; i++) {
      const s = i / 30;
      const sway = s * (1 - s) * (0.23 + 0.06 * Math.sin(t * 2.2)) * (1 - tension * 0.88);
      pos.setXYZ(
        i,
        tipWorldPos.x + (bobberPos.x - tipWorldPos.x) * s + sway * atmosphere.windX,
        tipWorldPos.y + (bobberPos.y - tipWorldPos.y) * s - 4 * s * (1 - s) * (0.27 - tension * 0.25),
        tipWorldPos.z + (bobberPos.z - tipWorldPos.z) * s + sway * atmosphere.windZ
      );
    }
    pos.needsUpdate = true;
  }

  splashMesh.count = 0;
  for (const drop of splashDrops) {
    if (drop.age >= 1) continue;
    drop.age += dt;
    drop.v.y -= 10 * dt;
    drop.pos.addScaledVector(drop.v, dt);
    if (drop.pos.y < 0) {
      drop.age = 2;
      continue;
    }
    splashDummy.position.copy(drop.pos);
    splashDummy.updateMatrix();
    splashMesh.setMatrixAt(splashMesh.count++, splashDummy.matrix);
  }
  if (splashMesh.count) splashMesh.instanceMatrix.needsUpdate = true;
}
