export const RARITY_LABELS = {
  common: 'Phổ biến',
  rare: 'Hiếm',
  epic: 'Sử thi',
  legendary: 'Huyền thoại'
};

export const SIZE_TIERS = ['Small', 'Standard', 'Large', 'Trophy', 'Specimen'];
const TIER_BOUNDS = [0, 0.24, 0.5, 0.73, 0.9, 1];
export const TIER_STRENGTH = [0.8, 1, 1.15, 1.3, 1.5];

export function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function defineSpecies(
  id,
  name,
  scientificName,
  rarity,
  sizeRange,
  weightCoefficient,
  baseSpawnWeight,
  fightPower,
  burstStrength,
  reelResistance,
  preferredDepth,
  preferredTime,
  weatherModifiers,
  bait,
  modelProfile,
  color,
  description
) {
  const baitModifiers = { worm: 1, bread: 0.83, corn: 0.86, lure: 0.75 };
  baitModifiers[bait] = 1.62;
  return {
    id,
    name,
    scientificName,
    rarity,
    sizeRange,
    weightCoefficient,
    baseSpawnWeight,
    fightPower,
    burstStrength,
    reelResistance,
    preferredDepth,
    preferredTime,
    weatherModifiers,
    bait,
    baitModifiers,
    artAsset: `${id}.webp`,
    modelProfile,
    color,
    description
  };
}

export const SPECIES = [
  defineSpecies(
    'tilapia', 'Cá rô phi', 'Oreochromis niloticus', 'common',
    [16, 38], 2.05, 21, 0.25, 0.14, 0.12, 0.18, 'ngày', [-0.3, 0, 0.38],
    'worm', 'perch', '#96a191',
    'Thường nhấm mồi sát bờ, phao nhấp nhô nhẹ.'
  ),
  defineSpecies(
    'carp', 'Cá chép', 'Cyprinus carpio', 'common',
    [28, 65], 1.78, 16, 0.43, 0.23, 0.23, 0.42, 'chạng vạng', [0.45, 0.12, 0.1],
    'corn', 'carp', '#cf944b',
    'Hay kiếm ăn ở rìa hồ khi ánh sáng dịu xuống.'
  ),
  defineSpecies(
    'grass_carp', 'Cá trắm cỏ', 'Ctenopharyngodon idella', 'rare',
    [42, 88], 1.23, 8, 0.58, 0.34, 0.33, 0.82, 'ngày', [0.14, 0.4, 0.2],
    'corn', 'carp', '#a7a985',
    'Bơi đều và dai sức, cần kiên nhẫn khi thu dây.'
  ),
  defineSpecies(
    'rainbow_trout', 'Cá hồi vân', 'Oncorhynchus mykiss', 'epic',
    [32, 70], 1.32, 4, 0.72, 0.5, 0.41, 0.72, 'bình minh', [0.5, 0.95, -0.85],
    'lure', 'trout', '#b2b8ae',
    'Vệt hồng dọc thân lấp lánh mỗi khi cá nhảy.'
  ),
  defineSpecies(
    'crucian_carp', 'Cá diếc', 'Carassius auratus', 'common',
    [10, 30], 2.12, 16, 0.16, 0.12, 0.07, 0.13, 'bình minh', [0.18, 0.28, 0],
    'bread', 'carp', '#c7ae71',
    'Thân dẹt ánh đồng, lực kéo rất nhẹ.'
  ),
  defineSpecies(
    'silver_carp', 'Cá mè trắng', 'Hypophthalmichthys molitrix', 'common',
    [25, 75], 1.32, 12, 0.41, 0.32, 0.22, 0.52, 'ngày', [0, -0.15, 0.28],
    'bread', 'carp', '#bacbd2',
    'Vảy trắng bạc dễ nhận ra ở tầng nước giữa.'
  ),
  defineSpecies(
    'catfish', 'Cá trê', 'Clarias spp.', 'rare',
    [25, 80], 1.05, 6, 0.68, 0.32, 0.38, 0.68, 'đêm', [0.8, 0.28, 0.1],
    'worm', 'catfish', '#766655',
    'Râu dài, thường kéo mồi chìm hẳn xuống đáy.'
  ),
  defineSpecies(
    'snakehead', 'Cá lóc', 'Channa striata', 'rare',
    [22, 65], 1.16, 7, 0.56, 0.56, 0.28, 0.24, 'chạng vạng', [0.6, 0.16, 0.35],
    'lure', 'snakehead', '#718050',
    'Rình sát mép nước rồi tăng tốc đột ngột.'
  ),
  defineSpecies(
    'climbing_perch', 'Cá rô đồng', 'Anabas testudineus', 'rare',
    [10, 28], 1.93, 6, 0.35, 0.48, 0.14, 0.12, 'ngày', [0.82, 0.12, 0.3],
    'worm', 'perch', '#95914b',
    'Len qua những đám lau sậy và đổi hướng rất nhanh.'
  ),
  defineSpecies(
    'sturgeon', 'Cá tầm', 'Acipenser spp.', 'epic',
    [55, 120], 0.86, 3, 0.74, 0.32, 0.52, 0.94, 'đêm', [0.29, 0.6, -0.6],
    'worm', 'sturgeon', '#889da7',
    'Thân dài, những hàng tấm xương nổi dọc lưng.'
  ),
  defineSpecies(
    'platinum_carp', 'Cá chép bạch kim', 'Cyprinus carpio', 'legendary',
    [45, 95], 1.72, 0.62, 0.8, 0.47, 0.42, 0.55, 'chạng vạng', [0.16, 0.6, -0.1],
    'corn', 'carp', '#ede7db',
    'Vảy trắng như ngọc khi nắng vừa chạm mặt hồ.'
  ),
  defineSpecies(
    'lake_shadow', 'Bóng hồ sâu', '', 'legendary',
    [70, 140], 0.92, 0.38, 0.93, 0.61, 0.54, 0.97, 'đêm', [0.95, 1, -0.45],
    'lure', 'trout', '#445575',
    'Loài cá hư cấu của hồ, chỉ để lại một vệt xanh dưới màn sương.'
  )
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export function computeSpawnChances(solarHour, depth, rain, fog, warmth = 0.5, bait) {
  const isDawn = solarHour >= 4 && solarHour < 9;
  const isDusk = solarHour >= 16 && solarHour < 20;
  const weights = SPECIES.map((sp) => {
    const [rainMod, fogMod, warmMod] = sp.weatherModifiers;
    const timeMatch = {
      ngày: solarHour >= 7 && solarHour < 18,
      đêm: solarHour < 6 || solarHour >= 18,
      'bình minh': isDawn,
      'chạng vạng': isDusk || isDawn
    }[sp.preferredTime];
    const factor =
      (timeMatch ? 1.38 : 0.79) *
      (1.4 - Math.abs(depth - sp.preferredDepth)) *
      clamp(1 + rainMod * rain + fogMod * fog + warmMod * (warmth - 0.5), 0.46, 2.45) *
      (bait ? sp.baitModifiers[bait] : 1);
    return sp.baseSpawnWeight * (Number.isFinite(factor) ? clamp(factor, 0.18, 4) : 1);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

export function createCatch(speciesId, fishLevel, roll = Math.random()) {
  const { rarity, sizeRange: [minCm, maxCm], weightCoefficient } = SPECIES_BY_ID[speciesId];
  const frac = TIER_BOUNDS[fishLevel - 1] + roll * (TIER_BOUNDS[fishLevel] - TIER_BOUNDS[fishLevel - 1]);
  const cm = Math.round((minCm + (maxCm - minCm) * frac) * 10) / 10;
  const kg = Math.max(0.01, Math.round((weightCoefficient * cm ** 3) / 1000) / 100);
  return { speciesId, fishLevel, rarity, cm, kg };
}

export function rollFish(solarHour, depth, rain, fog, warmth = 0.5, bait) {
  const probs = computeSpawnChances(solarHour, depth, rain, fog, warmth, bait);
  let r = Math.random();
  const sp = SPECIES[probs.findIndex((p) => (r -= p) <= 0)] ?? SPECIES.at(-1);
  const tierRoll = Math.random();
  const level = 1 + [0.35, 0.7, 0.9, 0.98].filter((t) => tierRoll >= t).length;
  return createCatch(sp.id, level);
}

export const RARITY_XP = { common: 15, rare: 30, epic: 65, legendary: 150 };
export const MASTERY_STEPS = [1, 5, 10, 20];
export const xpForLevel = (lvl) => 100 + 70 * (lvl - 1);

export function getLevelProgress(xp) {
  let level = 1;
  while (level < 15 && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level++;
  }
  return {
    level,
    current: xp,
    target: xpForLevel(level),
    ratio: level === 15 ? 1 : xp / xpForLevel(level)
  };
}

export const getMasteryRank = (count) => MASTERY_STEPS.filter((n) => count >= n).length;

export function recordCatch(save, caught, serial, timeStr, weatherIdx) {
  if (serial !== save.serial + 1) return null;
  const entry = save.book[caught.speciesId];
  const first = !entry.count;
  const record = caught.cm > entry.cm || caught.kg > entry.kg;
  const prevLevel = getLevelProgress(save.xp).level;
  const xp =
    RARITY_XP[caught.rarity] +
    (caught.fishLevel - 1) * 5 +
    (first ? 40 : record ? 15 : 0) +
    ([5, 10, 20].includes(entry.count + 1) ? 25 : 0);

  entry.count++;
  entry.mastery = getMasteryRank(entry.count);
  entry.cm = Math.max(entry.cm, caught.cm);
  entry.kg = Math.max(entry.kg, caught.kg);
  entry.highest = Math.max(entry.highest, caught.fishLevel);

  save.xp += xp;
  save.points +=
    caught.fishLevel * { common: 1, rare: 2, epic: 4, legendary: 8 }[SPECIES_BY_ID[caught.speciesId].rarity];
  save.serial = serial;
  save.history.unshift({ ...caught, serial, time: timeStr, weather: weatherIdx, kept: false });
  save.history.length = Math.min(save.history.length, 150);

  return { xp, record, first, levelUp: getLevelProgress(save.xp).level > prevLevel };
}

export function keepCatch(save, serial) {
  const latest = save.history[0];
  if (!latest || latest.serial !== serial || latest.kept) return;
  latest.kept = true;
  save.book[latest.speciesId].kept++;
}

export const RODS = [
  { id: 'basic', name: 'Basic Rod', level: 1, range: 19, control: 1, reel: 1 },
  { id: 'lakeside', name: 'Lakeside Rod', level: 3, range: 23, control: 1.04, reel: 0.97 },
  { id: 'precision', name: 'Precision Rod', level: 7, range: 21, control: 1.32, reel: 1.06 },
  { id: 'deepwater', name: 'Deepwater Rod', level: 10, range: 30, control: 1.09, reel: 1.19 },
  { id: 'master', name: 'Master Rod', level: 12, range: 27, control: 1.4, reel: 1.24 }
];

export const LINES = [
  { id: 'light', name: 'Light Line', level: 1, strength: 1, reach: 0, reel: 1 },
  { id: 'balanced', name: 'Balanced Line', level: 5, strength: 1.17, reach: -1, reel: 1.04 },
  { id: 'heavy', name: 'Heavy Line', level: 10, strength: 1.42, reach: -3, reel: 0.96 }
];

export const BAITS = [
  { id: 'worm', name: 'Giun đất', level: 1, hint: 'Rô phi, rô đồng, trê, tầm' },
  { id: 'bread', name: 'Bánh mì', level: 3, hint: 'Diếc, mè trắng' },
  { id: 'corn', name: 'Ngô', level: 5, hint: 'Chép, trắm cỏ, chép bạch kim' },
  { id: 'lure', name: 'Mồi giả', level: 7, hint: 'Lóc, hồi vân, Bóng hồ sâu' }
];

export const GEAR_CATALOG = { rod: RODS, line: LINES, bait: BAITS };
export const DEFAULT_LOADOUT = { rod: 'basic', line: 'light', bait: 'worm' };

export function sanitizeLoadout(selected, level) {
  const out = { ...DEFAULT_LOADOUT };
  if (selected && typeof selected === 'object') {
    for (const slot of ['rod', 'line', 'bait']) {
      const found = GEAR_CATALOG[slot].find((item) => item.id === selected[slot] && item.level <= level);
      if (found) out[slot] = found.id;
    }
  }
  return out;
}

export function getTackleStats(loadout) {
  const rod = RODS.find((r) => r.id === loadout.rod) ?? RODS[0];
  const line = LINES.find((l) => l.id === loadout.line) ?? LINES[0];
  return {
    range: rod.range + line.reach,
    control: rod.control,
    reel: rod.reel * line.reel,
    strength: line.strength,
    bait: loadout.bait
  };
}
