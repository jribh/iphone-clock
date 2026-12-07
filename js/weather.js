// Weather from Open-Meteo (free, no key). Fetched only when a location has been
// shared, refreshed every 30 minutes, cached on the device, never older than 3 h.

const KEY = 'aod-clock/weather';
const FRESH = 30 * 60e3;
const MAX_AGE = 3 * 3600e3;
const RETRY = 5 * 60e3;

// °F / mph where that's the local convention: the US and its territories, Liberia, Myanmar.
// Decided by time zone, not language: plenty of phones outside the US are set to US English.
const ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
export const IMPERIAL = /^(America\/(New_York|Detroit|Chicago|Denver|Phoenix|Boise|Los_Angeles|Anchorage|Juneau|Sitka|Yakutat|Nome|Metlakatla|Adak|Menominee|Puerto_Rico|St_Thomas|Indiana\/\w+|Kentucky\/\w+|North_Dakota\/\w+)|Pacific\/(Honolulu|Guam|Saipan|Pago_Pago)|US\/\w+|Africa\/Monrovia|Asia\/(Yangon|Rangoon))$/.test(ZONE);

let state = load();
let inflight = false;
let lastTry = 0;
const listeners = new Set();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}

export function onWeather(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Latest weather for `geo`, or null. Kicks off a refresh when stale. */
export function getWeather(geo) {
  if (!geo) return null;
  const same = state && state.lat === geo.lat && state.lon === geo.lon && state.imperial === IMPERIAL;
  const age = same ? Date.now() - state.at : Infinity;
  if (age > FRESH && !inflight && Date.now() - lastTry > RETRY && navigator.onLine !== false) refresh(geo);
  return same && age < MAX_AGE ? state.data : null;
}

async function refresh(geo) {
  inflight = true;
  lastTry = Date.now();
  const q = new URLSearchParams({
    latitude: geo.lat,
    longitude: geo.lon,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    hourly: 'precipitation_probability,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,uv_index_max,sunrise,sunset,weather_code',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: 2,
    ...(IMPERIAL ? { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph' } : {}),
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!res.ok) throw new Error(res.status);
    const j = await res.json();
    state = { at: Date.now(), lat: geo.lat, lon: geo.lon, imperial: IMPERIAL, data: normalise(j) };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    listeners.forEach((fn) => fn());
  } catch {
    // offline or API hiccup: keep the last good data, try again later
  } finally {
    inflight = false;
  }
}

function normalise(j) {
  const c = j.current;
  const d = j.daily;
  const ms = (s) => s * 1000;
  return {
    temp: c.temperature_2m,
    feels: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    code: c.weather_code,
    wind: c.wind_speed_10m,
    isDay: !!c.is_day,
    hourly: j.hourly.time.map((t, i) => ({ t: ms(t), pop: j.hourly.precipitation_probability[i] ?? 0, code: j.hourly.weather_code[i] })),
    today: { hi: d.temperature_2m_max[0], lo: d.temperature_2m_min[0], uv: d.uv_index_max[0], sunrise: ms(d.sunrise[0]), sunset: ms(d.sunset[0]) },
    tomorrow: { hi: d.temperature_2m_max[1], lo: d.temperature_2m_min[1], code: d.weather_code[1] },
  };
}

/* ---------- interpretation ---------- */

// WMO weather code → category used by the messages, and a short adjective.
export function category(code) {
  if (code <= 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 65 || code === 82) return 'downpour';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 81)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

const WORDS = {
  0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'foggy', 48: 'foggy',
  51: 'drizzly', 53: 'drizzly', 55: 'drizzly', 56: 'icy', 57: 'icy',
  61: 'showery', 63: 'rainy', 65: 'pouring', 66: 'icy', 67: 'icy',
  71: 'snowy', 73: 'snowy', 75: 'snowy', 77: 'snowy',
  80: 'showery', 81: 'rainy', 82: 'pouring', 85: 'snowy', 86: 'snowy', 95: 'stormy', 96: 'stormy', 99: 'stormy',
};
export const describe = (code) => WORDS[code] || 'cloudy';

/** Temperature band, from the "feels like" temperature (always judged in °C). */
export function band(feels) {
  const c = IMPERIAL ? ((feels - 32) * 5) / 9 : feels;
  if (c < 0) return 'freezing';
  if (c < 8) return 'cold';
  if (c < 16) return 'cool';
  if (c < 25) return 'mild';
  if (c < 32) return 'warm';
  return 'hot';
}

export const toC = (t) => (IMPERIAL ? ((t - 32) * 5) / 9 : t);
export const kmh = (w) => (IMPERIAL ? w * 1.609 : w);
export const windUnit = IMPERIAL ? 'mph' : 'km/h';
