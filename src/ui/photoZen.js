import { getLevelProgress, SPECIES_BY_ID } from '../data/fish.js';
import { atmosphere, camera, renderer, scene } from '../scene/world.js';
import { WEATHER_LABELS } from './notebook.js';

export const ASPECT_RATIOS = { '16:9': 16 / 9, '1:1': 1, '4:5': 0.8 };
export const viewPrefs = {
  ratio: '16:9',
  logo: true,
  catch: true,
  drift: true,
  moon: false
};

export function updateCropBox() {
  const el = document.querySelector('.crop');
  if (!el) return;
  const r = ASPECT_RATIOS[viewPrefs.ratio];
  const w = Math.min(innerWidth, innerHeight * r);
  el.style.width = w + 'px';
  el.style.height = w / r + 'px';
}

export function renderPhotoZenUI(isZen, isMaxLevel) {
  return `<div class="view-drag"></div>${isZen ? '' : '<div class="crop"></div>'}
 <button class="end-view" data-a="exitView">✕　${isZen ? 'Rời Zen' : 'Thoát'}</button>
 <div class="photo-bar">${
   isZen
     ? `<label><input type="checkbox" data-view="drift" ${viewPrefs.drift ? 'checked' : ''}>Trôi chậm</label>
 <select aria-label="Âm thanh Zen" data-view="ambient"><option value="all">Âm thanh hồ</option><option value="nature">Gió & chim</option><option value="weather">Tiếng mưa</option><option value="mute">Tĩnh lặng</option></select>`
     : `
 <label>Góc <input aria-label="Góc nhìn" type="range" data-view="fov" min="34" max="83" value="${camera.fov}"></label>
 <select aria-label="Khung ảnh" data-view="ratio">${Object.keys(ASPECT_RATIOS)
   .map((k) => `<option ${viewPrefs.ratio === k ? 'selected' : ''}>${k}</option>`)
   .join('')}</select>
 ${['logo', 'catch', ...(isMaxLevel ? ['moon'] : [])]
   .map(
     (key, idx) =>
       `<label><input type="checkbox" data-view="${key}" ${viewPrefs[key] ? 'checked' : ''}>${
         ['Logo', 'Cá', 'Ánh trăng'][idx]
       }</label>`
   )
   .join('')}
 <button data-a="export" class="solid">Chụp PNG</button>${
   typeof navigator.share === 'function' ? '<button data-a="share" class="solid">Chia sẻ</button>' : ''
 }`
 }</div><span class="capture-note" role="status"></span>`;
}

export function bindPhotoZenDrag(onLook) {
  updateCropBox();
  const drag = document.querySelector('.view-drag');
  let lx = 0;
  let ly = 0;
  drag.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    drag.setPointerCapture(e.pointerId);
    lx = e.clientX;
    ly = e.clientY;
  };
  drag.onpointermove = (e) => {
    if (!drag.hasPointerCapture(e.pointerId)) return;
    const scale = 2.5 / innerWidth;
    onLook((e.clientX - lx) * scale, (e.clientY - ly) * scale);
    lx = e.clientX;
    ly = e.clientY;
  };
  drag.onclick = () => document.querySelector('.photo-bar')?.classList.toggle('subtle');
}

export async function exportPhotoPostcard(save, share = false) {
  const btn = document.querySelector('[data-a=export]');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const note = document.querySelector('.capture-note');
  try {
    const src = renderer.domElement;
    const r = ASPECT_RATIOS[viewPrefs.ratio];
    const sw = Math.min(src.width, src.height * r);
    const sh = sw / r;
    const out = document.createElement('canvas');
    out.width = r > 1 ? 1920 : 1080;
    out.height = Math.round(out.width / r);
    const c2d = out.getContext('2d');
    const w = out.width;
    const h = out.height;

    renderer.render(scene, camera);
    c2d.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);

    const moonlight = getLevelProgress(save.xp).level === 15 && viewPrefs.moon;
    const grad = c2d.createLinearGradient(0, h - 248, 0, h);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, moonlight ? '#0e1435fa' : '#0a201aec');
    c2d.fillStyle = grad;
    c2d.fillRect(0, h - 248, w, 248);
    c2d.fillStyle = '#fff6df';

    if (moonlight) {
      c2d.strokeStyle = '#f2d396';
      c2d.lineWidth = 3;
      c2d.strokeRect(24, 24, w - 48, h - 48);
      c2d.font = '600 40px "Cormorant Garamond"';
      c2d.fillText('☾  Người giữ hồ', 64, h - 177);
    }

    c2d.font = '500 30px "Be Vietnam Pro"';
    const latest = save.history[0];
    if (viewPrefs.catch && latest) {
      c2d.fillText(
        `${SPECIES_BY_ID[latest.speciesId].name}   ·   ${latest.cm} cm   ·   ${latest.kg} kg`,
        64,
        h - 115
      );
    }
    c2d.font = '400 26px "Be Vietnam Pro"';
    c2d.fillText(`Hồ thông   /   ${atmosphere.time}   /   ${WEATHER_LABELS[atmosphere.weather]}`, 64, h - 63);
    if (viewPrefs.logo) {
      c2d.textAlign = 'right';
      c2d.font = '600 64px "Cormorant Garamond"';
      c2d.fillText('Slow Life', w - 64, h - 64);
    }

    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) throw Error();
    const file = new File([blob], 'Slow-Life-' + Date.now() + '.png', { type: 'image/png' });
    let shared = false;
    if (share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Slow Life' });
        shared = true;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    if (!shared) {
      const a = document.createElement('a');
      a.download = file.name;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    note.textContent = shared ? 'Đã chia sẻ' : 'Đã xuất PNG';
  } catch {
    note.textContent = 'Chưa xuất được ảnh. Hãy thử lại.';
  } finally {
    btn.disabled = false;
  }
}
