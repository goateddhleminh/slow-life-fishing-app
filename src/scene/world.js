import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { clamp } from '../data/fish.js';
import { AtmosphereController } from '../systems/weather.js';
import { IS_COARSE_POINTER } from '../systems/input.js';

const deviceMemory = navigator.deviceMemory;
const hardwareConcurrency = navigator.hardwareConcurrency;
const isLowMem =
  (deviceMemory != null && deviceMemory <= 3) ||
  (hardwareConcurrency > 0 && hardwareConcurrency <= 4);

export const isMobile =
  IS_COARSE_POINTER || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900);
export const defaultQuality = isLowMem ? (isMobile ? 0 : 1) : isMobile ? 1 : 2;
export const isLowSpec = isMobile || isLowMem;

let fpsElapsed = 0;
let fpsFrames = 0;
let canUpgradeQuality = true;

export function resetFpsWindow() {
  fpsElapsed = 0;
  fpsFrames = 0;
}

export function sampleAutoQuality(dtMs, currentQ) {
  if (dtMs <= 0 || dtMs > 450) return currentQ;
  fpsElapsed += dtMs;
  fpsFrames++;
  if (fpsElapsed < 4800) return currentQ;
  const fps = (fpsFrames * 1000) / fpsElapsed;
  resetFpsWindow();
  if (fps < 26 && currentQ > 0) {
    canUpgradeQuality = false;
    return currentQ - 1;
  }
  if (fps > 54 && canUpgradeQuality && currentQ === 1 && !isLowMem) {
    canUpgradeQuality = false;
    return 2;
  }
  return currentQ;
}

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(62, 1, 0.045, 480);
export const renderer = new THREE.WebGLRenderer({
  antialias: !isLowSpec,
  powerPreference: 'high-performance'
});
document.body.prepend(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

export const fog = new THREE.FogExp2(0xffe6c9, 0.013);
scene.fog = fog;

export const sunLight = new THREE.DirectionalLight();
export const hemiLight = new THREE.HemisphereLight();
sunLight.castShadow = true;
Object.assign(sunLight.shadow.camera, {
  left: -30,
  right: 30,
  top: 30,
  bottom: -30,
  near: 1,
  far: 170
});
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.bias = -0.00025;
sunLight.shadow.normalBias = 0.034;
sunLight.target.position.set(0, 0, 17);
scene.add(sunLight, sunLight.target, hemiLight, camera);

export let assetsLoaded = false;
THREE.DefaultLoadingManager.onLoad = () => {
  assetsLoaded = true;
};
export function clearAssetsLoadedFlag() {
  assetsLoaded = false;
}

export function assetUrl(name) {
  return window.lakeAssets?.[name] ?? './' + name;
}

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

export function loadTexture(name, isSrgb = true) {
  const cached = textureCache.get(name);
  if (cached) return cached;
  const tex = textureLoader.load(assetUrl(name), (loaded) => {
    if (!isLowSpec) return;
    const img = loaded.image;
    if (Math.max(img.width, img.height) <= 768) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.width / 2;
    canvas.height = img.height / 2;
    const c2d = canvas.getContext('2d');
    if (c2d) {
      c2d.drawImage(img, 0, 0, canvas.width, canvas.height);
      loaded.image = canvas;
      loaded.needsUpdate = true;
    }
  });
  textureCache.set(name, tex);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isLowSpec ? 2 : 4;
  return tex;
}

const noiseTex = loadTexture('noise.png', false);
const waterRings = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0));

export const atmosphere = Object.assign(new AtmosphereController(), { q: defaultQuality });

export function addWaterRipple(x, z, strength = 1) {
  const ring = waterRings.pop();
  waterRings.unshift(ring.set(x, z, atmosphere.t, strength));
}

const PALETTE = {
  sunsetSun: new THREE.Color(0xff974d),
  nightSun: new THREE.Color(0x99c4ff),
  sunsetSky: new THREE.Color(0xffdebe),
  overcastSky: new THREE.Color(0xc6dbdb),
  dayFog: new THREE.Color(0xb9dcdd),
  overcastFog: new THREE.Color(0xc2cccd),
  nightFog: new THREE.Color(0x354947),
  sunsetZenith: new THREE.Color(0x315975),
  overcastZenith: new THREE.Color(0x677dca),
  nightZenith: new THREE.Color(0x08142f)
};

export const sharedUniforms = {
  clockT: { value: 0 },
  air: { value: 1 },
  flow: { value: new THREE.Vector2() },
  drift: { value: new THREE.Vector2() },
  lightness: { value: 1 },
  overcast: { value: 0 },
  rain: { value: 0 },
  grain: { value: noiseTex },
  solar: { value: new THREE.Vector3() },
  horizon: { value: fog.color },
  zenith: { value: new THREE.Color() },
  shine: { value: new THREE.Color() },
  rings: { value: waterRings },
  density: { value: 0.01 }
};

const SHADER_HEADER = `
uniform float clockT,air,lightness,overcast,rain,density;
uniform vec3 solar,horizon,zenith,shine;
uniform vec2 flow,drift;
uniform sampler2D grain;
varying vec3 wp;
float noiseAt(vec2 p){return texture2D(grain,(p+.5)/512.).r;}
`;

const SHADER_FOOTER = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const skyMesh = new THREE.Mesh(
  new THREE.SphereGeometry(340, 48, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: sharedUniforms,
    vertexShader:
      'varying vec3 wp;void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      SHADER_HEADER +
      `
void main(){
 vec3 d=normalize(wp); float h=max(0.,d.y);
 float s=length(solar-d);
 vec3 col=mix(horizon,zenith,1.-exp(-h*3.9));
 vec2 p=d.xz/(h+.065)*vec2(2.,4.)-drift*.021;
 float f=0.,a=.55;
 for(int i=0;i<CLOUD_LAYERS;i++){f+=a*noiseAt(p);p=mat2(1.7,1.18,-1.18,1.7)*p;a*=.52;}
 float cloud=smoothstep(.57-overcast*.38,.84-overcast*.29,f)*smoothstep(.025,.17,h);
 col=mix(col,mix(horizon*1.42,zenith*.8,f*.76),cloud*(.67+.28*overcast));
 col+=shine*(.025/(.011+s*s)+.18*exp(-s*6.)+9.*(1.-smoothstep(.020,.022,s)))*(1.-cloud*.8);
 col+=vec3(1.,.48,.17)*exp(-h*14.)*exp(-s*1.6)*smoothstep(.1,.5,lightness)*(1.-overcast)*.42;
 col+=vec3(.9,.97,1.)*smoothstep(.998,1.,texture2D(grain,d.xy*1.6,-6.).b)*(1.-lightness)*(1.-overcast)*smoothstep(.12,.55,h);
 gl_FragColor=vec4(col,1.);
`.trimEnd() +
      SHADER_FOOTER
  })
);
skyMesh.renderOrder = -10;
scene.add(skyMesh);

const waterSegs = isLowSpec ? 84 : 160;
const waterMesh = new Water(new THREE.PlaneGeometry(86, 80, waterSegs, waterSegs), {
  textureWidth: 1024,
  textureHeight: 768
});
waterMesh.rotation.x = -Math.PI / 2;
scene.add(waterMesh);

const waterMat = waterMesh.material;
Object.assign(waterMat.uniforms, sharedUniforms);
waterMat.lights = false;
waterMat.vertexShader =
  SHADER_HEADER +
  `
 uniform mat4 textureMatrix;
 varying vec4 mirrorUv;
 void main(){
 wp=(modelMatrix*vec4(position,1.)).xyz;
 wp.y+=  .016*air*(sin(wp.z*2.+wp.x+clockT*1.7-dot(drift,vec2(1.,2.)))+.46*cos(wp.x*3.7+wp.z-clockT*2.));
 mirrorUv=textureMatrix*vec4(wp,1.);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`;

waterMat.fragmentShader =
  SHADER_HEADER +
  `
uniform sampler2D mirrorSampler;
uniform vec4 rings[6];
varying vec4 mirrorUv;
vec2 slope(vec2 p){return texture2D(grain,p/512.).rg-.5;}
void main(){
 vec3 viewDir=cameraPosition-wp;float dist=length(viewDir);viewDir/=dist;
 float t=clockT;
 vec2 p=wp.xz;
 vec2 n=slope(p*vec2(1.4,3.2)+-drift*.92)*.056+slope(p*vec2(5.,11.)-drift*1.26)*.045;
 #ifndef LIGHT_WATER
 n+=slope(p*vec2(17.,27.)+t*2.)*.029;
 #endif
 n*=air;
 n+=vec2(sin(p.x*8.+p.y*5.+t*2.),cos(p.y*7.-t*1.8+p.x))*min(.012,.006*air);

 float foam=0.;
 for(int i=0;i<RING_COUNT;i++){
 if(clockT-rings[i].z>2.45)continue;
 vec2 delta=p-rings[i].xy;
 float l=length(delta),age=clockT-rings[i].z;
 float w=l-age*1.14;
 float amp=max(0.,1.-age*.41)*exp(-abs(w)*6.)*rings[i].w;
 n+=delta/(l+.001)*sin(w*38.)*amp*.31; foam+=amp*.22;
 }
 if(rain>.01){
 vec2 uv=p*1.6;
 float seed=noiseAt(floor(uv));float phase=fract(clockT*1.7+seed);
 vec2 off=fract(uv)-.38-.24*texture2D(grain,(floor(uv)+.5)/512.).xy;
 float r=length(off)-phase*.48;float a=exp(-abs(r)*38.)*(1.-phase)*sqrt(rain)*step(seed,.22+.78*rain);
 n+=off*a*.86;foam+=a*.24;
 }
 vec3 norm=normalize(vec3(n.x,1.,n.y));
 float fres=.17+.81*pow(1.-clamp(dot(norm,viewDir),0.,1.),3.);
 vec2 uv=mirrorUv.xy/mirrorUv.w+n*vec2(.23,.85)*min(1.,7./dist+.36);
 vec3 refl=texture2D(mirrorSampler,clamp(uv,.002,.998)).rgb;
 float a=atan(p.x,p.y+.0001);
 float bank=length(p*vec2(.81,1.))-26.-(.98*sin(a*7.)+1.43*sin(a*5.+.5)+.55*sin(17.*a)+.22*cos(31.*a))*clamp(abs(a)*2.1-.65,0.,1.);
 float depth=1.-smoothstep(-9.,-.12,bank);
 vec3 base=mix(vec3(.132,.21,.138),vec3(.008,.055,.074),depth);
 #ifndef LIGHT_WATER
 if(bank > -4. && dist < 27.){
   vec2 bed=p+n*.37;
   vec2 cell=bed*vec2(4.,6.);
   float seed=noiseAt(floor(cell));
   vec2 xy=fract(cell)-.5;
   float rock=1.-smoothstep(.21,.24,length(xy)*(.58+seed));
   vec3 sand=mix(vec3(.17,.13,.068),vec3(.32,.31,.213),rock*(.68+xy.y));
   float reed=1.-smoothstep(.012,.055,abs(fract(bed.x*2.+sin(bed.y*4.)*.19)-.5));
   sand=mix(sand,vec3(.037,.135,.049),reed*smoothstep(.5,.65,noiseAt(bed*.35)));
   base=mix(base,sand,smoothstep(-4.,-.1,bank)*.76);
 }
 #endif
 base*=.12+lightness*.78;
 vec3 col=mix(base,refl*.9,fres*(.72+.28*depth));
 vec3 halfV=normalize(solar+viewDir);
 float spec=max(dot(halfV,norm),0.);
 #ifdef LIGHT_WATER
 col+=shine*(pow(spec,820.)*1.6)*smoothstep(.0,.15,solar.y);
 #else
 col+=shine*(pow(spec,430.)*.72+pow(spec,3500.)*4.)*smoothstep(.0,.15,solar.y);
 #endif
 col+=foam*(lightness+.13);
 col=mix(col,horizon,1.-exp(-pow(dist*density*.66,2.)));
 gl_FragColor=vec4(col,1.);
` +
  SHADER_FOOTER;

const baseWaterRender = waterMesh.onBeforeRender;
let mirrorFrameCount = 0;
let shadowTimer = 0;
waterMesh.onBeforeRender = function (...args) {
  const cadence = (isMobile ? [4, 3, 2] : [3, 2, 1])[atmosphere.q];
  if (mirrorFrameCount++ % cadence === 0) baseWaterRender.apply(waterMesh, args);
};

export function applyWindSway(material, strength) {
  material.customProgramCacheKey = () => String(strength);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);
    shader.vertexShader =
      `uniform float clockT,air;uniform vec2 flow;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 vec3 transformed=position;
 vec2 root=instanceMatrix[3].xz;
 vec2 sway=instanceMatrix[0].xz;
 transformed.x+=${strength.toFixed(4)}*uv.y*uv.y*(.24*air+.87*dot(flow,normalize(sway)))*(sin(clockT*1.4+root.x*.37+root.y*.65)+.3*sin(clockT*3.+root.y));`
      );
  };
}

let appliedQuality = -1;
function applyQualityPreset(q) {
  if (appliedQuality === q) return;
  appliedQuality = q;
  const lightWater = q === 0 || (isMobile && q === 1);
  skyMesh.material.defines = { CLOUD_LAYERS: lightWater ? 4 : 6 };
  skyMesh.material.needsUpdate = true;
  waterMat.defines = {
    RING_COUNT: lightWater ? 3 : 6,
    ...(lightWater ? { LIGHT_WATER: 1 } : {})
  };
  waterMat.needsUpdate = true;
  const rtWidth = (isMobile ? [256, 448, 704] : [448, 768, 1024])[q];
  waterMat.uniforms.mirrorSampler.value.renderTarget?.setSize(rtWidth, rtWidth * 0.75);
  mirrorFrameCount = 0;
  const shadowSize = (isMobile ? [0, 768, 1024] : [0, 1024, 2048])[q];
  sunLight.castShadow = shadowSize > 0;
  if (sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }
  sunLight.shadow.mapSize.set(shadowSize || 512, shadowSize || 512);
  renderer.shadowMap.needsUpdate = true;
}

export function resizeScene() {
  applyQualityPreset(atmosphere.q);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const maxDpr = (isMobile ? [0.9, 1.25, 1.65] : [0.67, 1, 1.5])[atmosphere.q];
  const pixelBudget = (isMobile ? [38e4, 77e4, 135e4] : [85e4, 185e4, 33e5])[atmosphere.q];
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr, Math.sqrt(pixelBudget / (innerWidth * innerHeight))));
  renderer.setSize(innerWidth, innerHeight);
}
window.addEventListener('resize', resizeScene);
resizeScene();

const dustPositions = new Float32Array(3 * 550);
const rainPositions = new Float32Array(6 * 1200);
for (let i = 0; i < dustPositions.length; i += 3) {
  dustPositions.set([Math.random() * 55 - 23, Math.random() * 6, Math.random() * 38 - 3], i);
}

function makePosGeo(arr) {
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(arr, 3));
}

const dustPoints = new THREE.Points(
  makePosGeo(dustPositions),
  new THREE.PointsMaterial({
    size: 0.026,
    color: 0xffe496,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
const rainLines = new THREE.LineSegments(
  makePosGeo(rainPositions),
  new THREE.LineBasicMaterial({
    color: 0xdaeeff,
    transparent: true,
    depthWrite: false
  })
);
rainLines.frustumCulled = false;
scene.add(dustPoints, rainLines);

const birdPositions = new Float32Array(180);
const birdMesh = new THREE.Mesh(
  makePosGeo(birdPositions),
  new THREE.MeshBasicMaterial({ color: 0x202c38, side: THREE.DoubleSide })
);
birdMesh.frustumCulled = false;
scene.add(birdMesh);

function updateBirds(t) {
  birdMesh.visible = atmosphere.light > 0.24 && atmosphere.rain < 0.62;
  if (!birdMesh.visible) return;
  const base = t * 0.044 + 1.01;
  for (let i = 0; i < 5; i++) {
    const a = base - i * 0.041;
    const x = Math.sin(a) * 29;
    const z = 2 - Math.cos(a) * 21;
    const y = 11.8 + Math.sin(i * 7.7) * 0.88 + Math.sin(a * 3) * 0.63;
    const flap = 0.17 * Math.sin(t * 5.6 + i) * Math.max(0.1, Math.cos(t * 0.81 + i));
    for (let side = 0; side < 2; side++) {
      const sign = side * 2 - 1;
      const mid = 0.32 * sign;
      const tip = 0.69 * sign;
      birdPositions.set(
        [
          x + 0.12, y, z,
          x + mid, y + 0.114 + flap * 0.43, z + 0.1,
          x - 0.09, y, z - 0.12,
          x + mid, y + 0.114 + flap * 0.43, z + 0.1,
          x + tip, y + flap, z + 0.13,
          x - 0.09, y, z - 0.12
        ],
        i * 36 + side * 18
      );
    }
  }
  birdMesh.geometry.attributes.position.needsUpdate = true;
}

const tempSunDir = new THREE.Vector3();
const rainSeeds = Array.from({ length: 3600 }, () => Math.random());

export function updateAtmosphereScene(dt, advanceCreative, indoors) {
  const w = atmosphere;
  w.tick(dt, advanceCreative);
  shadowTimer -= dt;
  if (shadowTimer <= 0) {
    renderer.shadowMap.needsUpdate = true;
    shadowTimer = w.transitioning ? (isMobile ? 0.12 : 0.06) : isMobile ? 0.36 : 0.22;
  }

  const cloud = w.cloud;
  const sunAngle = ((w.solar - 6) * Math.PI) / 12;
  const sinSun = Math.sin(sunAngle);
  const lightness = (w.light = clamp((sinSun + 0.16) * 2.25));
  const warmGlow = clamp((0.56 - sinSun) * 2.5) * (1 - cloud);

  const dir = tempSunDir.set(-0.93 * Math.cos(sunAngle), sinSun, -0.62).normalize();
  if (sinSun < 0) dir.y = Math.abs(dir.y);
  if (w.mode !== 'creative') {
    const latRad = (w.service.place.lat * Math.PI) / 180;
    const decl = 0.409 * Math.sin(((w.clock.dayOfYear - 81) * Math.PI * 2) / 365);
    const elevScale = Math.max(0.08, Math.cos(latRad - decl));
    dir.set(-Math.cos(sunAngle), Math.abs(sinSun) * elevScale, Math.sin(latRad - decl) * sinSun - 0.18).normalize();
  }

  const uSolar = sharedUniforms.solar.value;
  if (uSolar.lengthSq()) uSolar.lerp(dir, 1 - Math.exp(-dt * 4)).normalize();
  else uSolar.copy(dir);

  sunLight.position.copy(uSolar).multiplyScalar(78).add(sunLight.target.position);
  sunLight.intensity = (0.08 + lightness * 2.55 * (0.92 + 0.08 * w.daylight)) * (1 - cloud * 0.92);
  sunLight.color.set(0xfff2d8).lerp(PALETTE.sunsetSun, warmGlow).lerp(PALETTE.nightSun, 1 - lightness);

  hemiLight.color.set(0xfff2db).lerp(PALETTE.sunsetSky, warmGlow).lerp(PALETTE.overcastSky, cloud);
  hemiLight.groundColor.set(0x89957c);
  hemiLight.intensity = 0.32 + lightness * 1.31;

  fog.color
    .set(0xffcf8f)
    .lerp(PALETTE.dayFog, 1 - warmGlow)
    .lerp(PALETTE.overcastFog, cloud)
    .multiplyScalar(1.27)
    .lerp(PALETTE.nightFog, 1 - lightness);
  fog.density = 0.011 + w.humidity * 0.006 + w.fog * 0.038 + w.rain * 0.014 + 0.003 * (1 - lightness);

  sharedUniforms.zenith.value
    .set(0x478a9a)
    .lerp(PALETTE.sunsetZenith, warmGlow)
    .lerp(PALETTE.overcastZenith, cloud)
    .lerp(PALETTE.nightZenith, 1 - lightness);
  sharedUniforms.shine.value.copy(sunLight.color).multiplyScalar((0.14 + lightness * 1.36) * (1 - cloud));
  sharedUniforms.density.value = fog.density;
  sharedUniforms.clockT.value = w.t;
  sharedUniforms.rain.value = w.rain;
  sharedUniforms.air.value = w.wind + 0.26 * w.rain;
  sharedUniforms.flow.value.set(w.windX, w.windZ);
  sharedUniforms.drift.value.addScaledVector(sharedUniforms.flow.value, dt);
  sharedUniforms.lightness.value = lightness;
  sharedUniforms.overcast.value = cloud;

  skyMesh.position.copy(camera.position);
  updateBirds(w.t);

  dustPoints.position.set(Math.sin(w.t * 0.21) * 1.4, 0.5 * Math.cos(w.t * 0.48), Math.cos(w.t * 0.15));
  dustPoints.material.opacity = (1 - cloud) * 0.84;

  const densityScale = (isMobile ? [0.22, 0.42, 0.67] : [0.45, 0.72, 1])[w.q];
  const rainCount = Math.floor(1200 * densityScale * (0.19 + 0.81 * w.rain));
  dustPoints.geometry.setDrawRange(0, Math.floor(550 * densityScale));
  rainLines.geometry.setDrawRange(0, rainCount * 2);
  rainLines.visible = w.rain > 0.015 && !indoors;
  if (rainLines.visible) {
    rainLines.material.opacity = w.rain * 0.34;
    rainLines.position.copy(camera.position);
    for (let i = 0; i < rainCount; i++) {
      const rx = rainSeeds[i * 3] * 26 - 13;
      const rz = rainSeeds[i * 3 + 1] * 26 - 13;
      const fall = (rainSeeds[i * 3 + 2] * 14 + w.t * 11) % 14;
      rainPositions.set(
        [
          rx + fall * w.windX * 0.16,
          10 - fall,
          rz + fall * w.windZ * 0.16,
          rx + (fall + 0.36) * w.windX * 0.16,
          9.64 - fall,
          rz + (fall + 0.36) * w.windZ * 0.16
        ],
        i * 6
      );
    }
    rainLines.geometry.attributes.position.needsUpdate = true;
  }
}
