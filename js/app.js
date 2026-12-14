import { sunTimes } from './sun.js';
import { clamp } from './util.js';
import Float from './styles/float.js';
import Matrix from './styles/matrix.js';
import Board from './styles/board.js';
import Ambient from './styles/ambient.js';
import { senses } from './sensors.js';

// To add a clock style: write a module with { id, name, create() } and list it here.
const STYLES = [Float, Matrix, Board, Ambient];

const KEY = 'aod-clock/settings';
const DEFAULTS = {
  v: 2,                // settings version (see load)
  style: 'float',
  name: 'Jribh',       // used by the message boards
  nightMode: 'auto',   // auto | on | off
  nightStart: '20:00',
  nightEnd: '06:00',
  nightLevel: 75,      // % brightness of the red night palette
  hour24: false,
  geo: null,           // { lat, lon } rounded to ~1 km, only if the user taps "Use location"
  senses: { cam: false, mic: false, motion: false }, // Ambient board's sensors
};
const EVENING = 0.35;      // sunset → bedtime: how far toward the night palette
const RAMP_NIGHT = 30;     // minutes to fade into / out of night
const RAMP_EVENING = 45;   // minutes to fade into the warm evening tint

// Debug / screenshot helpers: ?style=matrix&time=13:51&night=1&h24=1
const qs = new URLSearchParams(location.search);

const $ = (s) => document.querySelector(s);
const shift = $('#shift');
const hud = $('#hud');

const settings = load();
if (qs.has('style')) settings.style = qs.get('style');
if (qs.has('h24')) settings.hour24 = qs.get('h24') === '1';

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  // v1 saved its default night hours (22:00 → 07:00) along with everything else:
  // move those to the new defaults, but keep hours the user chose themselves.
  if ((saved.v || 1) < 2 && saved.nightStart === '22:00' && saved.nightEnd === '07:00') {
    delete saved.nightStart;
    delete saved.nightEnd;
  }
  return { ...DEFAULTS, ...saved, v: DEFAULTS.v, senses: { ...DEFAULTS.senses, ...saved.senses } };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}

/* ---------------- time ---------------- */

function now() {
  const d = new Date();
  const fixed = qs.get('time');
  if (fixed) {
    const [h, m] = fixed.split(':').map(Number);
    d.setHours(h || 0, m || 0, 0, 0);
  }
  return d;
}
const timeOf = (d) => ({ h: d.getHours(), m: d.getMinutes(), hour24: settings.hour24, date: d, name: settings.name, geo: settings.geo });
const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return ((h || 0) * 60 + (m || 0)) % 1440;
};
const fmt = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !settings.hour24 });

/* ---------------- night / evening ---------------- */

// 0 outside [start, end), ramps 0→1 over `ramp` minutes after start, 1→0 over `ramp` after end.
function windowFactor(m, start, end, ramp) {
  const len = (end - start + 1440) % 1440;
  const t = (m - start + 1440) % 1440;
  if (t < len) return Math.min(1, t / ramp);
  if (t < len + ramp) return 1 - (t - len) / ramp;
  return 0;
}

let sunCache = { key: '', v: null };
function sun(d) {
  if (!settings.geo) return null;
  const key = `${d.toDateString()}|${settings.geo.lat}|${settings.geo.lon}`;
  if (sunCache.key !== key) sunCache = { key, v: sunTimes(d, settings.geo.lat, settings.geo.lon) };
  return sunCache.v;
}

function nightFactor(d) {
  if (qs.has('night')) return clamp(parseFloat(qs.get('night')) || 0);
  if (settings.nightMode === 'on') return 1;
  if (settings.nightMode === 'off') return 0;
  const m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const start = toMin(settings.nightStart);
  const end = toMin(settings.nightEnd);
  let f = windowFactor(m, start, end, RAMP_NIGHT);
  const s = sun(d);
  if (s?.sunset) {
    const ss = s.sunset.getHours() * 60 + s.sunset.getMinutes();
    const lead = (start - ss + 1440) % 1440; // sunset must come before bedtime the same evening
    if (lead > 0 && lead < 720) f = Math.max(f, EVENING * windowFactor(m, ss, end, RAMP_EVENING));
  }
  // Ambient board: a dark room turns the night palette on, whatever the hour.
  if (STYLES[idx]?.id === 'ambient') f = Math.max(f, senses.darkFactor());
  return f;
}

let night = 0;
function applyTheme(d = now()) {
  night = Math.round(nightFactor(d) * 200) / 200;
  cur?.theme(night, settings.nightLevel / 100);
  document.body.classList.toggle('is-night', night > 0.6);
}

/* ---------------- layout env ---------------- */

function readEnv() {
  const cs = getComputedStyle($('#safe-probe'));
  const safe = {
    t: parseFloat(cs.paddingTop) || 0,
    r: parseFloat(cs.paddingRight) || 0,
    b: parseFloat(cs.paddingBottom) || 0,
    l: parseFloat(cs.paddingLeft) || 0,
  };
  if (qs.has('inset')) [safe.t, safe.r, safe.b, safe.l] = qs.get('inset').split(',').map(Number); // e.g. 0,44,21,44 = iPhone XS landscape
  const { width: w, height: h } = $('#stage').getBoundingClientRect();
  const sx = Math.max(safe.l, safe.r) + 12;
  const sy = Math.max(safe.t, safe.b) + 8;
  return { w, h, safe, box: { w: w - 2 * sx, h: h - 2 * sy, top: sy } };
}
let env = readEnv();

/* ---------------- styles ---------------- */

let idx = Math.max(0, STYLES.findIndex((s) => s.id === settings.style));
let cur = null;

function mount(i, dir = 0, axis = 'x') {
  const prev = cur;
  const inst = STYLES[i].create();
  cur = inst;
  idx = i;
  settings.style = STYLES[i].id;
  save();

  applyTheme();
  shift.append(inst.el);
  inst.layout(env);
  inst.update(timeOf(now()));
  $('#hud-style').textContent = STYLES[i].name;
  if (hudOpen()) syncHud();

  if (prev && dir) {
    const T = axis === 'y' ? 'translateY' : 'translateX';
    inst.el.style.transform = `${T}(${dir * 30}%)`;
    inst.el.style.opacity = '0';
    inst.el.getBoundingClientRect(); // commit the start position before animating
    prev.el.classList.add('sliding');
    inst.el.classList.add('sliding');
    inst.el.style.transform = '';
    inst.el.style.opacity = '';
    prev.el.style.transform = `${T}(${-dir * 30}%)`;
    prev.el.style.opacity = '0';
    setTimeout(() => {
      prev.destroy();
      inst.el.classList.remove('sliding');
    }, 650);
  } else if (prev) {
    prev.destroy();
  }
}

function go(dir, axis) {
  mount((idx + dir + STYLES.length) % STYLES.length, dir, axis);
}

/* ---------------- tick ---------------- */

let lastMinute = -1;
let timer;
function tick() {
  const d = now();
  const minute = d.getHours() * 60 + d.getMinutes();
  if (minute !== lastMinute) {
    lastMinute = minute;
    cur.update(timeOf(d));
    pixelShift(d);
  }
  // Every 10 s, or every second while a dark room fades the night palette in or out.
  const fading = senses.darkFactor() % 1 !== 0;
  if (d.getSeconds() % 10 === 0 || fading) applyTheme(d);
  if (sizeDrifted()) layoutNow();
  clearTimeout(timer);
  timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
}

// OLED burn-in protection: drift the whole clock along a slow, non-repeating path (±6 px).
function pixelShift(d) {
  if (qs.has('time')) return;
  const t = Math.floor(d.getTime() / 60000);
  const x = Math.round(Math.sin((t / 47) * 2 * Math.PI) * 6);
  const y = Math.round(Math.sin((t / 61) * 2 * Math.PI + 1.3) * 4);
  shift.style.transform = `translate(${x}px, ${y}px)`;
}

/* ---------------- keep the screen on ---------------- */

let lock = null;
let lockState = 'wakeLock' in navigator ? 'idle' : 'unsupported';
let locking = false;
async function keepAwake() {
  if (lockState === 'unsupported' || lock || locking || document.visibilityState !== 'visible') return;
  locking = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    lockState = 'on';
    lock.addEventListener('release', () => {
      lock = null;
      lockState = 'off';
      renderStatus();
    });
  } catch {
    lockState = 'blocked';
  }
  locking = false;
  renderStatus();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    senses.pause();
    return;
  }
  senses.resume();
  keepAwake();
  lastMinute = -1;
  tick();
  applyTheme();
});

/* ---------------- gestures ---------------- */

let touch = null;
const hudOpen = () => document.body.classList.contains('hud-open');

addEventListener('pointerdown', (e) => {
  if (!lock) keepAwake(); // a user gesture lets the wake lock through if it was refused at launch
  senses.touch();         // you're here; and a gesture lets iOS start audio / motion
  if (e.target.closest('.panel')) return;
  touch = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false };
});

addEventListener('pointermove', (e) => {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x;
  const dy = e.clientY - touch.y;
  if (!touch.moved && Math.hypot(dx, dy) > 10) touch.moved = true;
  if (touch.moved && !hudOpen()) {
    cur.el.classList.remove('sliding');
    cur.el.style.transform = Math.abs(dx) >= Math.abs(dy) ? `translateX(${dx * 0.25}px)` : `translateY(${dy * 0.25}px)`;
  }
});

function release(e, cancelled) {
  if (!touch || e.pointerId !== touch.id) return;
  const t = touch;
  touch = null;
  const dx = e.clientX - t.x;
  const dy = e.clientY - t.y;
  const dt = performance.now() - t.t;
  if (!t.moved) {
    if (!cancelled && dt < 600) toggleHud();
    return;
  }
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const dist = horizontal ? dx : dy;
  const flick = Math.abs(dist) > 25 && Math.abs(dist) / dt > 0.35;
  if (!cancelled && (Math.abs(dist) > 60 || flick)) {
    if (hudOpen()) closeHud();
    go(dist < 0 ? 1 : -1, horizontal ? 'x' : 'y');
  } else {
    const el = cur.el;
    el.classList.add('sliding');
    el.style.transform = '';
    setTimeout(() => el.classList.remove('sliding'), 600);
  }
}
addEventListener('pointerup', (e) => release(e, false));
addEventListener('pointercancel', (e) => release(e, true));

addEventListener('keydown', (e) => {
  if (e.target.closest?.('input')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(1, e.key === 'ArrowDown' ? 'y' : 'x');
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(-1, e.key === 'ArrowUp' ? 'y' : 'x');
  else if (e.key === ' ' || e.key === 'Enter') toggleHud();
  else if (e.key === 'Escape') closeHud();
});

document.addEventListener('gesturestart', (e) => e.preventDefault()); // no pinch-zoom on iOS
document.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------- settings HUD ---------------- */

let hudTimer;
function armHud() {
  clearTimeout(hudTimer);
  hudTimer = setTimeout(closeHud, qs.has('hud') ? 1e9 : 15000);
}
function openHud() {
  hud.hidden = false;
  syncHud();
  requestAnimationFrame(() => document.body.classList.add('hud-open'));
  armHud();
}
function closeHud() {
  clearTimeout(hudTimer);
  document.body.classList.remove('hud-open');
  setTimeout(() => { if (!hudOpen()) hud.hidden = true; }, 300);
}
function toggleHud() {
  hudOpen() ? closeHud() : openHud();
}

function syncHud() {
  const ambient = STYLES[idx].id === 'ambient';
  $('#senses-row').hidden = !ambient;
  $('#senses').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', !!senses.want[b.dataset.k]));
  hud.querySelectorAll('.seg[data-key]').forEach((seg) => {
    const v = String(seg.dataset.key === 'hour24' ? Number(settings.hour24) : settings[seg.dataset.key]);
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
  });
  $('#nightStart').value = settings.nightStart;
  $('#nightEnd').value = settings.nightEnd;
  $('#nightLevel').value = settings.nightLevel;
  const geo = $('#geo');
  const s = sun(now());
  geo.classList.toggle('sel', !!settings.geo);
  geo.textContent = settings.geo ? (s?.sunset ? `Sunset ${fmt(s.sunset)} ✕` : 'On ✕') : 'Use location';
  renderStatus();
}

function renderStatus() {
  const el = $('#status');
  if (!el) return;
  const parts = [];
  if (STYLES[idx].id === 'ambient') parts.push(...senses.describe());
  if (lockState === 'on') parts.push('Screen kept awake');
  else if (lockState === 'unsupported') parts.push('Set Auto-Lock to Never to keep the screen on');
  else parts.push('Tap once to keep the screen awake');
  if (navigator.standalone === false) parts.push('Share → Add to Home Screen for full screen');
  parts.push(`Night ${Math.round(night * 100)}%`);
  el.textContent = parts.join(' · ');
}

hud.addEventListener('pointerdown', armHud);
hud.addEventListener('input', armHud);
// Don't auto-close while an iOS time picker (which sends no touches to the page) is open.
hud.addEventListener('focusin', () => clearTimeout(hudTimer));
hud.addEventListener('focusout', armHud);

hud.querySelectorAll('.seg[data-key]').forEach((seg) =>
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const key = seg.dataset.key;
    settings[key] = key === 'hour24' ? b.dataset.v === '1' : b.dataset.v;
    save();
    if (key === 'hour24') {
      lastMinute = -1;
      tick();
    }
    applyTheme();
    syncHud();
  }),
);

for (const id of ['nightStart', 'nightEnd']) {
  $(`#${id}`).addEventListener('change', (e) => {
    if (!e.target.value) return;
    settings[id] = e.target.value;
    save();
    applyTheme();
    renderStatus();
  });
}

// Senses (Ambient board). Toggled from a tap, so iOS can ask for permission.
$('#senses').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) senses.toggle(b.dataset.k, !senses.want[b.dataset.k]);
});
senses.configure(settings.senses);
senses.addEventListener('change', () => {
  settings.senses = { ...senses.want };
  save();
  applyTheme();
  if (hudOpen()) syncHud();
});

$('#nightLevel').addEventListener('input', (e) => {
  settings.nightLevel = Number(e.target.value);
  save();
  applyTheme();
});

$('#geo').addEventListener('click', () => {
  const btn = $('#geo');
  if (settings.geo) {
    settings.geo = null;
    save();
    applyTheme();
    syncHud();
    cur.update(timeOf(now()));
    return;
  }
  if (!navigator.geolocation) {
    btn.textContent = 'Unavailable';
    return;
  }
  btn.textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(
    (p) => {
      // Two decimals (~1 km) is plenty for sunset times; stored only on this device.
      settings.geo = { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) };
      save();
      applyTheme();
      syncHud();
      cur.update(timeOf(now())); // weather for the message board
    },
    () => {
      btn.textContent = 'Denied';
      setTimeout(syncHud, 2000);
    },
    { maximumAge: 864e5, timeout: 15000 },
  );
});

/* ---------------- resize ---------------- */

// iOS can report the pre-rotation size for a while after `resize` / `orientationchange`
// fire, so layout is re-checked from several directions rather than trusting one event.
function layoutNow() {
  env = readEnv();
  cur?.layout(env);
}
let rz = 0;
function relayout() {
  clearTimeout(rz);
  rz = setTimeout(layoutNow, 60);
}
// After a rotation, re-measure a few times while the rotation animation settles.
function settle() {
  relayout();
  for (const ms of [150, 400, 800, 1500]) setTimeout(layoutNow, ms);
}
addEventListener('resize', settle);
addEventListener('orientationchange', settle);
screen.orientation?.addEventListener?.('change', settle);
window.visualViewport?.addEventListener('resize', relayout);
if ('ResizeObserver' in window) new ResizeObserver(relayout).observe($('#stage'));

// Safety net, checked every tick: if the screen size no longer matches the
// last layout, lay out again. The clock can never stay stranded off-centre.
function sizeDrifted() {
  const { width, height } = $('#stage').getBoundingClientRect();
  return Math.abs(width - env.w) > 1 || Math.abs(height - env.h) > 1;
}

/* ---------------- boot ---------------- */

mount(idx);
applyTheme();
tick();
keepAwake();
document.fonts?.ready.then(relayout);
if (qs.has('hud')) openHud();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
