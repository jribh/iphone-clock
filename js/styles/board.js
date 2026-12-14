// Style 3 — "Message Board": a 22-column character LCD in the same dot-matrix look as
// style 2, showing a personal, context-aware one-liner (see messages.js) that
// changes every 2–3 hours. Names, times and data glow bright; the rest glows less.
// makeBoard() is shared with style 4 (Ambient), which feeds it what its sensors notice.
//
// Rendered on canvas (≈2,500 dots). The bloom is a second canvas, blurred with the
// same Gaussian as style 2 (σ = 0.32 × dot) and screen-blended over the dots.

import { lit } from '../font5x7.js';
import { div, shade, rgb } from '../util.js';
import { context, choose, applies, fits, compose, layout, byId } from '../messages.js';
import { getWeather, onWeather } from '../weather.js';
import { sunTimes } from '../sun.js';

const COLS = 22;
const ROWS = 7;     // at most; the board shows as many rows as the message needs
const ROW_GAP = 1.5; // gap between lines of text, in dot pitches
const DOT = 0.81;    // dot size / pitch, as style 2
const STORE = 'aod-clock/board';
const MEMORY = 240;  // how many past messages to avoid repeating (~3 weeks of slots)

const PALETTE = {
  day:   { hi: [255, 255, 255], lo: [172, 172, 176], unlit: [26, 26, 28], glow: 1 },
  night: { hi: [200, 0, 12],    lo: [140, 0, 10],     unlit: [24, 0, 3],   glow: 0.75 },
};

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => v * v * (3 - 2 * v);
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function loadState(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function saveState(key, s) {
  try { localStorage.setItem(key, JSON.stringify(s)); } catch {}
}

/**
 * opts.fill   share of the layout box the board may use
 * opts.store  localStorage key for the slot's pick and the history
 * opts.senses (date) → { flags, tokens, event: { type, key }, round } | null, extra context
 */
export function makeBoard({ fill: share = 0.97, store = STORE, senses = null } = {}) {
  const STORE_KEY = store;
  const el = div('layer board');
  const base = document.createElement('canvas');
  const glow = document.createElement('canvas');
  glow.className = 'glow';
  el.append(base, glow);
  const bctx = base.getContext('2d');
  const gctx = glow.getContext('2d');

  // One entry per character cell: what it shows, and what it is fading from.
  const cells = Array.from({ length: COLS * ROWS }, () => ({ ch: ' ', hi: false, from: null }));
  let colors = { hi: PALETTE.day.hi, lo: PALETTE.day.lo, unlit: PALETTE.day.unlit };
  let g = null;      // geometry in device pixels
  let time = null;
  let shownId = null;
  let raf = 0;
  let used = ROWS;   // rows the current message occupies

  /* ---------- choosing & showing the message ---------- */

  function refresh() {
    if (!time) return;
    const d = time.date;
    const weather = getWeather(time.geo);
    const sun = time.geo ? sunTimes(d, time.geo.lat, time.geo.lon) : null;
    const c = context(d, { name: time.name, hour24: time.hour24, weather, sun, geo: time.geo, senses: senses?.(d) });
    // A sensor event (someone came back, the lights went off…) starts a new pick at once;
    // a new round (Ambient: every so often, or a knock) does too.
    const key = c.event ? `e|${c.event.key}` : c.round != null ? `${c.slot.key}~${c.round}` : c.slot.key;

    let st = loadState(STORE_KEY);
    let t = st.slot === key ? byId(st.id) : null;
    // Keep the slot's message only while it's still true (weather can change mid-slot).
    if (t && !(applies(t, c) && fits(t, c, COLS, ROWS))) t = null;
    // Weather arrived just after a pick made without it: pick again, with it.
    if (t && weather && !st.wx && Date.now() - st.at < 120e3) t = null;
    if (!t) {
      t = choose(c, st.recent || [], COLS, ROWS);
      if (!t) return;
      const recent = [t.id, ...(st.recent || []).filter((x) => x !== t.id)].slice(0, MEMORY);
      st = { slot: key, id: t.id, at: Date.now(), wx: !!weather, recent };
      saveState(STORE_KEY, st);
    }
    const lines = layout(compose(t, c, COLS, ROWS, st.slot), COLS, ROWS);
    if (!lines) return;
    show(lines, t.id === shownId ? 'fade' : 'type');
    shownId = t.id;
  }

  function show(lines, mode) {
    const target = cells.map(() => ({ ch: ' ', hi: false }));
    used = lines.length;
    lines.forEach((line, r) => {
      line.forEach((c, i) => (target[r * COLS + i] = c)); // left-aligned
    });

    const now = performance.now();
    const instant = reduced() || !g;
    let order = 0;
    cells.forEach((cell, i) => {
      const to = target[i];
      if (to.ch !== ' ') order++;
      if (cell.ch === to.ch && cell.hi === to.hi) return;
      cell.from = instant ? null : { ch: cell.ch, hi: cell.hi };
      cell.ch = to.ch;
      cell.hi = to.hi;
      if (mode === 'type') {
        // Old text fades out, then the new message types in, in reading order.
        cell.out = now;
        cell.outDur = 320;
        cell.in = now + 380 + order * 15;
        cell.inDur = 170;
      } else {
        cell.out = cell.in = now;
        cell.outDur = cell.inDur = 420;
      }
    });
    kick();
  }

  /* ---------- drawing ---------- */

  function kick() {
    if (!g) return;
    cancelAnimationFrame(raf);
    if (draw(performance.now())) {
      const loop = (t) => { if (draw(t)) raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
  }

  // Returns true while any cell is still animating.
  function draw(now) {
    const { P, D, M, rad } = g;
    const fills = new Map();
    const glows = new Map();
    const add = (map, key, x, y) => {
      let p = map.get(key);
      if (!p) map.set(key, (p = new Path2D()));
      if (p.roundRect) p.roundRect(x, y, D, D, rad);
      else p.rect(x, y, D, D);
    };
    const lvl = (hi) => (hi ? colors.hi : colors.lo);
    let busy = false;

    // Only the rows in use are drawn, shifted so they sit in the vertical middle.
    const shift = Math.round(((ROWS - used) / 2) * (7 + ROW_GAP) * P);
    cells.forEach((cell, i) => {
      if (Math.floor(i / COLS) >= used) return;
      const x0 = M + (i % COLS) * 6 * P;
      const y0 = M + shift + Math.round(Math.floor(i / COLS) * (7 + ROW_GAP) * P); // whole device pixels
      let a = 0; // fade-out progress of the old glyph (1 = gone)
      let b = 1; // fade-in progress of the new glyph
      if (cell.from) {
        a = ease(clamp01((now - cell.out) / cell.outDur));
        b = ease(clamp01((now - cell.in) / cell.inDur));
        if (a < 1 || b < 1) busy = true;
        else cell.from = null;
      }
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          const x = x0 + c * P;
          const y = y0 + r * P;
          const on = lit(cell.ch, r, c);
          const was = cell.from && lit(cell.from.ch, r, c);
          if (!cell.from) {
            const col = on ? lvl(cell.hi) : colors.unlit;
            add(fills, rgb(col), x, y);
            if (on) add(glows, rgb(col), x, y);
            continue;
          }
          // Blend: unlit → old glyph (fading out) → new glyph (fading in).
          let col = colors.unlit;
          let gl = null;
          const old = was ? 1 - a : 0;
          const neu = on ? b : 0;
          if (old > 0) col = mixc(col, lvl(cell.from.hi), old);
          if (neu > 0) col = mixc(col, lvl(cell.hi), neu);
          const k = Math.max(old, neu);
          if (k > 0) gl = mixc([0, 0, 0], neu >= old ? lvl(cell.hi) : lvl(cell.from.hi), k);
          add(fills, rgb(col), x, y);
          if (gl) add(glows, rgb(gl), x, y);
        }
      }
    });

    bctx.clearRect(0, 0, base.width, base.height);
    gctx.clearRect(0, 0, glow.width, glow.height);
    fills.forEach((p, key) => { bctx.fillStyle = key; bctx.fill(p); });
    glows.forEach((p, key) => { gctx.fillStyle = key; gctx.fill(p); });
    return busy;
  }

  const off = onWeather(refresh);

  return {
    el,
    refresh,
    update(t) {
      time = t;
      refresh();
    },
    layout(env) {
      const dpr = window.devicePixelRatio || 1;
      const wP = (COLS - 1) * 6 + 4 + DOT; // board size in pitches
      const hP = (ROWS - 1) * (7 + ROW_GAP) + 6 + DOT;
      const p = Math.min((env.box.w * share) / wP, (env.box.h * share) / hP);
      const P = Math.max(3, Math.floor(p * dpr));
      const D = Math.round(P * DOT);
      const sigma = 0.32 * D;
      const M = Math.ceil(sigma * 3.2); // room for the bloom
      const W = ((COLS - 1) * 6 + 4) * P + D;
      const H = Math.round((ROWS - 1) * (7 + ROW_GAP) * P) + 6 * P + D;
      g = { P, D, M, rad: Math.max(1, D * 0.14) };
      for (const cv of [base, glow]) {
        cv.width = W + 2 * M;
        cv.height = H + 2 * M;
        cv.style.width = `${cv.width / dpr}px`;
        cv.style.height = `${cv.height / dpr}px`;
        cv.style.left = `${(Math.round((env.w / 2) * dpr - W / 2) - M) / dpr}px`;
        cv.style.top = `${(Math.round((env.h / 2) * dpr - H / 2) - M) / dpr}px`;
      }
      glow.style.filter = `blur(${sigma / dpr}px)`;
      cells.forEach((c) => (c.from = null));
      kick();
    },
    theme(n, level) {
      colors = {
        hi: shade(PALETTE.day.hi, PALETTE.night.hi, n, level),
        lo: shade(PALETTE.day.lo, PALETTE.night.lo, n, level),
        unlit: shade(PALETTE.day.unlit, PALETTE.night.unlit, n, level),
      };
      const D0 = PALETTE.day.glow;
      glow.style.opacity = String((D0 + (PALETTE.night.glow - D0) * n) * (1 - n + n * level));
      kick();
    },
    destroy() {
      off();
      cancelAnimationFrame(raf);
      el.remove();
    },
  };
}

export default {
  id: 'board',
  name: 'Message Board',
  create: () => makeBoard(),
};
