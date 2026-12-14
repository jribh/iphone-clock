// Style 4 — "Ambient": the Message Board, aware of the room around it (see sensors.js).
//
//  · Sound lights all four screen edges: every edge follows the overall level, and each
//    leans into its own band (low sounds warm along the bottom, high sounds cool along
//    the top, the middle of the spectrum on the sides). Beats and claps flash the frame.
//    Silence is pure black.
//  · The message answers the room straight away: pick the phone up, wave, give it a
//    thumbs up, walk off, come back, switch the lights off, knock twice on the desk.
//    The screen's brightness is never changed by the sensors.
//  · With nothing happening, a fresh message every 20 minutes while you're there.
//
// Debug: ?glow=low,mid,high (0–1) holds the edge glow still; ?event=<type> fakes a
// sensor event (back, left, lightsOff, lightsOn, lifted, putDown, longSit, bang,
// company, leanIn, lively, knock, wave, palm, thumbsUp, thumbsDown, peace, rock,
// pointUp, fist).

import { makeBoard } from './board.js';
import { senses } from '../sensors.js';
import { div, shade, triplet } from '../util.js';
import { fmtDur, TEMPLATES } from '../messages.js';

const qs = new URLSearchParams(location.search);
const MIN = 60e3;
// How long a sensor event steers the message. `left` lasts until you're back, `lifted`
// until the phone is put down (or 10 minutes, if that's missed).
const GESTURE = 2 * MIN;
const LIFE = {
  back: 15 * MIN, left: Infinity, lightsOff: 10 * MIN, lightsOn: 8 * MIN,
  lifted: 10 * MIN, putDown: 3 * MIN, longSit: 10 * MIN, bang: 3 * MIN,
  company: 10 * MIN, leanIn: 2 * MIN, lively: 10 * MIN,
  wave: GESTURE, palm: GESTURE, thumbsUp: GESTURE, thumbsDown: GESTURE,
  peace: GESTURE, rock: GESTURE, pointUp: GESTURE, fist: GESTURE,
};
const ANSWERED = new Set(TEMPLATES.filter((t) => t.e).map((t) => t.e)); // events with lines of their own
const ROUND = 20 * MIN;  // a fresh message this often while nothing else happens
const SIT_AFTER = 20;    // minutes at the desk before the board mentions it

const RES = 0.25;        // the edge glow is drawn at quarter resolution: it's all soft gradients
const MAX_A = 0.5;       // brightest the glow gets (alpha): a hint, not a light show
const GLOW_MS = 50;      // ~20 fps while there's sound; idle checks are slower
const IDLE_MS = 250;

const PALETTE = {
  day: { low: [255, 128, 84], mid: [196, 150, 255], high: [110, 160, 255] },
  night: [255, 0, 16], // red sub-pixels only, like the rest of the night palette
};
// Each edge: which band it leans into, and where its glow pools along the edge.
const EDGES = [
  { side: 'bottom', band: 'low', spots: [0.18, 0.5, 0.82] },
  { side: 'top', band: 'high', spots: [0.2, 0.5, 0.8] },
  { side: 'left', band: 'mid', spots: [0.3, 0.7] },
  { side: 'right', band: 'mid', spots: [0.3, 0.7] },
];

export default {
  id: 'ambient',
  name: 'Ambient',

  create() {
    const el = div('layer ambient');
    const edge = document.createElement('canvas');
    edge.className = 'edge';
    const ctx = edge.getContext('2d');
    let event = null;      // { type, key, until, flags, tokens }
    let nonce = 0;         // bumped by a knock: a new round right away
    let knockRound = null; // the round a knock asked for (its lines answer the knock)
    let bright = false;

    const roundNow = () => `${Math.floor(Date.now() / ROUND)}.${nonce}`;

    function sense() {
      const flags = [];
      const tokens = {};
      const cam = senses.want.cam;
      if (!cam && !senses.want.mic && !senses.want.motion && !qs.has('event')) flags.push('nosenses');
      if (senses.lively) flags.push('lively');
      if (senses.quietRoom) flags.push('quietRoom');
      if (cam && senses.dark) flags.push('roomDark');
      if (cam && senses.light != null) {
        bright = senses.light > (bright ? 0.3 : 0.4); // with a little hysteresis
        if (bright && !senses.dark) flags.push('roomBright');
      }
      if (cam && senses.faces >= 2) flags.push('company');
      if (cam && senses.present && senses.satMinutes >= SIT_AFTER) {
        flags.push('sitting');
        tokens.sat = fmtDur(senses.satMinutes);
      }
      const round = roundNow();
      if (round === knockRound) flags.push('knock');
      if (event && Date.now() >= event.until) event = null;
      let ev = null;
      if (event) {
        ev = { type: event.type, key: event.key };
        flags.push(...event.flags);
        Object.assign(tokens, event.tokens);
      }
      return { flags, tokens, event: ev, round };
    }

    const board = makeBoard({ fill: 0.94, store: 'aod-clock/ambient', senses: sense });
    el.append(edge, board.el);

    /* ---------- sensor events ---------- */

    function onEvent(e) {
      const { type, minutes = 0, overnight = false } = e.detail;
      const at = Date.now();
      if (type === 'knock') {
        nonce++;
        knockRound = roundNow();
        pulse(0.8);
      } else if (type === 'return') {
        if (event?.type === 'left') event = null; // only popped out: just carry on
      } else if (ANSWERED.has(type)) {
        const tokens = {};
        const flags = [];
        if (type === 'back') {
          tokens.away = fmtDur(minutes);
          if (overnight) flags.push('overnight');
        }
        if (type === 'longSit') tokens.sat = fmtDur(minutes);
        event = { type, key: `${type}@${at}`, until: at + (LIFE[type] ?? 5 * MIN), tokens, flags };
        if (type === 'back' || type === 'wave' || type === 'palm') pulse(1);
        else if (LIFE[type] === GESTURE) pulse(0.6);
      } else if (type === 'putDown' && event?.type === 'lifted') {
        event = null;
      }
      onChange();
      board.refresh();
    }

    function onChange() {}

    // Catches events running out, new rounds and the room changing (all cheap: the
    // board only re-picks when the situation actually changed).
    const poll = setInterval(() => board.refresh(), 2000);

    /* ---------- edge glow ---------- */

    const lv = { low: 0, mid: 0, high: 0, level: 0 };
    let flash = 0;
    let col = PALETTE.day;
    let pulseV = 0;
    let pulseAt = 0;
    let raf = 0;       // a pending timer (the glow runs at a modest frame rate)
    let drawn = false; // anything on the edge canvas right now
    const still = qs.get('glow')?.split(',').map(Number);

    function pulse(v) {
      pulseV = v;
      pulseAt = performance.now();
      kick();
    }

    function kick() {
      if (!raf) raf = setTimeout(() => frame(performance.now()), 0);
    }

    function frame(t) {
      clearTimeout(raf);
      raf = 0;
      let s = null;
      if (still) s = { low: still[0], mid: still[1], high: still[2], level: Math.max(...still), hit: 0 };
      else if (senses.listening) s = senses.sound;
      let live = false;
      for (const k of ['low', 'mid', 'high', 'level']) {
        const target = s ? s[k] || 0 : 0;
        // Fast attack, gentle release: it swells with a sound and lingers just after it.
        lv[k] += (target - lv[k]) * (still ? 1 : target > lv[k] ? 0.3 : 0.1);
        if (lv[k] > 0.003) live = true;
      }
      flash = Math.max(flash * 0.8, (s?.hit || 0) * 0.5);
      const p = pulseV * Math.exp(-(t - pulseAt) / 1100);
      if (flash > 0.003 || p > 0.003) live = true;
      // Nothing to show and nothing shown: skip the drawing entirely.
      if (live || drawn) draw(t, p);
      drawn = live;
      if (!still && (live || senses.listening)) raf = setTimeout(() => frame(performance.now()), live ? GLOW_MS : IDLE_MS);
    }

    // A soft elliptical pool of light, centred on a point of the edge.
    function blob(cx, cy, rx, ry, rgb, a) {
      if (a < 0.004 || rx < 1 || ry < 1) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(0.25, `rgba(${rgb},${a * 0.55})`);
      g.addColorStop(0.6, `rgba(${rgb},${a * 0.15})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    function draw(t, p) {
      const W = edge.width;
      const H = edge.height;
      ctx.clearRect(0, 0, W, H);
      if (!W || !H) return;
      ctx.globalCompositeOperation = 'lighter';
      const reach = Math.min(W, H) * 0.26;
      EDGES.forEach(({ side, band, spots }, n) => {
        const v = Math.min(1, 0.4 * lv.level + 0.6 * lv[band] + 0.4 * flash + 0.5 * p);
        if (v < 0.004) return;
        const a = MAX_A * v ** 1.3; // quiet sounds stay faint
        const rgb = triplet(col[band]);
        const across = side === 'top' || side === 'bottom';
        const len = across ? W : H;
        const depth = reach * (0.3 + 0.7 * v);
        // A thin sheen along the whole edge, so the frame reads as one piece…
        const [x0, y0, x1, y1] = {
          bottom: [0, H, 0, H - depth * 0.6],
          top: [0, 0, 0, depth * 0.6],
          left: [0, 0, depth * 0.6, 0],
          right: [W, 0, W - depth * 0.6, 0],
        }[side];
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(${rgb},${a * 0.55})`);
        g.addColorStop(0.4, `rgba(${rgb},${a * 0.16})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // …and pools of light that drift slowly along it.
        spots.forEach((f, i) => {
          const drift = Math.sin(t / 4000 + n * 1.7 + i * 2.3) * 0.04;
          const along = (f + drift) * len;
          const r = len * (across ? 0.22 : 0.34);
          const [cx, cy] = { bottom: [along, H], top: [along, 0], left: [0, along], right: [W, along] }[side];
          blob(cx, cy, across ? r : depth, across ? depth : r, rgb, a);
        });
      });
    }

    /* ---------- wiring ---------- */

    senses.addEventListener('event', onEvent);
    senses.addEventListener('change', onChange);
    senses.addEventListener('listen', kick);
    senses.start();
    onChange();
    if (qs.has('event')) {
      setTimeout(() => onEvent({ detail: { type: qs.get('event'), minutes: 47, overnight: false } }), 0);
    }

    return {
      el,
      update(t) {
        board.update(t);
      },
      layout(env) {
        edge.width = Math.round(env.w * RES);
        edge.height = Math.round(env.h * RES);
        board.layout(env);
        if (still) frame(performance.now());
      },
      theme(n, level) {
        board.theme(n, level);
        col = {
          low: shade(PALETTE.day.low, PALETTE.night, n, level),
          mid: shade(PALETTE.day.mid, PALETTE.night, n, level),
          high: shade(PALETTE.day.high, PALETTE.night, n, level),
        };
        if (still) frame(performance.now());
      },
      destroy() {
        clearInterval(poll);
        senses.removeEventListener('event', onEvent);
        senses.removeEventListener('change', onChange);
        senses.removeEventListener('listen', kick);
        senses.stop();
        clearTimeout(raf);
        board.destroy();
        el.remove();
      },
    };
  },
};
