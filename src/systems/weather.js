import { clamp } from '../data/fish.js';

export const DALAT_PLACE = { lat: 11.94, lon: 108.44, zone: 'Asia/Ho_Chi_Minh' };
const PI = Math.PI;
const DEG2RAD = PI / 180;
const TWO_PI = PI * 2;

const WEATHER_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation',
  'rain',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
  'wind_direction_10m',
  'is_day'
];
const REFRESH_MS = 900 * 1000;
const DALAT_CACHE_KEY = 'sl.weather.dalat.v1';

export class SolarClock {
  formatter;
  zone = '';
  second = -1;
  date = '';
  hour = 0;
  dayOfYear = 1;
  offset = 0;

  parts(ts) {
    const p = Object.fromEntries(this.formatter.formatToParts(ts).map((x) => [x.type, +x.value]));
    return {
      hour: p.hour + p.minute / 60 + p.second / 3600,
      date: [p.day, p.month, p.year].map((v) => String(v).padStart(2, '0')).join('/'),
      day: 1 + (Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / 864e5
    };
  }

  update(zone, now = Date.now()) {
    if (zone !== this.zone) {
      this.formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      });
      this.zone = zone;
      this.second = -1;
    }
    const sec = Math.floor(now / 1000);
    if (sec === this.second) return false;
    this.second = sec;
    const p = this.parts(now);
    this.hour = p.hour;
    this.date = p.date;
    this.dayOfYear = p.day;
    this.offset = this.hour - (sec % 86400) / 3600;
    return true;
  }

  stamp(ts) {
    const p = this.parts(ts);
    return (p.date === this.date ? '' : p.date + ' ') + formatHour(p.hour);
  }

  bounds(place, days, isDayFallback) {
    for (const d of days) {
      if (d.rise && d.set && this.parts(d.rise).date === this.date) {
        const rise = this.parts(d.rise).hour;
        const set = this.parts(d.set).hour;
        if (set > rise) return { rise, set };
      }
    }
    const b = ((this.dayOfYear - 81) * 2 * PI) / 365;
    const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    const noon = (36 + this.offset - place.lon / 15 - eot / 60) % 24;
    const lat = place.lat * DEG2RAD;
    const decl = 23.44 * DEG2RAD * Math.sin(b);
    const cosH = (Math.sin(-0.833 * DEG2RAD) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl));
    const halfDay =
      cosH >= 1 || cosH <= -1 ? (isDayFallback ?? +(cosH < 0)) * 12 : (Math.acos(cosH) * 12) / PI;
    return { rise: noon - halfDay, set: noon + halfDay };
  }
}

export function formatHour(hour) {
  const mins = ((Math.floor(hour * 60 + 1e-7) % 1440) + 1440) % 1440;
  return [Math.floor(mins / 60), mins % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

function mapToSolarHour(hour, rise, set) {
  const dayLen = set - rise;
  const elapsed = (hour - rise + 24) % 24;
  return dayLen <= 0.001
    ? 0
    : elapsed <= dayLen
      ? 6 + (12 * elapsed) / dayLen
      : (18 + (12 * (elapsed - dayLen)) / (24 - dayLen)) % 24;
}

function isValidCurrent(cur) {
  return Boolean(cur && WEATHER_FIELDS.every((k) => Number.isFinite(cur[k])));
}

function loadCachedDalat() {
  try {
    const saved = JSON.parse(localStorage.getItem(DALAT_CACHE_KEY) ?? 'null');
    if (
      saved &&
      isValidCurrent(saved.current) &&
      Array.isArray(saved.days) &&
      saved.days.every((d) => Number.isFinite(d.rise) && Number.isFinite(d.set)) &&
      Number.isFinite(saved.updated)
    ) {
      return { ...saved, zone: DALAT_PLACE.zone };
    }
  } catch {}
  return undefined;
}

function parseWeatherPayload(payload, place, now = Date.now()) {
  if (
    !isValidCurrent(payload?.current) ||
    !Array.isArray(payload?.daily?.sunrise) ||
    !Array.isArray(payload?.daily?.sunset)
  ) {
    throw Error('Invalid weather');
  }
  const current = Object.fromEntries(WEATHER_FIELDS.map((k) => [k, payload.current[k]]));
  const days = payload.daily.sunrise
    .map((r, idx) => ({ rise: r * 1000, set: payload.daily.sunset[idx] * 1000 }))
    .filter((d) => Number.isFinite(d.rise) && Number.isFinite(d.set));
  let zone = place.zone;
  if (payload.timezone && place !== DALAT_PLACE) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: payload.timezone });
      zone = payload.timezone;
    } catch {}
  }
  return { current, days, zone, updated: now };
}

function buildOpenMeteoUrl(place) {
  return (
    'https://api.open-meteo.com/v1/forecast?' +
    new URLSearchParams({
      latitude: place.lat.toFixed(2),
      longitude: place.lon.toFixed(2),
      current: WEATHER_FIELDS.join(','),
      daily: 'sunrise,sunset',
      timezone: place === DALAT_PLACE ? DALAT_PLACE.zone : 'auto',
      forecast_days: '2',
      timeformat: 'unixtime',
      wind_speed_unit: 'kmh',
      temperature_unit: 'celsius',
      precipitation_unit: 'mm'
    })
  );
}

export class WeatherService {
  report;
  status = 'Đang kết nối';
  place = DALAT_PLACE;
  enabled = false;
  timer;
  request;
  attempted = 0;
  lastDalat = loadCachedDalat();
  lastSuccess = 0;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(this.timer);
      else this.schedule();
    });
    window.addEventListener('offline', () => {
      if (this.enabled) {
        this.status = 'Offline';
        this.request?.abort();
      }
    });
    window.addEventListener('online', () => {
      if (this.enabled && !document.hidden) this.refresh();
    });
  }

  select(place) {
    this.stop();
    if (!place) return;
    this.enabled = true;
    this.place = place;
    this.report = place === DALAT_PLACE ? this.lastDalat : undefined;
    this.status = 'Đang kết nối';
    this.attempted = 0;
    if (
      place === DALAT_PLACE &&
      this.lastSuccess &&
      Date.now() - this.lastSuccess < REFRESH_MS &&
      navigator.onLine
    ) {
      this.status = 'Live';
      this.attempted = this.lastSuccess;
      this.schedule();
    } else if (!document.hidden) {
      this.refresh();
    }
  }

  stop() {
    this.enabled = false;
    this.request?.abort();
    this.request = undefined;
    clearTimeout(this.timer);
    this.report = undefined;
    this.place = DALAT_PLACE;
  }

  schedule() {
    clearTimeout(this.timer);
    if (!this.enabled || document.hidden) return;
    const delay = Math.min(REFRESH_MS, this.attempted + REFRESH_MS - Date.now());
    this.timer = window.setTimeout(() => this.refresh(), Math.max(0, delay));
  }

  async refresh() {
    if (!this.enabled || document.hidden || this.request) return;
    this.attempted = Date.now();
    const ctrl = (this.request = new AbortController());
    const timeoutId = window.setTimeout(() => ctrl.abort(), 8000);
    try {
      if (!navigator.onLine) throw Error('Offline');
      const res = await fetch(buildOpenMeteoUrl(this.place), {
        signal: ctrl.signal,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      if (!res.ok) throw Error(String(res.status));
      const data = await res.json();
      if (ctrl !== this.request || ctrl.signal.aborted) return;
      const parsed = parseWeatherPayload(data, this.place);
      this.report = parsed;
      this.status = 'Live';
      if (this.place === DALAT_PLACE) {
        this.lastDalat = parsed;
        this.lastSuccess = parsed.updated;
        try {
          localStorage.setItem(DALAT_CACHE_KEY, JSON.stringify(parsed));
        } catch {}
      }
    } catch {
      if (ctrl === this.request) this.status = 'Offline';
    } finally {
      clearTimeout(timeoutId);
      if (ctrl === this.request) {
        this.request = undefined;
        this.schedule();
      }
    }
  }
}

export function computeAtmosphere(current, preset, windKmhFallback, solarHour) {
  const isDay = solarHour >= 6 && solarHour < 18;
  const code = current?.weather_code ?? [0, 45, 61][preset];
  const precip = Math.max(current?.rain ?? 0, current?.precipitation ?? 0);
  const raining = precip > 0.01 || code >= 51;
  const rawCloud = clamp((current?.cloud_cover ?? (raining ? 93 : code === 45 ? 69 : 22)) / 100);
  const humidity = clamp((current?.relative_humidity_2m ?? (raining ? 94 : code === 45 ? 98 : 68)) / 100);
  const isFogCode = code === 45 || code === 48;
  const rawFog = isFogCode ? 0.72 + 0.28 * humidity : clamp((humidity - 0.86) * 3) * (isDay ? 0.6 : 1);
  const rain = raining
    ? current
      ? clamp(0.19 + Math.sqrt(precip) * 0.72 + (code >= 80 ? 0.22 : 0), 0.19, 1)
      : 0.79
    : 0;
  const windKmh = current?.wind_speed_10m ?? windKmhFallback;
  const air = clamp(0.3 + windKmh / 16, 0.3, 2.25);
  const direction = (((current?.wind_direction_10m ?? 237) + 180) * TWO_PI) / 360;
  const temperature = current?.temperature_2m ?? (isDay ? 22 : 15) - rain * 3;
  const apparent = current?.apparent_temperature ?? temperature;
  const warmth = clamp((apparent - 9) / 22);
  const wetness = clamp(rain * 1.1 + Math.max(0, humidity - 0.77) * 1.6);
  const fog = clamp(rawFog * (raining ? 0.56 : 1));
  const weather = raining ? 2 : isFogCode || fog > 0.37 ? 1 : 0;
  const twilight = 1 - clamp(Math.min(Math.abs(solarHour - 6), Math.abs(solarHour - 18)) / 3);

  return {
    rain,
    fog,
    weather,
    windKmh,
    air,
    direction,
    wetness,
    cloud: clamp(rawCloud * 0.62 + fog * 0.32 + rain * 0.32),
    temperature,
    humidity,
    warmth,
    windX: Math.sin(direction) * air,
    windZ: -Math.cos(direction) * air,
    waitScale: clamp(1.04 - 0.18 * twilight - 0.1 * rain + 0.08 * (air - 1) + 0.08 * Math.abs(warmth - 0.58), 0.72, 1.22),
    pull: clamp(0.92 + warmth * 0.095 + rain * 0.05 + 0.055 * twilight + 0.035 * (air - 1), 0.9, 1.12),
    daylight: current?.is_day ?? Number(isDay)
  };
}

export class AtmosphereController {
  clock = new SolarClock();
  service = new WeatherService();
  mode = 'dalat';
  creativeHour = 16.96;
  preset = 0;
  speed = 11;
  hour = 0;
  solar = 0;
  sunTarget = 0;
  rise = 6;
  set = 18;
  t = 0;
  light = 1;
  rain = 0;
  fog = 0;
  weather = 0;
  wind = 1;
  windX = 1;
  windZ = 0;
  cloud = 0.1;
  wetness = 0;
  humidity = 0.65;
  warmth = 0.65;
  pull = 1;
  waitScale = 1;
  daylight = 1;
  target = computeAtmosphere(undefined, 0, 11, 12);
  locating = false;
  locationMessage = '';
  serial = 0;
  dirty = true;
  stamp = '';
  lastReport;
  first = true;
  geoTimeout;
  q = 2;

  constructor() {
    this.service.select(DALAT_PLACE);
    this.tick(0, false);
  }

  select(mode, onDone = () => {}) {
    const reqId = ++this.serial;
    clearTimeout(this.geoTimeout);
    this.locating = false;
    this.locationMessage = '';

    if (mode === 'local') {
      this.locating = true;
      const onError = (err) => {
        if (reqId !== this.serial || !this.locating) return;
        this.select('dalat');
        const isSafari =
          /AppleWebKit/.test(navigator.userAgent) && !/Chrome|CriOS|EdgiOS|FxiOS/.test(navigator.userAgent);
        this.locationMessage =
          window.isSecureContext === false
            ? 'Cần mở game qua HTTPS để dùng vị trí.'
            : navigator.geolocation
              ? err?.code === 3
                ? 'Định vị quá lâu. Hãy kiểm tra tín hiệu và thử lại.'
                : err?.code === 2
                  ? 'Chưa xác định được vị trí. Hãy bật dịch vụ định vị và thử lại.'
                  : isSafari
                    ? 'Không có quyền vị trí. Trong Safari, chọn Cài đặt trang web → Vị trí → Hỏi. Bật định vị trên máy rồi tải lại trang.'
                    : 'Không có quyền vị trí hoặc định vị bị chặn. Hãy cho phép vị trí trong cài đặt trang web và trên máy.'
              : 'Trình duyệt này không hỗ trợ định vị. Hãy mở game trong Safari hoặc Chrome.';
        onDone();
      };
      if (window.isSecureContext === false || !navigator.geolocation) {
        onError();
        return;
      }
      this.geoTimeout = window.setTimeout(() => onError({ code: 3 }), 45000);
      try {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (reqId !== this.serial || !this.locating) return;
            this.locating = false;
            clearTimeout(this.geoTimeout);
            this.mode = 'local';
            this.service.select({
              lat: +coords.latitude.toFixed(2),
              lon: +coords.longitude.toFixed(2),
              zone: Intl.DateTimeFormat().resolvedOptions().timeZone
            });
            this.dirty = true;
            this.tick(0, false);
            onDone();
          },
          onError,
          { timeout: 15000, maximumAge: 600000, enableHighAccuracy: false }
        );
      } catch {
        onError();
      }
      return;
    }

    if (this.mode !== mode) {
      this.service.select(mode === 'dalat' ? DALAT_PLACE : undefined);
    }
    this.mode = mode;
    this.dirty = true;
    this.tick(0, false);
  }

  customize(hour = this.creativeHour, preset = this.preset, speed = this.speed) {
    this.creativeHour = hour;
    this.preset = preset;
    this.speed = speed;
    this.dirty = true;
    if (this.mode !== 'creative') this.select('creative');
    else this.tick(0, false);
  }

  get label() {
    return this.mode === 'local' ? 'Vị trí của tôi' : this.mode === 'dalat' ? 'Đà Lạt' : 'Sáng tạo';
  }

  get status() {
    return this.mode === 'creative' ? 'Mô phỏng' : this.service.status;
  }

  get updated() {
    return this.service.report ? this.stamp : this.mode === 'creative' ? '' : this.status === 'Offline' ? 'Mô phỏng' : '…';
  }

  get time() {
    return formatHour(this.hour);
  }

  get night() {
    return this.sunTarget < 6 || this.sunTarget >= 18;
  }

  get transitioning() {
    return Math.abs(((this.sunTarget - this.solar + 36) % 24) - 12) > 0.05;
  }

  tick(dt, advanceCreative, now = Date.now()) {
    this.t += dt;
    const svc = this.service;
    const report = svc.report;
    const isCreative = this.mode === 'creative';
    if (isCreative && advanceCreative) {
      this.creativeHour = (this.creativeHour + dt / 100) % 24;
    }
    const secChanged = this.clock.update(report?.zone ?? svc.place.zone, now);
    this.hour = isCreative ? this.creativeHour : this.clock.hour;
    if (secChanged || this.dirty || this.lastReport !== report) {
      this.dirty = false;
      this.lastReport = report;
      this.stamp = report ? this.clock.stamp(report.updated) : '';
      const { rise, set } = isCreative
        ? { rise: 6, set: 18 }
        : this.clock.bounds(svc.place, report?.days ?? [], report?.current.is_day);
      this.rise = rise;
      this.set = set;
      this.sunTarget = mapToSolarHour(this.hour, rise, set);
      this.target = computeAtmosphere(
        report?.current,
        isCreative ? this.preset : 0,
        isCreative ? this.speed : 10,
        this.sunTarget
      );
      this.weather = this.target.weather;
    }
    if (isCreative) this.sunTarget = this.hour;
    const blend = this.first ? 1 : 1 - Math.exp(-dt * 1.05);
    this.first = false;
    this.solar = (this.solar + ((((this.sunTarget - this.solar + 36) % 24) - 12) * blend) + 24) % 24;
    for (const k of ['rain', 'fog', 'windX', 'windZ', 'cloud', 'humidity', 'warmth', 'pull', 'waitScale', 'daylight']) {
      this[k] += (this.target[k] - this[k]) * blend;
    }
    this.wind += (this.target.air - this.wind) * blend;
    this.wetness += (this.target.wetness - this.wetness) * (1 - Math.exp(-dt * 0.36));
  }
}
