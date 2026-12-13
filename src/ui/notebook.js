import {
  BAITS,
  GEAR_CATALOG,
  getLevelProgress,
  MASTERY_STEPS,
  RARITY_LABELS,
  SPECIES,
  SPECIES_BY_ID
} from '../data/fish.js';
import { assetUrl } from '../scene/world.js';

const TABS = ['Sổ cá', 'Trang bị', 'Nhật ký', 'Hồ sơ'];
export const WEATHER_LABELS = ['Trời trong', 'Sương mù', 'Mưa'];

export const notebookState = {
  tab: 0,
  filter: 'all',
  sort: 'default',
  page: 0
};

const anglerTitle = (xp) => (getLevelProgress(xp).level === 15 ? 'Người giữ hồ' : 'Người câu cá');

export function renderNotebook(save, canEquip) {
  const st = notebookState;
  const level = getLevelProgress(save.xp).level;
  const entries = Object.values(save.book);
  const discovered = entries.filter((e) => e.count).length;
  const tabsHtml =
    '<div class="notebook-tabs">' +
    TABS.map((label, idx) => `<button data-a="tab${idx}" class="${idx === st.tab ? 'selected' : ''}">${label}</button>`).join('') +
    '</div>';

  if (st.tab === 1) {
    return (
      tabsHtml +
      `<div class="gear">${['rod', 'line', 'bait']
        .map(
          (slot, idx) =>
            `<div><h4>${['Cần câu', 'Dây câu', 'Mồi'][idx]}</h4>${GEAR_CATALOG[slot]
              .map(
                (item) =>
                  `<button data-a="equip" data-slot="${slot}" data-id="${item.id}" ${
                    item.level > level || !canEquip ? 'disabled' : ''
                  } class="${save.selected[slot] === item.id ? 'selected' : ''}">${item.name}<span>${
                    item.level > level
                      ? 'Mở cấp ' + item.level
                      : 'range' in item
                        ? `${item.range + 4} m · kiểm soát ×${item.control} · thu ×${item.reel}`
                        : 'strength' in item
                          ? `Bền ×${item.strength} · ${item.reach} m · thu ×${item.reel}`
                          : item.hint
                  }</span></button>`
              )
              .join('')}</div>`
        )
        .join('')}</div><div class="log-note">${
        canEquip ? 'Cấp ' + level + ' · Thay trang bị trước khi quăng.' : 'Hãy thu dây trước khi đổi trang bị.'
      }</div>`
    );
  }

  if (st.tab === 2) {
    return (
      tabsHtml +
      `<div class="history">${
        save.history
          .map(
            (item) =>
              `<div><img src="${assetUrl(SPECIES_BY_ID[item.speciesId].artAsset)}"><div><b>${
                SPECIES_BY_ID[item.speciesId].name
              } · ${RARITY_LABELS[item.rarity]}</b><br>${item.time} · ${WEATHER_LABELS[item.weather]}</div><div>${
                item.cm
              } cm · ${item.kg} kg<br>${item.kept ? 'Đã giữ' : 'Đã thả'}</div></div>`
          )
          .join('') || '<p>Chuyến câu đầu tiên đang chờ bạn.</p>'
      }</div>`
    );
  }

  if (st.tab === 3) {
    const prog = getLevelProgress(save.xp);
    const commonFound = SPECIES.filter((sp) => sp.rarity === 'common' && save.book[sp.id].count).length;
    const totalReleased = Math.min(5, save.serial - entries.reduce((sum, e) => sum + e.kept, 0));
    return (
      tabsHtml +
      `<div class="portrait-card"><h3>${anglerTitle(save.xp)} · Cấp ${level}</h3><progress value="${
        prog.ratio
      }" max="1"></progress><p>${save.xp} XP · ${
        level === 15 ? 'Đã mở bưu thiếp Ánh trăng' : `${prog.target - prog.current} XP tới cấp ${level + 1}`
      }</p><div class="stats">${[
        ['Loài', `${discovered}/12`],
        ['Đã câu', save.serial],
        ['Điểm', save.points],
        ['Thông thạo', entries.filter((e) => e.mastery === 4).length]
      ]
        .map(([k, v]) => `<div>${k}<b>${v}</b></div>`)
        .join('')}</div><p>Gợi ý · Gặp đủ 4 loài phổ biến (${commonFound}/4) · Thả 5 cá (${totalReleased}/5)</p></div>`
    );
  }

  const selectHtml = (opts, key) =>
    `<select aria-label="${key === 'filter' ? 'Lọc' : 'Sắp xếp'}" data-book="${key}">${Object.entries(opts)
      .map(([k, v]) => `<option value="${k}" ${st[key] === k ? 'selected' : ''}>${v}</option>`)
      .join('')}</select>`;

  const filtered = SPECIES.filter(
    (sp) =>
      st.filter === 'all' ||
      st.filter === sp.rarity ||
      st.filter === (save.book[sp.id].count ? 'found' : 'missing')
  );
  const rarityKeys = Object.keys(RARITY_LABELS);
  if (st.sort !== 'default') {
    filtered.sort((a, b) =>
      st.sort === 'name'
        ? a.name.localeCompare(b.name, 'vi')
        : st.sort === 'size'
          ? save.book[b.id].cm - save.book[a.id].cm
          : rarityKeys.indexOf(b.rarity) - rarityKeys.indexOf(a.rarity)
    );
  }

  const header = `<div class="book-options"><strong>${discovered}/12 loài</strong>${selectHtml(
    { all: 'Tất cả', found: 'Đã gặp', missing: 'Chưa gặp', ...RARITY_LABELS },
    'filter'
  )}${selectHtml({ default: 'Mặc định', name: 'Tên A–Z', rarity: 'Độ hiếm', size: 'Kỷ lục' }, 'sort')}</div>`;

  const current = filtered.find((sp) => SPECIES[st.page] === sp) ?? filtered[0];
  if (!current) return tabsHtml + header + '<p>Chưa có loài phù hợp.</p>';

  const rec = save.book[current.id];
  const tip =
    rec.mastery >= 3
      ? `Thử ${current.preferredDepth > 0.66 ? 'nước sâu' : current.preferredDepth < 0.3 ? 'sát bờ' : 'giữa hồ'} · ${
          current.weatherModifiers[1] > 0.35 ? 'Sương' : current.weatherModifiers[0] > 0.32 ? 'Mưa' : 'Trời trong'
        } · ${current.preferredTime}`
      : 'Gợi ý vùng nước khi đạt 10 cá.';

  return (
    tabsHtml +
    header +
    `<article><div>${filtered
      .map(
        (sp) =>
          `<button data-a="f${SPECIES.indexOf(sp)}" data-id="${sp.id}" title="${sp.name}" class="${
            current === sp ? 'selected' : ''
          } ${save.book[sp.id].count ? '' : 'unknown'}"><img alt="${sp.name}" src="${assetUrl(sp.artAsset)}">${
            sp.name
          }</button>`
      )
      .join('')}</div>
 <aside><img class="${rec.count ? '' : 'unknown'}" src="${assetUrl(current.artAsset)}"><h3>${current.name}</h3><div>${
      RARITY_LABELS[current.rarity]
    } · ${current.sizeRange.join('–')} cm · ${BAITS.find((b) => b.id === current.bait)?.name}</div>
 <p>${rec.mastery >= 2 ? current.description : 'Ghi chú mở khi đạt 5 cá.'} ${tip}</p>
 <div class="stats">${[
   ['Bắt', rec.count],
   ['Giữ', rec.kept],
   ['Thả', rec.count - rec.kept],
   ['cm', rec.cm || '—'],
   ['kg', rec.kg || '—'],
   ['Cấp', rec.highest || '—']
 ]
   .map(([k, v]) => `<div>${k}<b>${v}</b></div>`)
   .join('')}</div>
 <div class="mastery">${
   rec.mastery === 4
     ? '★ Thông thạo'
     : `${rec.count} / ${MASTERY_STEPS[rec.mastery]} · ${['Khám phá', 'Ghi chú', 'Gợi ý', 'Thông thạo'][rec.mastery]}`
 }</div></aside></article>`
  );
}
