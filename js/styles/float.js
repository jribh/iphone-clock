// Style 1 — "Float": heavy rounded numerals in pink / lavender / purple
// with grey colon dots that blend where they overlap a digit.
//
// All geometry below was measured from the reference image and is
// expressed in units of H (the ink height of a digit), so the layout
// holds at any screen size. Glyphs are positioned by their *ink* bounds
// (canvas text metrics), not by font advance widths, which is what lets
// the digits interlock and overlap exactly like the reference.

import { svg, rgb, shade, displayHours } from '../util.js';

const STACK = 'ui-rounded, "SF Pro Rounded", "Nunito Clock", "Arial Rounded MT Bold", system-ui, sans-serif';
const WEIGHT = 900;
const REF = 100; // font size the layout is computed at (then scaled)

const GAP = { dc: -0.01, cd: -0.11, dd: -0.12 };     // ink-to-ink gaps: digit→colon, colon→digit, digit→digit
const DOT = { d: 0.248, y1: 0.26, y2: 0.715 };       // colon dot diameter and centre heights (from digit top)
const ROT = { h1: -2.5, h2: 1.5, m1: -4.4, m2: 5 };  // resting tilt per position, degrees
const FILL = 0.70;                                    // digit height as a share of screen height (width permitting)

// Night: pure deep reds (no green, so nothing reads orange on OLED), varied only in depth.
const PALETTE = {
  day:   { h1: [169, 48, 169], h2: [225, 107, 181], m1: [170, 144, 254], m2: [169, 48, 169], colon: [138, 138, 138] },
  night: { h1: [105, 0, 14],   h2: [150, 0, 20],    m1: [180, 0, 16],    m2: [105, 0, 14],   colon: [70, 0, 8] },
};

const ORDER = ['h1', 'h2', 'colon', 'm1', 'm2'];
const live = new Set();
let metrics = null;
let precise = null; // ink bounds measured from rasterised glyphs, when canvas text can't be trusted

// Fallback ink measurement: render each digit in an SVG image (system fonts such as
// ui-rounded work there), draw it to a canvas and scan the pixels for its bounds.
async function measureByRaster() {
  const S = 2 * REF;
  const ox = S / 2;
  const oy = S * 1.5;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const family = STACK.replace(/"/g, "'");
  const out = {};
  for (const ch of '0123456789') {
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${S * 2}" height="${S * 2}"><text x="${ox}" y="${oy}" font-size="${S}" font-weight="${WEIGHT}" style="font-family:${family}">${ch}</text></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}`;
    await img.decode();
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (data[(y * c.width + x) * 4 + 3] > 24) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) throw new Error('blank glyph');
    const k = REF / S;
    out[ch] = { l: (x0 - ox) * k, r: (x1 + 1 - ox) * k, a: (oy - y0) * k, d: (y1 + 1 - oy) * k };
  }
  return out;
}

function measure() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${WEIGHT} ${REF}px ${STACK}`;
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font:${WEIGHT} ${REF}px ${STACK}`;
  document.body.append(probe);

  const m = {};
  let canvasAgrees = true;
  for (const ch of '0123456789') {
    probe.textContent = ch;
    const w = probe.getBoundingClientRect().width;
    const t = ctx.measureText(ch);
    if (!(t.actualBoundingBoxAscent > 0) || Math.abs(t.width - w) > REF * 0.02) canvasAgrees = false;
    m[ch] = { w, l: -t.actualBoundingBoxLeft, r: t.actualBoundingBoxRight, a: t.actualBoundingBoxAscent, d: t.actualBoundingBoxDescent };
  }
  probe.remove();

  if (new URLSearchParams(location.search).has('raster')) canvasAgrees = false; // test hook
  if (!canvasAgrees) {
    // The canvas picked a different font than the page. Use rasterised ink bounds if we
    // have them; until then, approximate from advance widths and measure in the background.
    if (precise) for (const ch in m) Object.assign(m[ch], precise[ch]);
    else {
      for (const ch in m) Object.assign(m[ch], { l: m[ch].w * 0.07, r: m[ch].w * 0.93, a: REF * 0.71, d: REF * 0.012 });
      if (precise === null) {
        precise = false; // in flight
        measureByRaster()
          .then((p) => {
            precise = p;
            metrics = null;
            live.forEach((inst) => inst.relayout());
          })
          .catch(() => {});
      }
    }
  }
  m.A = m['0'].a;
  m.H = m['0'].a + m['0'].d;
  return m;
}

if (document.fonts) {
  document.fonts.addEventListener?.('loadingdone', () => {
    metrics = null;
    live.forEach((inst) => inst.relayout());
  });
}

function digitsFor(t) {
  const h = displayHours(t.h, t.hour24);
  const hs = t.hour24 ? String(h).padStart(2, '0') : String(h);
  const ms = String(t.m).padStart(2, '0');
  const out = { h2: hs[hs.length - 1], m1: ms[0], m2: ms[1] };
  if (hs.length === 2) out.h1 = hs[0];
  return out;
}

export default {
  id: 'float',
  name: 'Float',

  create() {
    const el = document.createElement('div');
    el.className = 'layer float';
    const root = svg('svg', { 'aria-hidden': 'true' });
    const world = svg('g', { class: 'world' });
    root.append(world);
    el.append(root);

    const colon = svg('g', { class: 'slot colon instant' });
    const dots = [svg('circle'), svg('circle')];
    colon.append(...dots);
    world.append(colon);

    const slots = {}; // name -> { g, ch, glyph, alive }
    let env = null;
    let time = null;
    let placed = false;

    function setGlyph(slot, ch, delay = 0) {
      if (slot.glyph) {
        const old = slot.glyph;
        old.firstChild.classList.add('out');
        setTimeout(() => old.remove(), 450);
      }
      const g = svg('g', { class: 'glyph' });
      const pop = svg('g', { class: 'pop in' });
      if (delay) pop.style.animationDelay = `${delay}ms`;
      const text = svg('text', { 'font-size': REF });
      text.textContent = ch;
      pop.append(text);
      g.append(pop);
      slot.g.append(g);
      slot.glyph = g;
      slot.ch = ch;
    }

    function relayout() {
      if (!env || !time) return;
      metrics ||= measure();
      const M = metrics;
      const H = M.H;

      // 1. Walk the ink boxes left to right (REF units, baseline at y = 0).
      let x = 0;
      let prev = null;
      const pen = {};
      for (const k of ORDER) {
        if (k !== 'colon' && !slots[k]?.alive) continue;
        if (prev) x += H * (k === 'colon' ? GAP.dc : prev === 'colon' ? GAP.cd : GAP.dd);
        if (k === 'colon') {
          pen.colon = x;
          x += DOT.d * H;
        } else {
          const g = M[slots[k].ch];
          pen[k] = x - g.l;
          x = pen[k] + g.r;
        }
        prev = k;
      }
      const W = x;

      // 2. Place each glyph and rotate it about its own ink centre.
      for (const k in slots) {
        const s = slots[k];
        if (!s.alive) continue;
        const g = M[s.ch];
        const cx = (g.l + g.r) / 2;
        const cy = (g.d - g.a) / 2;
        s.g.style.transform = `translate(${pen[k]}px, 0px)`;
        s.glyph.setAttribute('transform', `translate(${cx} ${cy}) rotate(${ROT[k]})`);
        const text = s.glyph.querySelector('text');
        text.setAttribute('x', -cx);
        text.setAttribute('y', -cy);
      }
      colon.style.transform = `translate(${pen.colon}px, 0px)`;
      const r = (DOT.d * H) / 2;
      dots.forEach((c, i) => {
        c.setAttribute('cx', r);
        c.setAttribute('cy', -M.A + (i ? DOT.y2 : DOT.y1) * H);
        c.setAttribute('r', r);
      });

      // 3. Fit to the screen, centred.
      const s = Math.min((env.h * FILL) / H, (env.box.h * 0.92) / H, (env.box.w * 0.96) / W);
      const tx = env.w / 2 - (W / 2) * s;
      const ty = env.h / 2 - (H / 2 - M.A) * s;
      world.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;

      // Newly created slots jump straight to their spot; after that, moves animate.
      if (el.isConnected) {
        world.getBoundingClientRect(); // flush styles so the jump is committed
        for (const k in slots) slots[k].g.classList.remove('instant');
        colon.classList.remove('instant');
        if (!placed) {
          placed = true;
          world.classList.add('ready');
        }
      }
    }

    const inst = {
      el,
      relayout,
      update(t) {
        const firstPaint = !time;
        time = t;
        const want = digitsFor(t);
        let i = 0;
        for (const k of ['h1', 'h2', 'm1', 'm2']) {
          const ch = want[k];
          let s = slots[k];
          if (ch && !s?.alive) {
            if (s) s.g.remove();
            s = slots[k] = { g: svg('g', { class: `slot s-${k} instant` }), alive: true, glyph: null, ch: null };
            const next = ORDER.slice(ORDER.indexOf(k) + 1).map((n) => (n === 'colon' ? colon : slots[n]?.g)).find((g) => g?.isConnected);
            world.insertBefore(s.g, next || null);
          }
          if (ch && s.ch !== ch) setGlyph(s, ch, firstPaint ? 90 * i : 0);
          if (!ch && s?.alive) {
            s.alive = false;
            s.glyph?.firstChild.classList.add('out');
            const gone = s.g;
            setTimeout(() => gone.remove(), 450);
          }
          i++;
        }
        relayout();
      },
      layout(e) {
        env = e;
        relayout();
      },
      theme(n, level) {
        for (const k in PALETTE.day) el.style.setProperty(`--${k}`, rgb(shade(PALETTE.day[k], PALETTE.night[k], n, level)));
      },
      destroy() {
        live.delete(inst);
        el.remove();
      },
    };
    live.add(inst);
    return inst;
  },
};
