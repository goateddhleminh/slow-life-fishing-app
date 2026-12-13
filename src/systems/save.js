import {
  clamp,
  getLevelProgress,
  getMasteryRank,
  RARITY_XP,
  sanitizeLoadout,
  SPECIES,
  SPECIES_BY_ID
} from '../data/fish.js';

const asObj = (v) => (typeof v === 'object' && v !== null ? v : {});
const asNum = (v, def = 0, max = 1e10, min = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : def;
const asInt = (v, max = 1e10) => Math.floor(asNum(v, 0, max));

const V1_SPECIES_ORDER = ['tilapia', 'carp', 'grass_carp', 'rainbow_trout'];

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 150).flatMap((item) => {
    const obj = asObj(item);
    const id = obj.speciesId;
    if (typeof id !== 'string' || !Object.hasOwn(SPECIES_BY_ID, id)) return [];
    return [
      {
        speciesId: id,
        fishLevel: Math.max(1, asInt(obj.fishLevel, 5)),
        rarity: SPECIES_BY_ID[id].rarity,
        cm: asNum(obj.cm, 0, 200),
        kg: asNum(obj.kg, 0, 200),
        serial: asInt(obj.serial),
        time: typeof obj.time === 'string' ? obj.time.replace(/[^0-9 /:.\-]/g, '').slice(0, 24) : '',
        weather: asInt(obj.weather, 2),
        kept: obj.kept === true
      }
    ];
  });
}

export function createSave(raw = {}) {
  const obj = asObj(raw);
  const isV1Book = Array.isArray(obj.book);
  const rawBook = asObj(obj.book);
  let v1Xp = 0;
  let totalCaught = 0;
  const book = {};

  for (const sp of SPECIES) {
    const entry = asObj(rawBook[isV1Book ? V1_SPECIES_ORDER.indexOf(sp.id) : sp.id]);
    const count = asInt(entry.count, 1e8);
    const cm = asNum(entry.cm, 0, 500);
    const kg = asNum(entry.kg, 0, 500);
    book[sp.id] = {
      count,
      kept: Math.min(asInt(entry.kept), count),
      cm,
      kg,
      highest: asInt(entry.highest, 5),
      mastery: getMasteryRank(count)
    };
    totalCaught += count;
    if (isV1Book && count) v1Xp += RARITY_XP[sp.rarity] * count + 40;
  }

  const xp = isV1Book ? v1Xp : asInt(obj.xp, 1e12);
  return {
    schemaVersion: 2,
    selected: sanitizeLoadout(obj.selected, getLevelProgress(xp).level),
    campfire: obj.campfire === true,
    book,
    serial: Math.max(totalCaught, asInt(obj.serial)),
    xp,
    points: asInt(obj.points),
    history: sanitizeHistory(obj.history),
    x: asNum(obj.x, 0, 65, -65),
    z: asNum(obj.z, 17.95, 65, -65),
    yaw: asNum(obj.yaw, 0, 1e6, -1e6),
    pitch: asNum(obj.pitch, -0.16, 1.35, -1.4),
    lights: obj.lights !== false,
    opened: obj.opened === true
  };
}

export function loadStoredSave(storage) {
  const raw = storage.getItem('sl.save');
  if (!raw) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const isValidObj = Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
  if (asObj(parsed).schemaVersion !== 2 || Array.isArray(asObj(parsed).book)) {
    const backupKey = isValidObj ? 'sl.save.v1.backup' : 'sl.save.invalid.backup';
    if (!storage.getItem(backupKey)) storage.setItem(backupKey, raw);
    if (!isValidObj) return null;
    const migrated = createSave(parsed);
    storage.setItem('sl.save', JSON.stringify(migrated));
    return migrated;
  }
  return createSave(parsed);
}

export function loadPrefs(raw) {
  const obj = asObj(raw);
  return {
    nature: asNum(obj.nature, 1, 1),
    weather: asNum(obj.weather, 1, 1),
    interaction: asNum(obj.interaction, 1, 1),
    volume: asNum(obj.volume, 0.52, 1),
    sens: asNum(obj.sens, 1, 2, 0.15),
    hud: obj.hud !== false,
    quality: Math.floor(asNum(obj.quality, 3, 3))
  };
}
