import './styles.css';

import {
  BAITS,
  clamp,
  getLevelProgress,
  keepCatch,
  LINES,
  RARITY_LABELS,
  recordCatch,
  RODS,
  rollFish,
  sanitizeLoadout,
  SIZE_TIERS,
  SPECIES,
  SPECIES_BY_ID
} from './data/fish.js';
import { formatHour } from './systems/weather.js';
import { InputController } from './systems/input.js';
import {
  audioMixer,
  initOrSetVolume,
  playSfx,
  setAudioSuspended,
  updateAmbientAudio
} from './systems/audio.js';
import { createSave, loadPrefs, loadStoredSave } from './systems/save.js';
import {
  assetsLoaded,
  assetUrl,
  atmosphere,
  camera,
  clearAssetsLoadedFlag,
  defaultQuality,
  renderer,
  resetFpsWindow,
  resizeScene,
  sampleAutoQuality,
  scene,
  updateAtmosphereScene
} from './scene/world.js';
import {
  doorOpen,
  groundHeight,
  insideCabin,
  isWalkable,
  lakeSDF,
  lightsOn,
  onBridge,
  onCabinFootprint,
  onDock,
  pathZ,
  toggleDoor,
  toggleLights,
  updateAmbientLife,
  updateEnvironment
} from './scene/environment.js';
import {
  beginCast,
  beginRetrieve,
  fishing,
  getCastDepth,
  spawnSplash,
  updateFishingRig,
  validateCastTarget
} from './scene/fishingRig.js';
import {
  boatState,
  CAMPFIRE_POS,
  dogState,
  isBoatNearDock,
  mugState,
  petDog,
  resetBoat,
  resetDog,
  steerBoat,
  toggleMug,
  updateBoatVisuals,
  updateCampfireAndMug,
  updateDog
} from './scene/companions.js';
import {
  bindTouchPads,
  iconHTML,
  ICONS,
  mountRotateNotice,
  TOUCH_PADS_HTML
} from './ui/icons.js';
import { notebookState, renderNotebook } from './ui/notebook.js';
import {
  bindPhotoZenDrag,
  exportPhotoPostcard,
  renderPhotoZenUI,
  updateCropBox,
  viewPrefs
} from './ui/photoZen.js';

mountRotateNotice();

const uiRoot = document.getElementById('ui');
const canvas = renderer.domElement;

const readLocal = (key) => {
  try {
    return JSON.parse(localStorage.getItem('sl.' + key) || 'null');
  } catch {
    return null;
  }
};
const writeLocal = (key, val) => {
  try {
    localStorage.setItem('sl.' + key, JSON.stringify(val));
  } catch {
    showToast('Không thể lưu trên trình duyệt này');
  }
};

const prefs = loadPrefs(readLocal('prefs'));
for (const ch of ['nature', 'weather', 'interaction']) audioMixer[ch] = prefs[ch];

let zenDriftTime = 0;
let savedFov = 62;
const isPhotoOrZen = () => screen === 'photo' || screen === 'zen';

let storedSave = null;
let storageOk = true;
try {
  storedSave = loadStoredSave(localStorage);
} catch {
  storageOk = false;
  storedSave = createSave(readLocal('save'));
}

let save = createSave();
let pendingSerial = 0;
let catchSummary = null;

let playerX = 0;
let playerZ = 17.95;
let yaw = 0;
let pitch = -0.16;
let stepCycle = 0;
let jumpVel = 0;
let jumpHeight = 0;
let eyeY = 2.5;
let sitting = false;
let walkBob = 0;
let screen = 'title';
let prevScreen = 'title';
let toastText = '';
let toastUntil = 0;
let inSession = false;

const { sin, cos, hypot, PI } = Math;

let updateTouchPads;
const input = new InputController(
  canvas,
  handleAction,
  (dx, dy) => lookBy(dx * prefs.sens, dy * prefs.sens),
  () => {
    if (screen === 'play') updateHUD();
    syncLoop();
  }
);

const isPortraitTouch = () => input.touch && innerHeight > innerWidth;
const resolvedQuality = () => (prefs.quality === 3 ? defaultQuality : prefs.quality);

const currentSkyIcon = () =>
  atmosphere.weather === 2
    ? ICONS.cloudRain
    : atmosphere.weather === 1
      ? ICONS.cloudFog
      : atmosphere.night
        ? ICONS.moon
        : atmosphere.target.cloud > 0.48
          ? ICONS.cloud
          : atmosphere.target.cloud > 0.28
            ? ICONS.cloudSun
            : atmosphere.sunTarget < 7.8
              ? ICONS.sunrise
              : atmosphere.sunTarget > 16
                ? ICONS.sunset
                : ICONS.sun;

const OPEN_METEO_LINK =
  '<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>';

function renderWeatherReading() {
  const cur = atmosphere.target;
  return `<b>${iconHTML(currentSkyIcon())}<time>${atmosphere.time}</time><span>${Math.round(cur.temperature)}°C</span>${iconHTML(ICONS.wind)}${Math.round(cur.windKmh)} km/h</b>
 <div>${atmosphere.label}<i class="${atmosphere.status === 'Live' ? 'live' : ''}"></i>${atmosphere.status} ${atmosphere.updated}</div>`;
}

function renderWeatherDetails() {
  const cur = atmosphere.service.report?.current;
  return `<div class="reading">${renderWeatherReading()}</div>
 <div>${atmosphere.clock.date} · ${iconHTML(ICONS.sunrise)} ${formatHour(atmosphere.rise)} · ${iconHTML(ICONS.sunset)} ${formatHour(atmosphere.set)}</div>
 ${cur ? `<div>Cảm nhận ${Math.round(cur.apparent_temperature)}°C · Độ ẩm ${Math.round(cur.relative_humidity_2m)}%</div>` : ''}`;
}

let settingsEnvTab = false;
let settingsAudioTab = false;

const canFishHere = () =>
  boatState.aboard
    ? !boatState.returning && boatState.speed === 0
    : !mugState.held && (onDock(playerX, playerZ) || (!onBridge(playerX, playerZ) && lakeSDF(playerX, playerZ) < 2.2 && !onCabinFootprint(playerX, playerZ)));

const isPlayerIndoors = () => insideCabin(playerX, playerZ);

function showToast(msg) {
  toastText = msg;
  toastUntil = performance.now() + 3200;
}

function persistSession() {
  if (!inSession) return;
  storedSave = {
    ...save,
    x: boatState.aboard ? 0.63 : sitting ? 0 : playerX,
    z: boatState.aboard ? 17.7 : sitting ? 18.63 : playerZ,
    yaw,
    pitch,
    lights: lightsOn,
    opened: doorOpen
  };
  if (storageOk) writeLocal('save', storedSave);
  else showToast('Bộ nhớ đầy. Không thể lưu an toàn.');
}

const BRAND_CREST_SVG = `<svg class="art" viewBox="0 0 194 74" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
<path d="M3 54h188M25 59h58m11 0h63m-89 5h59m-38 5h14"/>
<path d="m36 54 28-24 9 5 25-27 24 26 10-9 31 29M66 44l9-8 6 1 8-10 6 3 4-15 5 13 4-2 15 15m-4-4-6 6 5-2 6 6 7-10 3 2 1-8 8 13M58 51l7-10 3 2 4-5M80 54l10-9 6 2 7-7 9 9"/><circle cx="123" cy="12" r="6.4" fill="currentColor" stroke="none"/>
${[
  [19, 29],
  [31, 18],
  [43, 32],
  [154, 31],
  [167, 15],
  [178, 34]
]
  .map(([x, y]) => `<path d="M${x} 54V${y}m0 3-5 9 5-3 5 3-5-9m0 6-8 12 8-4 8 4-8-12" transform="translate(0 ${y * 0.32}) scale(1 .68)"/>`)
  .join('')}</svg>`;

const actionBtn = (action, label, icon, cls = '') =>
  `<button data-a="${action}" class="${cls}">${iconHTML(icon)}<span>${label}</span></button>`;
const closeBtn = () => actionBtn('back', 'Đóng', ICONS.x, 'round close');

function renderTitleScreen() {
  return `<div class="shade"></div><section class="brand">${BRAND_CREST_SVG}<h1>Slow <i>Life</i></h1>
 <div class="sub">Lakeside Fishing Retreat · 2.0</div><div class="motto">${
   storedSave
     ? `Cấp ${getLevelProgress(storedSave.xp).level}　·　${storedSave.serial} cá　·　${storedSave.xp} XP`
     : 'Leave the noise behind. Find your own pace.'
 }</div>
 <nav>${
   storedSave
     ? actionBtn('resume', 'Tiếp tục', ICONS.play, 'main') + actionBtn('new', 'Chơi mới', ICONS.rotateCcw)
     : actionBtn('new', 'Chơi mới', ICONS.play, 'main') +
       `<button disabled title="Chưa có chuyến đi nào">${iconHTML(ICONS.rotateCcw)}Tiếp tục</button>`
 }
 ${actionBtn('settings', 'Cài đặt', ICONS.sliders)}${actionBtn('credits', 'Giới thiệu', ICONS.feather)}</nav></section>
 <footer><div>${actionBtn('mute', 'Âm thanh', prefs.volume ? ICONS.volume2 : ICONS.volumeX, 'round')}<div class="soundwave">${[
   6, 10, 17, 9, 13, 21, 8, 14, 7, 4
 ]
   .map((h) => `<b style="height:${h}px"></b>`)
   .join('')}</div></div>
 <div class="location">${iconHTML(ICONS.mapPin)} <span class="site">${atmosphere.label}</span><em></em><span class="sky">${iconHTML(currentSkyIcon())}<time>${atmosphere.time}</time></span></div></footer>`;
}

function renderPanel(title, body, cls = '') {
  return `<section class="panel ${cls}">${closeBtn()}<h2>${title}</h2>${body}</section>`;
}

function renderSettingsPanel() {
  const choicesHtml = (labels, selected, prefix) =>
    '<div class="choices">' +
    labels.map((l, idx) => `<button data-a="${prefix}${idx}" class="${selected === idx ? 'selected' : ''}">${l}</button>`).join('') +
    '</div>';
  const sliderHtml = (label, key, max) =>
    `<label>${label}<input data-key="${key}" type="range" min="${key === 'sens' ? 15 : 0}" max="${max}" value="${Math.round(
      prefs[key] * 100
    )}"><output>${Math.round(prefs[key] * 100)}%</output></label>`;

  const tabsHtml = `<div class="tabs"><button data-a="general" class="${
    settingsEnvTab || settingsAudioTab ? '' : 'selected'
  }">Chung</button><button data-a="environment" class="${
    settingsEnvTab ? 'selected' : ''
  }">Môi trường</button><button data-a="mixer" class="${settingsAudioTab ? 'selected' : ''}">Âm thanh</button></div>`;

  const generalHtml = `<div class="graphics"><h4>Chất lượng đồ họa</h4>${choicesHtml(
    ['Thấp', 'Vừa', 'Cao', 'Tự động'],
    prefs.quality,
    'q'
  )}
 <label class="hud-option">Hiển thị HUD<input type="checkbox" data-key="hud" ${prefs.hud ? 'checked' : ''}></label></div>
 <div class="climate">${sliderHtml('Âm lượng', 'volume', 100)}${sliderHtml(
    input.touch ? 'Độ nhạy vuốt' : 'Độ nhạy chuột',
    'sens',
    200
  )}</div>`;

  const modeLabels = input.touch
    ? ['Đà Lạt', 'Vị trí của tôi', 'Tùy chỉnh']
    : ['Da Lat Reality', 'Local Reality', 'Creative Mode'];
  if (atmosphere.locating) modeLabels[1] = 'Đang định vị…';
  else if (atmosphere.locationMessage) modeLabels[1] = 'Thử lại vị trí';

  const modesHtml = `<div class="modes">${modeLabels
    .map(
      (label, idx) =>
        `<button class="${['dalat', 'local', 'creative'][idx] === atmosphere.mode ? 'selected' : ''}" data-a="mode${idx}" ${
          idx === 1 && atmosphere.locating ? 'disabled' : ''
        }>${iconHTML([ICONS.mapPin, ICONS.home, ICONS.sun][idx])}${label}</button>`
    )
    .join('')}</div>`;

  const creativeHtml = `<div class="creative">${choicesHtml(
    [iconHTML(ICONS.sun) + 'Trong', iconHTML(ICONS.cloudFog) + 'Sương', iconHTML(ICONS.cloudRain) + 'Mưa nhẹ'],
    atmosphere.preset,
    'w'
  )}
 <label>Giờ<input type="range" min="0" max="1439" data-key="hour" value="${Math.floor(
   atmosphere.creativeHour * 60
 )}"><output>${formatHour(atmosphere.creativeHour)}</output></label>
 <label>Gió<input type="range" min="0" max="42" data-key="wind" value="${atmosphere.speed}"><output>${
    atmosphere.speed
  } km/h</output></label></div>`;

  const locStatus = atmosphere.locating
    ? 'Chờ cấp quyền vị trí trên thiết bị…'
    : atmosphere.locationMessage ||
      (atmosphere.mode === 'local'
        ? 'Chỉ dùng vị trí đã làm tròn trong phiên này. Đổi chế độ để dừng.'
        : 'Khi bạn cho phép, game gửi vị trí đã làm tròn tới Open-Meteo và không lưu vị trí.');
  const realityHtml = `<div class="reality"><div class="measurements">${renderWeatherDetails()}</div><p role="status" class="${
    atmosphere.locationMessage ? 'location-error' : ''
  }">${locStatus}</p></div>`;

  const mixerHtml = `<div class="climate">${sliderHtml('Tổng', 'volume', 100)}${sliderHtml('Thiên nhiên', 'nature', 100)}</div><div class="climate">${sliderHtml(
    'Thời tiết',
    'weather',
    100
  )}${sliderHtml('Tương tác', 'interaction', 100)}</div>`;

  const footerNote = settingsAudioTab
    ? 'Âm thanh hồ'
    : settingsEnvTab
      ? 'Dữ liệu từ ' + OPEN_METEO_LINK
      : prefs.quality === 3
        ? 'Tự động · ' + ['Thấp', 'Vừa', 'Cao'][atmosphere.q]
        : 'Đồ họa tùy chỉnh';

  return `<section class="panel settings">${closeBtn()}${tabsHtml}${
    settingsAudioTab ? mixerHtml : settingsEnvTab ? modesHtml + (atmosphere.mode === 'creative' && !atmosphere.locating ? creativeHtml : realityHtml) : generalHtml
  }
 <div class="attribution">${footerNote}</div>${actionBtn('back', 'Xong', ICONS.check, 'solid')}</section>`;
}

function renderResultPanel() {
  const { speciesId, kg, cm, fishLevel, rarity } = fishing.fish;
  const sp = SPECIES_BY_ID[speciesId];
  return `<section class="panel result"><small>${
    catchSummary?.first ? 'Loài mới' : catchSummary?.record ? 'Kỷ lục mới' : 'Đã câu được cá'
  } · ${RARITY_LABELS[rarity]} · +${catchSummary?.xp} XP</small><h2>${sp.name}</h2><img src="${assetUrl(sp.artAsset)}">
 <h3>${cm} cm　·　${kg} kg</h3><p>Cấp ${fishLevel} · ${SIZE_TIERS[fishLevel - 1]} · ${
    catchSummary?.levelUp ? 'Lên cấp ' : 'Cấp người chơi '
  }${getLevelProgress(save.xp).level}</p>
 <div class="actions">${actionBtn('keep', 'Giữ cá', ICONS.fish)}${actionBtn('release', 'Thả về hồ', ICONS.waves, 'solid')}</div></section>`;
}

function renderScreen() {
  uiRoot.className = screen;
  switch (screen) {
    case 'title':
      uiRoot.innerHTML = renderTitleScreen();
      break;
    case 'settings':
      uiRoot.innerHTML = renderSettingsPanel();
      break;
    case 'photo':
    case 'zen':
      uiRoot.innerHTML = renderPhotoZenUI(screen === 'zen', getLevelProgress(save.xp).level === 15);
      bindPhotoZenDrag(lookBy);
      return;
    case 'pause':
      uiRoot.innerHTML = renderPanel(
        'Tạm dừng',
        `<nav>${actionBtn('play', 'Tiếp tục', ICONS.play, 'solid')}${actionBtn('journal', 'Sổ cá', ICONS.bookOpen)}${actionBtn(
          'settings',
          'Cài đặt',
          ICONS.sliders
        )}${
          fishing.phase === 'ready' && !boatState.returning
            ? actionBtn('photo', 'Chụp ảnh', ICONS.sun) + actionBtn('zen', 'Zen', ICONS.feather)
            : ''
        }${actionBtn('title', 'Về màn hình chính', ICONS.home)}</nav>
 <p>${
   input.touch
     ? 'Kéo cần điều hướng để di chuyển. Vuốt bên phải để nhìn quanh.<br>Giữ Quăng và thả đúng vùng xanh lá để đạt Perfect.<br>Nhấn Lắc cần để cá cắn nhanh hơn. Khi kéo cá, giữ Kéo để đưa khung sang phải, nhả để trượt sang trái sao cho khung luôn bám theo cá.<br>Chạm màn hình để hiện lại các nút khi ngắm cảnh.'
     : 'WASD di chuyển · Shift chạy · Space nhảy / thao tác câu<br>E tương tác · Tab sổ cá · H ngắm cảnh<br>Giữ chuột trái rồi thả đúng vùng xanh lá để quăng Perfect.<br>Nhấn chuột trái / Space để Lắc cần gọi cá nhanh hơn.<br>Khi kéo cá, giữ chuột trái để đẩy khung sang phải, nhả để trượt trái bám theo cá tới khi đầy thanh xanh.<br>Chuột phải thu dây hoặc hủy.'
 }</p>`
      );
      break;
    case 'confirm':
      uiRoot.innerHTML = renderPanel(
        'Chuyến đi mới',
        '<p>Bắt đầu lại sẽ thay thế tiến trình và sổ cá đã lưu trên trình duyệt này.</p><div class="actions">' +
          actionBtn('back', 'Trở lại', ICONS.arrowLeft) +
          actionBtn('reset', 'Bắt đầu', ICONS.arrowRight, 'solid') +
          '</div>'
      );
      break;
    case 'credits':
      uiRoot.innerHTML = renderPanel(
        'Slow Life',
        BRAND_CREST_SVG +
          `<h4>Lakeside Fishing Retreat</h4><p>Một góc hồ giữa rừng thông, lấy cảm hứng từ cao nguyên Đà Lạt.</p><p>Đồ họa · Three.js & GLSL<br>Minh họa và mô hình · Slow Life 2.0<br>Vật liệu · Poly Haven, CC0<br>Thời tiết · ${OPEN_METEO_LINK} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a><br>Âm thanh · Web Audio<br>Biểu tượng · Lucide<br>Chữ · Cormorant Garamond & Be Vietnam Pro</p>` +
          actionBtn('back', 'Trở lại', ICONS.arrowLeft, 'solid')
      );
      break;
    case 'journal':
      uiRoot.innerHTML = `<section class="panel journal notebook">${closeBtn()}${renderNotebook(
        save,
        fishing.phase === 'ready'
      )}</section>`;
      break;
    case 'result':
      uiRoot.innerHTML = renderResultPanel();
      break;
    case 'play': {
      uiRoot.innerHTML =
        '<div class="hud"><div class="clock"></div><div class="shortcuts"><kbd>Tab</kbd> Sổ cá　<kbd>H</kbd> Ngắm cảnh　<kbd>Esc</kbd> Tạm dừng</div><div class="reticle"></div><div class="shake-layer"></div><div class="cast-feedback"></div><div class="hint"></div><div class="toast"></div>' +
        TOUCH_PADS_HTML +
        '</div>';
      const sel = save.selected;
      uiRoot
        .querySelector('.hud')
        .insertAdjacentHTML(
          'beforeend',
          `<div class="loadout">Cấp ${getLevelProgress(save.xp).level} · ${save.xp} XP　 ${
            RODS.find((r) => r.id === sel.rod)?.name
          } · ${LINES.find((l) => l.id === sel.line)?.name} · ${BAITS.find((b) => b.id === sel.bait)?.name}</div>`
        );
      hudTickDue = true;
      updateTouchPads = bindTouchPads();
      updateHUD();
      break;
    }
  }
}

function setScreen(next) {
  if (isPhotoOrZen()) {
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
    audioMixer.ambient = 'all';
  }
  if (next === 'photo' || next === 'zen') {
    savedFov = camera.fov;
    zenDriftTime = 0;
  }
  if (['journal', 'settings', 'confirm', 'credits'].includes(next) && next !== screen) {
    prevScreen = screen;
  }
  input.setPlaying(next === 'play');
  resetFpsWindow();
  if (next !== 'play') {
    if (fishing.phase === 'charge') fishing.cancel();
    fishing.held = false;
    persistSession();
  }
  if (next === 'settings') {
    settingsAudioTab = false;
    settingsEnvTab = false;
  }
  screen = next;
  renderScreen();
}

function startGame(resume) {
  const src = resume ? storedSave : null;
  playerX = src?.x ?? 0;
  playerZ = src?.z ?? 17.95;
  yaw = src?.yaw ?? 0;
  pitch = src?.pitch ?? -0.16;
  save = src ?? createSave();
  Object.assign(notebookState, { tab: 0, page: 0, filter: 'all', sort: 'default' });
  if ((atmosphere.night || (src?.lights ?? true)) !== lightsOn) toggleLights();
  if ((src?.opened ?? false) !== doorOpen) toggleDoor();
  if (!isWalkable(playerX, playerZ)) {
    playerX = 0;
    playerZ = 17.95;
  }
  resetDog();
  resetBoat();
  mugState.held = false;
  viewPrefs.moon = false;
  inSession = true;
  sitting = false;
  eyeY = groundHeight(playerX, playerZ) + 1.66;
  jumpHeight = jumpVel = 0;
  fishing.change('ready');
  setScreen('play');
  persistSession();
  showToast(
    input.touch
      ? 'Vuốt bên phải để nhìn quanh'
      : 'W A S D   Di chuyển　 ·　 Chuột   Quan sát　 ·　 E   Tương tác'
  );
}

uiRoot.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  const action = btn?.dataset.a;
  if (!action) return;

  if (screen === 'journal') {
    if (action === 'equip' && fishing.phase === 'ready') {
      save.selected = sanitizeLoadout(
        { ...save.selected, [btn.dataset.slot]: btn.dataset.id },
        getLevelProgress(save.xp).level
      );
      persistSession();
      const scrollTop = uiRoot.querySelector('.notebook').scrollTop;
      renderScreen();
      uiRoot.querySelector('.notebook').scrollTop = scrollTop;
      return;
    }
    if (/^tab[0-3]$/.test(action)) {
      notebookState.tab = +action.slice(-1);
      renderScreen();
      return;
    }
    if (btn.dataset.id && action.startsWith('f')) {
      notebookState.page = SPECIES.findIndex((s) => s.id === btn.dataset.id);
      renderScreen();
      return;
    }
  }

  if (action === 'mode1') {
    atmosphere.select('local', () => {
      if (screen === 'settings') renderScreen();
      else if (atmosphere.locationMessage) showToast('Chưa lấy được vị trí. Xem Cài đặt → Môi trường.');
    });
    renderScreen();
    return;
  }

  initOrSetVolume(prefs.volume);
  playSfx('ui');

  switch (action) {
    case 'new':
      storedSave ? setScreen('confirm') : startGame(false);
      break;
    case 'reset':
      startGame(false);
      break;
    case 'resume':
      startGame(true);
      break;
    case 'back':
      setScreen(screen === 'pause' ? 'play' : prevScreen);
      break;
    case 'exitView':
      setScreen('play');
      break;
    case 'share':
    case 'export':
      exportPhotoPostcard(save, action === 'share');
      break;
    case 'mixer':
    case 'general':
    case 'environment':
      settingsAudioTab = action === 'mixer';
      settingsEnvTab = action === 'environment';
      renderScreen();
      break;
    case 'mode0':
    case 'mode2':
      atmosphere.select(action === 'mode0' ? 'dalat' : 'creative');
      renderScreen();
      break;
    case 'mute':
      prefs.volume = prefs.volume ? 0 : 0.52;
      initOrSetVolume(prefs.volume);
      renderScreen();
      break;
    case 'title':
      persistSession();
      inSession = false;
      fishing.change('ready');
      setScreen('title');
      break;
    case 'release':
    case 'keep':
      if (screen !== 'result' || fishing.phase !== 'landed') return;
      if (action === 'keep') keepCatch(save, pendingSerial);
      else {
        spawnSplash(0.7);
        playSfx('water');
      }
      fishing.change('ready');
      persistSession();
      setScreen('play');
      showToast(
        catchSummary?.levelUp
          ? `Lên cấp ${getLevelProgress(save.xp).level} · Xem sổ cá`
          : action === 'keep'
            ? 'Đã giữ cá và ghi vào sổ'
            : 'Cá đã trở về hồ'
      );
      break;
    default:
      if (/^[qw]\d+$/.test(action)) {
        const val = +action.slice(1);
        if (action[0] === 'q') {
          prefs.quality = val;
          atmosphere.q = resolvedQuality();
          resetFpsWindow();
          resizeScene();
        }
        if (action[0] === 'w') atmosphere.customize(atmosphere.creativeHour, val);
        renderScreen();
      } else {
        setScreen(action);
      }
  }
  writeLocal('prefs', prefs);
});

uiRoot.onchange = (e) => {
  const el = e.target;
  if (el.dataset.book === 'filter' || el.dataset.book === 'sort') {
    notebookState[el.dataset.book] = el.value;
    renderScreen();
  }
};

uiRoot.oninput = (e) => {
  const el = e.target;
  if (el.dataset.view) {
    const k = el.dataset.view;
    if (k === 'fov') {
      camera.fov = Number(el.value);
      camera.updateProjectionMatrix();
    }
    if (k === 'ratio') {
      viewPrefs.ratio = el.value;
      updateCropBox();
    }
    if (k === 'ambient') audioMixer.ambient = el.value;
    if (k === 'drift' || k === 'logo' || k === 'moon' || k === 'catch') viewPrefs[k] = el.checked;
    return;
  }
  const key = el.dataset.key;
  if (!key) return;
  if (key === 'hour' || key === 'wind') {
    if (key === 'hour') atmosphere.customize(+el.value / 60);
    else atmosphere.customize(atmosphere.creativeHour, atmosphere.preset, +el.value);
    el.nextElementSibling.textContent =
      key === 'hour' ? formatHour(atmosphere.creativeHour) : `${atmosphere.speed} km/h`;
    return;
  }
  if (key === 'hud') {
    prefs.hud = el.checked;
  } else if (['volume', 'sens', 'nature', 'weather', 'interaction'].includes(key)) {
    prefs[key] = +el.value / 100;
    if (key === 'nature' || key === 'weather' || key === 'interaction') audioMixer[key] = prefs[key];
    el.nextElementSibling.textContent = el.value + '%';
    initOrSetVolume(prefs.volume);
  }
  writeLocal('prefs', prefs);
};

function getInteraction() {
  const near = (x, z, r) => hypot(x - playerX, z - playerZ) < r;
  if (boatState.aboard) {
    if (boatState.returning) return undefined;
    return isBoatNearDock()
      ? [
          'Lên bến',
          () => {
            resetBoat();
            playerX = 0.63;
            playerZ = 17.7;
            persistSession();
          }
        ]
      : ['Về bến', () => (boatState.returning = true)];
  }
  if (mugState.held) return ['Cất cốc', toggleMug];
  if (!sitting && playerX > 0.45 && onDock(playerX, playerZ) && Math.abs(playerZ - 17.6) < 1.26) {
    return [
      'Lên thuyền',
      () => {
        boatState.aboard = true;
        playerX = boatState.x;
        playerZ = boatState.z;
        yaw = 0;
        pitch = -0.25;
        jumpHeight = jumpVel = 0;
        showToast('Chèo thẳng ra hồ · Dừng để câu cá');
      }
    ];
  }
  if (near(CAMPFIRE_POS.x, CAMPFIRE_POS.z, 2.2)) {
    return [
      save.campfire ? 'Tắt lửa' : 'Nhóm lửa',
      () => {
        save.campfire = !save.campfire;
        persistSession();
      }
    ];
  }
  if (!sitting && (near(0.98, 20.8, 1.16) || near(8.72, 21.68, 1.1))) return ['Uống cà phê', toggleMug];
  if (sitting) {
    return [
      'Đứng dậy',
      () => {
        sitting = false;
        playerX = 0;
        playerZ = 18.63;
      }
    ];
  }
  if (near(dogState.x, dogState.z, 1.58) && pitch < -0.36) return ['Vuốt ve Mây', petDog];
  if (near(-0.84, 18.8, 1.58)) {
    return [
      'Ngồi ngắm hồ',
      () => {
        sitting = true;
        playerX = -0.84;
        playerZ = 18.71;
        yaw = 0;
        pitch = -0.088;
      }
    ];
  }
  if (near(11, 23, 1.62)) {
    return [
      doorOpen ? 'Đóng cửa' : 'Mở cửa',
      () => {
        if (doorOpen && Math.abs(playerZ - 23) < 0.42) {
          showToast('Bước ra khỏi ngưỡng cửa để đóng');
          return;
        }
        toggleDoor();
        playSfx('door');
      }
    ];
  }
  if (isPlayerIndoors() && near(9, 27.5, 2)) {
    return [
      atmosphere.mode === 'creative' ? 'Nghỉ đến bình minh' : 'Nghỉ tới sáng · Creative',
      () => {
        atmosphere.customize(6.35);
        showToast('Thức giấc giữa rừng thông');
        playSfx('caught');
      }
    ];
  }
  if ((isPlayerIndoors() && near(13.48, 25.4, 1.75)) || near(12.3, 22.18, 1.25) || near(9.65, 22.13, 1.25)) {
    return [
      lightsOn ? 'Tắt đèn' : 'Bật đèn',
      () => {
        toggleLights();
        playSfx('ui');
      }
    ];
  }
  return undefined;
}

function lookBy(dx, dy) {
  yaw -= dx;
  pitch = clamp(pitch - dy, -1.4, 1.35);
}

function handleAction(act) {
  if (act === 'back') {
    if (isPhotoOrZen()) setScreen('play');
    else if (screen === 'play') setScreen('pause');
    else if (screen === 'pause') setScreen('play');
    else if (['journal', 'confirm', 'settings', 'credits'].includes(screen)) setScreen(prevScreen);
    return;
  }
  if (act === 'journal' && screen === 'journal') {
    setScreen(prevScreen);
    return;
  }
  if (screen !== 'play') return;

  switch (act) {
    case 'pause':
    case 'journal':
      setScreen(act);
      return;
    case 'hud':
      prefs.hud = !prefs.hud;
      writeLocal('prefs', prefs);
      if (prefs.hud) toastUntil = 0;
      updateHUD();
      break;
    case 'jump':
      if (!jumpHeight && !sitting && !boatState.aboard && fishing.phase === 'ready') jumpVel = 4.2;
      break;
    case 'spaceDown':
      if (fishing.phase === 'ready') {
        if (!jumpHeight && !sitting && !boatState.aboard) jumpVel = 4.2;
      } else if (fishing.phase === 'wait') {
        fishing.shake();
      } else if (fishing.phase === 'bite' || fishing.phase === 'fight') {
        fishing.down(save.selected);
      }
      break;
    case 'spaceUp':
      if (fishing.phase === 'fight') fishing.held = false;
      break;
    case 'shake':
      if (fishing.phase === 'wait') fishing.shake();
      break;
    case 'interact':
      if (fishing.phase === 'ready') getInteraction()?.[1]();
      break;
    case 'down':
      if (mugState.held) return;
      if (fishing.phase === 'wait') {
        fishing.shake();
        return;
      }
      if (fishing.phase === 'bite' || fishing.phase === 'fight') {
        fishing.down(save.selected);
        return;
      }
      if (canFishHere()) {
        if (fishing.phase === 'ready') pitch = clamp(pitch, -0.47, -0.115);
        fishing.down(save.selected);
      } else {
        showToast('Đến gần mép hồ hoặc ra bến để câu');
      }
      break;
    case 'up':
      fishing.release(fishing.phase === 'charge' && validateCastTarget());
      break;
    case 'cancel':
      fishing.cancel();
      break;
    case 'interrupt':
      if (fishing.phase === 'charge') fishing.cancel();
      fishing.held = false;
      break;
  }
}

window.addEventListener('pagehide', persistSession);

function spawnSparkleBurst(xPct, yPct, color = '#fff7d6') {
  const layer = uiRoot.querySelector('.shake-layer');
  if (!layer) return;
  for (let i = 0; i < 8; i++) {
    const sp = document.createElement('span');
    sp.className = 'sparkle';
    const angle = (i * Math.PI * 2) / 8 + (Math.random() - 0.5) * 0.35;
    const dist = 28 + Math.random() * 34;
    sp.style.left = xPct + '%';
    sp.style.top = yPct + '%';
    sp.style.setProperty('--dx', (Math.cos(angle) * dist).toFixed(1) + 'px');
    sp.style.setProperty('--dy', (Math.sin(angle) * dist).toFixed(1) + 'px');
    sp.style.color = color;
    layer.appendChild(sp);
    setTimeout(() => sp.remove(), 520);
  }
}

fishing.onShake = (pos) => {
  playSfx('shake');
  spawnSplash(0.36);
  spawnSparkleBurst(pos.x, pos.y, '#fff8dc');
};

fishing.onChange = (phase, msg) => {
  if (msg) {
    showToast(
      input.touch ? msg.replace('Nhấn chuột trái', 'Nhấn Kéo').replace('Thả chuột', 'Nhả nút Kéo') : msg
    );
  }
  if (phase === 'fly') {
    pendingSerial = save.serial + 1;
    beginCast();
    playSfx('cast');
    if (fishing.castGrade === 'perfect') {
      playSfx('perfect');
      spawnSparkleBurst(50, 74, '#8ff7b2');
    }
  }
  if (phase === 'wait') {
    spawnSplash();
    playSfx('water');
  }
  if (phase === 'bite') {
    input.vibrate();
    spawnSplash(0.81);
    playSfx('bite');
  }
  if (phase === 'retrieve') beginRetrieve();
  if (phase === 'landed') {
    catchSummary = recordCatch(save, fishing.fish, pendingSerial, `${atmosphere.clock.date} ${atmosphere.time}`, atmosphere.weather);
    if (!catchSummary) return;
    notebookState.page = SPECIES.indexOf(SPECIES_BY_ID[fishing.fish.speciesId]);
    notebookState.filter = 'all';
    notebookState.tab = 0;
    playSfx('caught');
    setScreen('result');
  }
};

function updatePlayer(dt) {
  const { u, v, run } = input.poll(dt);
  if (boatState.aboard) {
    steerBoat(dt, u, v, yaw, fishing.phase === 'ready');
    if (boatState.aboard) {
      playerX = boatState.x;
      playerZ = boatState.z;
      walkBob = 0;
      camera.position.set(playerX, 1.31 + 0.022 * sin(atmosphere.t * 1.54), playerZ);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      return;
    }
    playerX = 0.63;
    playerZ = 17.7;
    showToast('Đã về bến');
    persistSession();
  }

  const moveDist = (dt * (run ? 5 : 2.73)) / Math.max(1, hypot(u, v));
  if ((u || v) && !sitting && fishing.phase === 'ready') {
    const nx = playerX + (v * cos(yaw) - u * sin(yaw)) * moveDist;
    const nz = playerZ - (u * cos(yaw) + v * sin(yaw)) * moveDist;
    const canStep = (x, z) =>
      isWalkable(x, z) &&
      hypot(x - CAMPFIRE_POS.x, z - CAMPFIRE_POS.z) > 0.83 &&
      Math.abs(groundHeight(x, z) - groundHeight(playerX, playerZ)) < 0.52;
    if (canStep(nx, playerZ)) playerX = nx;
    if (canStep(playerX, nz)) playerZ = nz;
    stepCycle += moveDist * 4 * Math.min(1, hypot(u, v));
    walkBob = Math.sin(stepCycle * 2) * 0.014;
    if (stepCycle > PI && jumpHeight === 0) {
      stepCycle -= PI;
      playSfx(
        onDock(playerX, playerZ) || onBridge(playerX, playerZ) || onCabinFootprint(playerX, playerZ)
          ? 'wood'
          : playerX > 0 && playerX < 7 && Math.abs(playerZ - pathZ(playerX)) < 0.85
            ? 'stone'
            : 'grass'
      );
    }
  } else {
    walkBob *= Math.exp(-dt * 7);
  }

  jumpVel -= dt * 11;
  jumpHeight = Math.max(0, jumpHeight + jumpVel * dt);
  if (!jumpHeight) jumpVel = 0;
  eyeY += ((sitting ? 2.07 : groundHeight(playerX, playerZ) + 1.66) - eyeY) * (1 - Math.exp(-dt * 14));
  camera.position.set(playerX, eyeY + walkBob + Math.min(jumpHeight, isPlayerIndoors() ? 0.4 : 1), playerZ);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}

function setHtmlIfChanged(selector, html) {
  const el = uiRoot.querySelector(selector);
  if (el && el.dataset.v !== html) {
    el.innerHTML = html;
    el.dataset.v = html;
  }
}

function updateHUD() {
  const hud = uiRoot.querySelector('.hud');
  if (!hud) return;
  hud.hidden = !prefs.hud;
  if (!prefs.hud) return;
  if (hudTickDue) setHtmlIfChanged('.clock', renderWeatherReading());
  const f = fishing;
  if (hud.dataset.phase !== f.phase) hud.dataset.phase = f.phase;
  if (input.touch) {
    updateTouchPads?.(f.phase, canFishHere(), sitting, boatState.aboard, f.phase === 'ready' ? getInteraction()?.[0] : undefined);
  }

  let prompt = '';
  switch (f.phase) {
    case 'ready': {
      if (input.touch) break;
      const act = getInteraction();
      if (act) prompt = `<kbd>E</kbd>${act[0]}`;
      if (canFishHere()) prompt += `${prompt ? '<em></em>' : ''}${iconHTML(ICONS.mouse)}Giữ chuột trái để quăng`;
      break;
    }
    case 'charge': {
      const z = f.castZone;
      const zoneLabel = z === 'perfect' ? 'PERFECT!' : z === 'good' ? 'Tốt' : 'Nhẹ';
      prompt = `${validateCastTarget() ? `Thả đúng vùng xanh (${zoneLabel})` : 'Ngoài vùng câu'} · ${f.aim.toFixed(1)} m`;
      break;
    }
    case 'wait':
      prompt = f.nibble
        ? 'Phao đang rung… chuẩn bị giật!'
        : input.touch
          ? 'Chạm LẮC CẦN để cá cắn nhanh hơn'
          : 'Nhấn chuột trái / Space để Lắc cần　·　Chuột phải thu dây';
      break;
    case 'bite':
      prompt = iconHTML(ICONS.fish) + (input.touch ? 'Cá cắn câu! Nhấn Kéo' : 'Cá cắn câu! Nhấn chuột trái / Space');
      break;
    case 'fight':
      prompt =
        (f.onTarget
          ? 'Đang bám cá! Giữ khung trên cá'
          : f.fishPos > f.barPos + f.barWidth * 0.5
            ? input.touch
              ? 'Giữ Kéo để sang phải →'
              : 'Giữ chuột trái để sang phải →'
            : input.touch
              ? '← Nhả Kéo để trượt trái'
              : '← Nhả chuột để trượt trái') + `　${Math.round(f.progress * 100)}%`;
      break;
    case 'retrieve':
      prompt = 'Đang thu dây';
      break;
  }

  // Stage 1: PERFECT! floating feedback badge
  const castFb = hud.querySelector('.cast-feedback');
  if (castFb) {
    const showPerf = f.perfectFlash > 0 && (f.phase === 'fly' || f.phase === 'wait');
    castFb.classList.toggle('show', showPerf);
    if (showPerf && !castFb.textContent) castFb.textContent = 'PERFECT!';
  }

  // Stage 2: Floating SHAKE button during wait
  const shakeLayer = hud.querySelector('.shake-layer');
  if (shakeLayer) {
    if (f.phase === 'wait' && !f.nibble) {
      let btn = shakeLayer.querySelector('.shake-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'shake-btn';
        btn.dataset.control = 'shake';
        btn.innerHTML = '<span>SHAKE</span><small>Lắc cần</small>';
        btn.addEventListener('mousedown', (ev) => {
          ev.stopPropagation();
          fishing.shake();
        });
        shakeLayer.appendChild(btn);
      }
      const posKey = `${f.shakePos.x.toFixed(1)},${f.shakePos.y.toFixed(1)}`;
      if (btn.dataset.pos !== posKey) {
        btn.dataset.pos = posKey;
        btn.style.left = f.shakePos.x + '%';
        btn.style.top = f.shakePos.y + '%';
        btn.classList.remove('pop');
        void btn.offsetWidth;
        btn.classList.add('pop');
      }
    } else {
      const btn = shakeLayer.querySelector('.shake-btn');
      if (btn) btn.remove();
    }
  }

  const hint = uiRoot.querySelector('.hint');
  if (f.phase === 'charge') {
    if (hint.dataset.bar !== 'cast') {
      hint.dataset.v = 'bar';
      hint.dataset.bar = 'cast';
      hint.innerHTML =
        '<div class="prompt"></div><div class="cast-bar"><div class="cast-sweet"></div><i class="cast-cursor"></i></div>';
    }
    const promptEl = hint.firstElementChild;
    if (promptEl.textContent !== prompt) promptEl.textContent = prompt;
    promptEl.classList.toggle('perfect-text', f.castZone === 'perfect');
    const cursor = hint.querySelector('.cast-cursor');
    cursor.style.left = f.castCursor * 100 + '%';
    cursor.classList.toggle('on-green', f.castZone === 'perfect');
  } else if (f.phase === 'fight') {
    if (hint.dataset.bar !== 'reel') {
      hint.dataset.v = 'bar';
      hint.dataset.bar = 'reel';
      hint.innerHTML = `<div class="prompt"></div><div class="reel-game"><div class="reel-track"><div class="catch-bar"></div><div class="fish-marker">${iconHTML(
        ICONS.fish
      )}</div></div><div class="progress-track"><div class="progress-fill"></div></div></div>`;
    }
    const promptEl = hint.firstElementChild;
    if (promptEl.textContent !== prompt) promptEl.textContent = prompt;
    promptEl.classList.toggle('urgent', !f.onTarget && f.progress < 0.35);

    const catchBar = hint.querySelector('.catch-bar');
    catchBar.style.left = f.barPos * 100 + '%';
    catchBar.style.width = f.barWidth * 100 + '%';
    catchBar.classList.toggle('locked', f.onTarget);

    const fishMarker = hint.querySelector('.fish-marker');
    fishMarker.style.left = f.fishPos * 100 + '%';
    fishMarker.style.transform = `translate(-50%, -50%) rotate(${f.fishTilt.toFixed(1)}deg)`;
    fishMarker.classList.toggle('locked', f.onTarget);

    const progressFill = hint.querySelector('.progress-fill');
    progressFill.style.width = f.progress * 100 + '%';
    progressFill.classList.toggle('low', f.progress < 0.22);
  } else {
    hint.dataset.bar = '';
    setHtmlIfChanged('.hint', prompt ? `<div class="prompt ${f.phase === 'bite' ? 'urgent' : ''}">${prompt}</div>` : '');
  }

  setHtmlIfChanged('.toast', performance.now() < toastUntil && (!input.touch || f.phase === 'ready') ? toastText : '');
}

let hudTickDue = true;
let nextHudTick = 0;
let lastFrameMs = performance.now();
let lastAutosaveMs = 0;
let rafId = 0;

function syncLoop() {
  updateCropBox();
  const portrait = isPortraitTouch();
  document.documentElement.classList.toggle('portrait', portrait);
  if ((portrait || document.hidden) && (screen === 'play' || isPhotoOrZen())) setScreen('pause');
  cancelAnimationFrame(rafId);
  lastFrameMs = performance.now();
  resetFpsWindow();
  if (!document.hidden && (!portrait || document.getElementById('loading'))) {
    rafId = requestAnimationFrame(frame);
  }
}

window.addEventListener('resize', syncLoop);
document.addEventListener('visibilitychange', () => {
  setAudioSuspended(document.hidden);
  syncLoop();
});
window.addEventListener('pageshow', syncLoop);

function frame(now) {
  if (document.hidden) return;
  if (screen === 'play' && prefs.quality === 3) {
    const nextQ = sampleAutoQuality(now - lastFrameMs, atmosphere.q);
    if (nextQ !== atmosphere.q) {
      atmosphere.q = nextQ;
      resizeScene();
    }
  }
  const dt = clamp((now - lastFrameMs) * 0.001, 0, 0.1);
  lastFrameMs = now;
  hudTickDue = now >= nextHudTick;
  if (hudTickDue) nextHudTick = now + 500;

  const isPlay = screen === 'play';
  if (isPlay) {
    updatePlayer(dt);
    fishing.update(
      dt,
      () => rollFish(atmosphere.solar, getCastDepth(), atmosphere.rain, atmosphere.fog, atmosphere.warmth, fishing.tackle.bait),
      atmosphere
    );
    if (screen === 'play') updateHUD();
    if (now - lastAutosaveMs > 8000) {
      persistSession();
      lastAutosaveMs = now;
    }
  }

  if (isPhotoOrZen()) {
    const isZen = screen === 'zen';
    if (isZen && viewPrefs.drift) zenDriftTime += dt;
    camera.position.set(
      playerX,
      boatState.aboard ? 1.31 : groundHeight(playerX, playerZ) + (isZen || sitting ? 1.22 : 1.66),
      playerZ
    );
    camera.rotation.set(pitch, yaw + (isZen ? 0.17 * sin(zenDriftTime * 0.15) : 0), 0, 'YXZ');
  }

  if (!inSession) {
    camera.position.set(
      -8.7 + sin(atmosphere.t * 0.081) * 0.31,
      2.21 + sin(atmosphere.t * 0.2) * 0.037,
      25.55
    );
    camera.rotation.set(
      -0.048 + sin(atmosphere.t * 0.13) * 0.005,
      -0.859 + sin(atmosphere.t * 0.081) * 0.017,
      0,
      'YXZ'
    );
  }

  camera.updateMatrixWorld();
  updateAtmosphereScene(dt, isPlay || screen === 'zen', inSession && isPlayerIndoors());

  if (hudTickDue && screen === 'title') {
    setHtmlIfChanged('.site', atmosphere.label);
    setHtmlIfChanged('.sky', iconHTML(currentSkyIcon()) + `<time>${atmosphere.time}</time>`);
  }
  if (hudTickDue && screen === 'settings' && settingsEnvTab && atmosphere.mode !== 'creative') {
    setHtmlIfChanged('.measurements', renderWeatherDetails());
  }

  updateEnvironment(dt);
  updateAmbientLife(dt);
  updateBoatVisuals();
  updateDog(isPlay ? dt : 0, playerX, playerZ, inSession, boatState.aboard);
  updateFishingRig(
    dt,
    inSession && screen !== 'result' && !isPhotoOrZen(),
    canFishHere() && (prefs.hud || fishing.phase !== 'ready'),
    walkBob
  );
  updateCampfireAndMug(dt, inSession && save.campfire, hypot(playerX - CAMPFIRE_POS.x, playerZ - CAMPFIRE_POS.z), isPlay);
  updateAmbientAudio(dt, inSession && isPlayerIndoors(), inSession ? lakeSDF(playerX, playerZ) : 0, atmosphere, fishing);

  renderer.render(scene, camera);

  if (assetsLoaded) {
    document.getElementById('loading')?.remove();
    clearAssetsLoadedFlag();
  }

  if (!isPortraitTouch() || document.getElementById('loading')) {
    rafId = requestAnimationFrame(frame);
  }
}

atmosphere.q = resolvedQuality();
resizeScene();
renderScreen();
syncLoop();
