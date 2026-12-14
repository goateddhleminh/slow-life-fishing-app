const SVG_ATTRS = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round'
};

function createSvgNode([tag, attrs, children]) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
  if (children?.length) {
    for (const c of children) el.appendChild(createSvgNode(c));
  }
  return el;
}

function buildSvg(nodes, extra = {}) {
  return createSvgNode(['svg', { ...SVG_ATTRS, ...extra }, nodes]);
}

export const ICONS = {
  arrowLeft: [
    ['path', { d: 'm12 19-7-7 7-7' }],
    ['path', { d: 'M19 12H5' }]
  ],
  arrowRight: [
    ['path', { d: 'M5 12h14' }],
    ['path', { d: 'm12 5 7 7-7 7' }]
  ],
  arrowUpFromLine: [
    ['path', { d: 'm18 9-6-6-6 6' }],
    ['path', { d: 'M12 3v14' }],
    ['path', { d: 'M5 21h14' }]
  ],
  bookOpen: [
    ['path', { d: 'M12 5v16' }],
    ['path', { d: 'M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z' }]
  ],
  check: [['path', { d: 'M20 6 9 17l-5-5' }]],
  cloudFog: [
    ['path', { d: 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242' }],
    ['path', { d: 'M16 17H7' }],
    ['path', { d: 'M17 21H9' }]
  ],
  cloudRain: [
    ['path', { d: 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242' }],
    ['path', { d: 'M16 14v6' }],
    ['path', { d: 'M8 14v6' }],
    ['path', { d: 'M12 16v6' }]
  ],
  cloudSun: [
    ['path', { d: 'M12 2v2' }],
    ['path', { d: 'm4.93 4.93 1.41 1.41' }],
    ['path', { d: 'M20 12h2' }],
    ['path', { d: 'm19.07 4.93-1.41 1.41' }],
    ['path', { d: 'M15.947 12.65a4 4 0 0 0-5.925-4.128' }],
    ['path', { d: 'M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6' }]
  ],
  cloud: [['path', { d: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9' }]],
  eye: [
    ['path', { d: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0' }],
    ['circle', { cx: '12', cy: '12', r: '3' }]
  ],
  feather: [
    ['path', { d: 'M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z' }],
    ['path', { d: 'M16 8 2 22' }],
    ['path', { d: 'M17.488 15H9' }]
  ],
  fish: [
    ['path', { d: 'M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6' }],
    ['path', { d: 'M18 12v.5' }],
    ['path', { d: 'M16 17.93a9.77 9.77 0 0 1 0-11.86' }],
    ['path', { d: 'M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33' }],
    ['path', { d: 'M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4' }],
    ['path', { d: 'm16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98' }]
  ],
  fishingHook: [
    ['path', { d: 'm17.586 11.414-5.93 5.93a1 1 0 0 1-8-8l3.137-3.137a.707.707 0 0 1 1.207.5V10' }],
    ['path', { d: 'M20.414 8.586 22 7' }],
    ['circle', { cx: '19', cy: '10', r: '2' }]
  ],
  fishingRod: [
    ['path', { d: 'M4 11h1' }],
    ['path', { d: 'M8 15a2 2 0 0 1-4 0V3a1 1 0 0 1 1-1h.5C14 2 20 9 20 18v4' }],
    ['circle', { cx: '18', cy: '18', r: '2' }]
  ],
  hand: [
    ['path', { d: 'M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2' }],
    ['path', { d: 'M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2' }],
    ['path', { d: 'M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8' }],
    ['path', { d: 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15' }]
  ],
  home: [
    ['path', { d: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' }],
    ['path', { d: 'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]
  ],
  mapPin: [
    ['path', { d: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0' }],
    ['circle', { cx: '12', cy: '10', r: '3' }]
  ],
  moon: [['path', { d: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401' }]],
  mouse: [
    ['rect', { x: '5', y: '2', width: '14', height: '20', rx: '7' }],
    ['path', { d: 'M12 6v4' }]
  ],
  pause: [
    ['rect', { x: '14', y: '3', width: '5', height: '18', rx: '1' }],
    ['rect', { x: '5', y: '3', width: '5', height: '18', rx: '1' }]
  ],
  play: [['path', { d: 'M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z' }]],
  rotateCcw: [
    ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
    ['path', { d: 'M3 3v5h5' }]
  ],
  rotateCw: [
    ['path', { d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }],
    ['path', { d: 'M21 3v5h-5' }]
  ],
  sliders: [
    ['path', { d: 'M14 17H5' }],
    ['path', { d: 'M19 7h-9' }],
    ['circle', { cx: '17', cy: '17', r: '3' }],
    ['circle', { cx: '7', cy: '7', r: '3' }]
  ],
  smartphone: [
    ['rect', { x: '6', y: '2', width: '12', height: '20', rx: '2', ry: '2' }],
    ['path', { d: 'M12 18h.01' }]
  ],
  sun: [
    ['circle', { cx: '12', cy: '12', r: '4' }],
    ['path', { d: 'M12 2v2' }],
    ['path', { d: 'M12 20v2' }],
    ['path', { d: 'm4.93 4.93 1.41 1.41' }],
    ['path', { d: 'm17.66 17.66 1.41 1.41' }],
    ['path', { d: 'M2 12h2' }],
    ['path', { d: 'M20 12h2' }],
    ['path', { d: 'm6.34 17.66-1.41 1.41' }],
    ['path', { d: 'm19.07 4.93-1.41 1.41' }]
  ],
  sunrise: [
    ['path', { d: 'M12 3v6' }],
    ['path', { d: 'M16 17a4 4 0 0 0-8 0' }],
    ['path', { d: 'm19.07 9.93-1.41 1.41' }],
    ['path', { d: 'M2 17h2' }],
    ['path', { d: 'M20 17h2' }],
    ['path', { d: 'M22 21H2' }],
    ['path', { d: 'm4.93 9.93 1.41 1.41' }],
    ['path', { d: 'm9 6 3-3 3 3' }]
  ],
  sunset: [
    ['path', { d: 'M12 9V3' }],
    ['path', { d: 'm15 6-3 3-3-3' }],
    ['path', { d: 'M16 17a4 4 0 0 0-8 0' }],
    ['path', { d: 'm19.07 9.93-1.41 1.41' }],
    ['path', { d: 'M2 17h2' }],
    ['path', { d: 'M20 17h2' }],
    ['path', { d: 'M22 21H2' }],
    ['path', { d: 'm4.93 9.93 1.41 1.41' }]
  ],
  volume2: [
    ['path', { d: 'M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z' }],
    ['path', { d: 'M16 9a5 5 0 0 1 0 6' }],
    ['path', { d: 'M19.364 18.364a9 9 0 0 0 0-12.728' }]
  ],
  volumeX: [
    ['path', { d: 'M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z' }],
    ['path', { d: 'm16.5 14.5 5-5' }],
    ['path', { d: 'm16.5 9.5 5 5' }]
  ],
  waves: [
    ['path', { d: 'M2 12q2.5 2 5 0t5 0 5 0 5 0' }],
    ['path', { d: 'M2 19q2.5 2 5 0t5 0 5 0 5 0' }],
    ['path', { d: 'M2 5q2.5 2 5 0t5 0 5 0 5 0' }]
  ],
  wind: [
    ['path', { d: 'M12.8 19.6A2 2 0 1 0 14 16H2' }],
    ['path', { d: 'M17.5 8a2.5 2.5 0 1 1 2 4H2' }],
    ['path', { d: 'M9.8 4.4A2 2 0 1 1 11 8H2' }]
  ],
  x: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'm6 6 12 12' }]
  ]
};

const iconCache = new Map();
export function iconHTML(iconDef) {
  if (!iconCache.has(iconDef)) iconCache.set(iconDef, buildSvg(iconDef).outerHTML);
  return iconCache.get(iconDef);
}

const touchBtn = (ctrl, label, icon) =>
  `<button data-control="${ctrl}" aria-label="${label}">${iconHTML(icon)}<span>${label}</span></button>`;

export const TOUCH_PADS_HTML = `
<div class="pads">
 <div class="tools">
 ${touchBtn('hud', 'Ngắm cảnh', ICONS.eye)}
 ${touchBtn('journal', 'Sổ cá', ICONS.bookOpen)}
 ${touchBtn('pause', 'Tạm dừng', ICONS.pause)}
 </div>
 <div data-control="stick" aria-label="Di chuyển"><b></b></div>
 ${touchBtn('jump', 'Nhảy', ICONS.arrowUpFromLine)}
 ${touchBtn('interact', 'Tương tác', ICONS.hand)}
 ${touchBtn('cancel', 'Thu dây', ICONS.rotateCcw)}
 <button data-control="primary">${iconHTML(ICONS.fishingRod)}${iconHTML(ICONS.fishingHook)}<span></span></button>
</div>`;

export function mountRotateNotice() {
  if (document.getElementById('rotate')) return;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<section id="rotate" role="status"><div>${iconHTML(ICONS.smartphone)}${iconHTML(ICONS.rotateCw)}</div><h2>Xoay ngang thiết bị</h2><p>Để nhìn trọn mặt hồ và điều khiển bằng hai tay.</p></section>`
  );
}

export function bindTouchPads() {
  const q = (ctrl) => document.querySelector(`[data-control="${ctrl}"]`);
  const stick = q('stick');
  const jump = q('jump');
  const primary = q('primary');
  const cancel = q('cancel');
  const interact = q('interact');
  let prevKey = '';

  return (phase, canFish, sitting, aboard, interactLabel) => {
    const key = phase + canFish + sitting + aboard + interactLabel;
    if (prevKey === key) return;
    prevKey = key;

    const isReady = phase === 'ready';
    const isAiming = isReady || phase === 'charge';
    const isWaiting = phase === 'wait';
    const isReeling = phase === 'fight' || phase === 'bite';

    stick.hidden = sitting || !isReady;
    jump.hidden = aboard || stick.hidden;
    interact.hidden = !interactLabel || !isReady;
    interact.querySelector('span').textContent = interactLabel ?? '';
    interact.classList.toggle('alone', !canFish);
    primary.hidden = !((canFish && isAiming) || isWaiting || isReeling);
    primary.classList.toggle('reel', isReeling);
    primary.classList.toggle('bite', phase === 'bite');
    primary.querySelector('span').textContent = isReeling ? 'Kéo' : isWaiting ? 'Lắc' : 'Quăng';
    primary.ariaLabel = isReeling ? 'Kéo cá' : isWaiting ? 'Lắc cần' : 'Quăng cần';
    cancel.hidden = !(isReeling || isWaiting);
    cancel.querySelector('span').textContent = phase === 'charge' || isReeling ? 'Hủy' : 'Thu dây';
  };
}
