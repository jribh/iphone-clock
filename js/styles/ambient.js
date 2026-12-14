// Style 4 — "Ambient": the Message Board, aware of the room around it (see sensors.js).
//
//  · Sound lights the screen edges: low sounds glow warm from the bottom, high sounds
//    cool from the top, the middle of the spectrum from the sides. Silence is pure black.
//  · Walk away and the board dims; come back and it greets you (and says how long
//    you were gone). Lights off turns the night palette on (handled in app.js).
//  · Knock twice on the desk for a new message. Pick the phone up and it notices.
//
// Debug: ?glow=low,mid,high (0–1) holds the edge glow still; ?event=back|lightsOff|
// lightsOn|lifted|longSit|knock fakes a sensor event; ?away=1 shows the dimmed board.

import { makeBoard } from './board.js';
import { senses } from '../sensors.js';
import { div, shade, triplet } from '../util.js';
import { fmtDur, slotOf } from '../messages.js';

const qs = new URLSearchParams(location.search);
// How long a sensor event steers the message, in minutes (never past the current slot).
const LIFE = { back: 20, lightsOff: 20, lightsOn: 15, lifted: 3, longSit: 15, knock: 1e9 };
const AWAY_DIM = 0.3;
const RES = 0.5;      // the edge glow is drawn at half resolution: it's all soft gradients
const MAX_A = 0.75;   // brightest the glow gets (alpha)

const PALETTE = {
  day: { low: [255, 136, 96], mid: [200, 168, 255], high: [124, 164, 255] },
  night: [255, 0, 16], // red sub-pixels only, like the rest of the night palette
};

export default {
  id: 'ambient',
  name: 'Ambient',

  create() {
    const el = div('layer ambient');
    const edge = document.createElement('canvas');
    edge.className = 'edge';
    const ctx = edge.getContext('2d');
    let event = null;
    let lastDate = null; // the time the board was last given (debug ?time= aware)

    function sense(d) {
      const flags = [];
      const tokens = {};
      const any = senses.want.cam || senses.want.mic || senses.want.motion;
      if (!any && !qs.has('event')) flags.push('nosenses');
      if (senses.lively) flags.push('lively');
      if (senses.want.cam && senses.dark) flags.push('roomDark');
      let ev = null;
      if (event && Date.now() < event.until && event.slot === slotOf(d).key) {
        ev = { type: event.type, key: event.key };
        flags.push(...event.flags);
        Object.assign(tokens, event.tokens);
      }
      return { flags, tokens, event: ev };
    }

    const board = makeBoard({ fill: 0.9, store: 'aod-clock/ambient', senses: sense });
    el.append(edge, board.el);

    /* ---------- sensor events ---------- */

    function onEvent(e) {
      const { type, minutes = 0, overnight = false } = e.detail;
      const at = Date.now();
      const tokens = {};
      const flags = [];
      if (type === 'back') {
        tokens.away = fmtDur(minutes);
        if (overnight) flags.push('overnight');
        pulse(1);
      }
      if (type === 'longSit') tokens.sat = fmtDur(minutes);
      if (type === 'knock') {
        flags.push('knock');
        pulse(0.7);
      }
      event = { type, key: `${type}@${at}`, until: at + LIFE[type] * 60e3, slot: slotOf(lastDate || new Date()).key, tokens, flags };
      board.refresh();
    }

    function onChange() {
      const away = qs.get('away') === '1' || (senses.want.cam && !senses.present);
      board.el.style.opacity = away ? String(AWAY_DIM) : '';
      edge.style.opacity = away ? String(AWAY_DIM) : '';
    }

    /* ---------- edge glow ---------- */

    const lv = { low: 0, mid: 0, high: 0 };
    let col = PALETTE.day;
    let pulseV = 0;
    let pulseAt = 0;
    let raf = 0;
    const still = qs.get('glow')?.split(',').map(Number);

    function pulse(v) {
      pulseV = v;
      pulseAt = performance.now();
      kick();
    }

    function kick() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function frame(t) {
      raf = 0;
      const s = still ? { low: still[0], mid: still[1], high: still[2] } : senses.listening ? senses.sound : null;
      let live = false;
      for (const k of ['low', 'mid', 'high']) {
        const target = s ? s[k] || 0 : 0;
        // Fast attack, slow release: it swells with a sound and lingers after it.
        lv[k] += (target - lv[k]) * (still ? 1 : target > lv[k] ? 0.3 : 0.06);
        if (lv[k] > 0.003) live = true;
      }
      const p = pulseV * Math.exp(-(t - pulseAt) / 900);
      if (p > 0.003) live = true;
      draw(p);
      if (!still && (live || senses.listening)) raf = requestAnimationFrame(frame);
    }

    function blob(cx, cy, rx, ry, c, a) {
      if (a < 0.004 || rx < 1 || ry < 1) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      const rgb = triplet(c);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(0.22, `rgba(${rgb},${a * 0.55})`);
      g.addColorStop(0.55, `rgba(${rgb},${a * 0.16})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    function draw(p) {
      const W = edge.width;
      const H = edge.height;
      ctx.clearRect(0, 0, W, H);
      if (!W || !H) return;
      ctx.globalCompositeOperation = 'lighter';
      const reach = Math.min(W, H) * 0.3;
      const a = (v) => MAX_A * v ** 1.4;
      // Each glow is a soft ellipse centred on the edge, fading before the corners.
      blob(W / 2, H, W * 0.58, reach * (0.5 + 0.5 * lv.low), col.low, a(lv.low) + p * 0.4);
      blob(W / 2, 0, W * 0.58, reach * (0.5 + 0.5 * lv.high), col.high, a(lv.high) + p * 0.4);
      for (const x of [0, W]) blob(x, H / 2, reach * (0.45 + 0.45 * lv.mid), H * 0.62, col.mid, a(lv.mid) + p * 0.3);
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
        lastDate = t.date;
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
        senses.removeEventListener('event', onEvent);
        senses.removeEventListener('change', onChange);
        senses.removeEventListener('listen', kick);
        senses.stop();
        cancelAnimationFrame(raf);
        board.destroy();
        el.remove();
      },
    };
  },
};
