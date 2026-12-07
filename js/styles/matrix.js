// Style 2 — "Dot Matrix": 5x7 LED digits (HD44780 character set, slashed zero)
// with dim unlit cells, a glowing bloom on lit dots and a small AM/PM label.
//
// Layout is in units of the dot pitch p, measured from the reference:
//   dot = 0.81p · digits at columns 0, 6, 18, 24 · colon at column 14,
//   rows 1.2 and 5.2 · label pitch p/3, sitting 10 label-rows above the digits.

import { div, rgb, triplet, mix, shade, displayHours } from '../util.js';

const GLYPHS = {
  0: [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  1: [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  2: [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  3: [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  4: [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  5: [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  6: [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  7: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  8: [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  9: [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
};

const DIGIT_COLS = [0, 6, 18, 24];
const COLON_COL = 14;
const COLON_ROWS = [1.2, 5.2];
const DOT = 0.81;          // dot size / pitch
const LABEL_DOT = 0.78;    // label dot size / label pitch
const LABEL_ROWS_UP = 10;  // label top sits this many label pitches above the digits
const WIDTH = 28 + DOT;    // grid width in pitches
const HEIGHT = 6 + DOT;

const PALETTE = {
  day:   { lit: [255, 255, 255], glow: [255, 255, 255], unlit: [26, 26, 28], ga: 1 },
  night: { lit: [215, 22, 18],   glow: [255, 24, 12],   unlit: [30, 6, 6],    ga: 0.75 },
};

function cell(cls) {
  const c = div(`ch ${cls}`);
  const dots = [];
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      const d = div('dot');
      d.style.setProperty('--r', r);
      c.append(d);
      dots.push(d);
    }
  }
  c.set = (ch) => {
    const rows = GLYPHS[ch];
    dots.forEach((d, i) => d.classList.toggle('on', !!(rows[(i / 5) | 0] & (0x10 >> i % 5))));
  };
  return c;
}

export default {
  id: 'matrix',
  name: 'Dot Matrix',

  create() {
    const el = div('layer matrix');
    const mx = div('mx');
    el.append(mx);

    const digits = DIGIT_COLS.map(() => cell('digit'));
    digits.forEach((c) => mx.append(c));
    const colon = COLON_ROWS.map(() => div('dot on colon'));
    colon.forEach((d) => mx.append(d));
    const label = div('label');
    const letters = [cell('small'), cell('small')];
    letters.forEach((c) => label.append(c));
    mx.append(label);

    let shown = '';

    return {
      el,
      update(t) {
        const h = displayHours(t.h, t.hour24);
        const s = String(h).padStart(2, '0') + String(t.m).padStart(2, '0');
        if (s !== shown) {
          [...s].forEach((ch, i) => { if (ch !== shown[i]) digits[i].set(ch); });
          shown = s;
        }
        label.classList.toggle('hidden', t.hour24);
        if (!t.hour24) {
          letters[0].set(t.h < 12 ? 'A' : 'P');
          letters[1].set('M');
        }
      },

      layout(env) {
        const dpr = window.devicePixelRatio || 1;
        // Digits are centred on screen; the label hangs above them, so fit the upper half.
        const pFit = Math.min((env.box.w * 0.97) / WIDTH, env.box.h / 2 / (HEIGHT / 2 + LABEL_ROWS_UP / 3));
        // Snap everything to whole device pixels so every dot renders identically.
        const P = Math.max(4, Math.floor(pFit * dpr));
        const D = Math.round(P * DOT);
        const LP = Math.max(2, Math.round(P / 3));
        const LD = Math.max(1, Math.round(LP * LABEL_DOT));
        const px = (v) => `${v / dpr}px`;

        mx.style.setProperty('--d', px(D));
        mx.style.setProperty('--g', px(P - D));
        mx.style.left = px(Math.round((env.w / 2) * dpr - (28 * P + D) / 2));
        mx.style.top = px(Math.round((env.h / 2) * dpr - (6 * P + D) / 2));

        digits.forEach((c, i) => { c.style.left = px(DIGIT_COLS[i] * P); c.style.top = '0px'; });
        colon.forEach((d, i) => {
          d.style.left = px(COLON_COL * P);
          d.style.top = px(Math.round(COLON_ROWS[i] * P));
        });
        letters.forEach((c, i) => {
          c.style.setProperty('--d', px(LD));
          c.style.setProperty('--g', px(LP - LD));
          c.style.left = px(i * 6 * LP);
          c.style.top = px(-LABEL_ROWS_UP * LP);
        });
      },

      theme(n, level) {
        const D = PALETTE.day;
        const N = PALETTE.night;
        const k = 1 - n + n * level;
        el.style.setProperty('--lit', rgb(shade(D.lit, N.lit, n, level)));
        el.style.setProperty('--unlit', rgb(shade(D.unlit, N.unlit, n, level)));
        el.style.setProperty('--glow', triplet(mix(D.glow, N.glow, n)));
        el.style.setProperty('--ga', ((D.ga + (N.ga - D.ga) * n) * k).toFixed(3));
      },

      destroy() {
        el.remove();
      },
    };
  },
};
