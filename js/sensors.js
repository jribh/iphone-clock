// Senses for the Ambient board: what a web page on an iPhone is allowed to know about
// the room it sits in.
//
//   camera  → light level (lights off / on) and presence (is anyone at the desk?)
//   mic     → how much sound there is, split into low / mid / high bands (edge glow)
//   motion  → knocks on the desk, someone typing nearby, the phone being picked up
//
// iOS gives web apps no ambient-light sensor, proximity sensor or battery info, so the
// front camera stands in for the light sensor.
//
// Nothing runs continuously. The camera opens for ~2.5 s at a time and the mic for ~5 s,
// on a schedule that adapts to what is going on: checks are more frequent while you're
// away (to greet you quickly) and when something just changed (to confirm it), and
// cheap signals (a sound, a knock) can trigger an early camera check. The mic stays open
// only while there is sound worth visualising. Frames and audio never leave the phone:
// each frame is reduced to 48×36 brightness values and thrown away.

import { SLEEP, WAKE } from './messages.js';

const now = () => Date.now();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Camera
const FW = 48, FH = 36;            // analysed frame size
const SETTLE = 1100;               // let auto-exposure settle before measuring
const FRAMES = 9, FRAME_GAP = 220; // a ~2 s burst
const DARK_IN = 0.075, DARK_OUT = 0.15; // mean luma (0–1), with hysteresis
const AWAY_AFTER = 8 * 60e3;       // no sign of anyone for this long → away
const BACK_AFTER = 12 * 60e3;      // away at least this long → "welcome back"
const LONG_SIT = 2 * 3600e3;
// Mic
const SAMPLE = 5000;               // a listening sample
const ACTIVE = 0.16;               // band level that counts as "something's going on"
const LIVE_HOLD = 40e3;            // stay open this long after the last sound
const LIVELY_AFTER = 60e3;         // sound for this long → the room is "lively"
// Motion
const KNOCK = 0.45;                // m/s², a knock reaching the phone through the desk
const FIDGET = 0.12;               // m/s², typing / leaning on the desk

class Senses extends EventTarget {
  constructor() {
    super();
    this.want = { cam: false, mic: false, motion: false }; // the user's switches
    this.blocked = { cam: false, mic: false, motion: false };
    this.running = false;
    this.timers = {};
    this.lastCam = 0;
    // light
    this.light = null;   // mean luma of the last check
    this.dark = null;    // room dark? (null until known)
    this.darkAt = 0;
    this.confirm = null; // 'dark' | 'light' while a change awaits a second look
    // presence
    this.present = true;
    this.lastSeen = now();
    this.leftAt = 0;
    this.sessionStart = now();
    this.lastLongSit = 0;
    // sound
    this.sound = { low: 0, mid: 0, high: 0, level: 0 };
    this.listening = false;
    this.liveSince = 0;
    this.livelyUntil = 0;
    this.floor = null;   // per-band noise floor in dB
    // motion
    this.peaks = [];
    this.fidgets = [];
    this.grav = null;
    this.still = 0;
    this.liftFrom = 0;
    this.lastLift = 0;
  }

  /* ---------- lifecycle ---------- */

  configure(want) {
    Object.assign(this.want, want || {});
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.present = true; // you just opened this face, so you're here
    this.lastSeen = now();
    this.sessionStart = now();
    if (this.want.motion) this.motionOn();
    this.plan('cam', 1500);
    this.plan('mic', 2500);
    this.tick = setInterval(() => this.housekeeping(), 30e3);
  }

  stop() {
    this.running = false;
    Object.values(this.timers).forEach(clearTimeout);
    this.timers = {};
    clearInterval(this.tick);
    this.micClose();
    this.motionOff();
  }

  pause() { // page hidden: iOS stops capture anyway
    if (!this.running) return;
    Object.values(this.timers).forEach(clearTimeout);
    this.timers = {};
    this.micClose();
  }

  resume() {
    if (!this.running) return;
    this.plan('cam', 800);
    this.plan('mic', 1500);
  }

  /** Turn a sense on or off. Call from a tap: iOS asks for permission then. */
  async toggle(kind, on) {
    this.want[kind] = on;
    this.blocked[kind] = false;
    this.emit('change');
    if (!on) {
      if (kind === 'mic') this.micClose();
      if (kind === 'motion') this.motionOff();
      if (kind === 'cam') { this.dark = null; this.confirm = null; }
      this.emit('change');
      return;
    }
    if (kind === 'motion') {
      try {
        if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
          const r = await DeviceMotionEvent.requestPermission();
          if (r !== 'granted') throw new Error('denied');
        }
        if (this.running) this.motionOn();
      } catch {
        this.refuse('motion');
      }
    } else if (kind === 'mic') {
      this.audioUnlock();
      if (this.running) this.micSample();
    } else if (kind === 'cam') {
      if (this.running) this.camCheck();
    }
  }

  /** Any tap: someone's here, and a gesture lets iOS start audio / motion. */
  touch() {
    if (!this.running) return; // other faces: leave the sensors alone
    this.seen();
    this.audioUnlock();
    if (this.want.motion && !this.motionLive && this.running && typeof DeviceMotionEvent !== 'undefined') {
      if (DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().then((r) => r === 'granted' && this.motionOn()).catch(() => {});
      else this.motionOn();
    }
  }

  refuse(kind) {
    this.want[kind] = false;
    this.blocked[kind] = true;
    this.emit('change');
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  plan(kind, ms) {
    clearTimeout(this.timers[kind]);
    if (!this.running) return;
    this.timers[kind] = setTimeout(() => (kind === 'cam' ? this.camCheck() : this.micSample()), ms);
  }

  housekeeping() {
    const t = now();
    if (this.want.cam && this.present && t - this.lastSeen > AWAY_AFTER + 2 * 60e3) this.gone();
    if (this.present && t - this.sessionStart >= LONG_SIT && t - this.lastLongSit >= LONG_SIT) {
      this.lastLongSit = t;
      this.emit('event', { type: 'longSit', minutes: (t - this.sessionStart) / 60e3 });
    }
  }

  /* ---------- presence ---------- */

  seen() {
    const t = now();
    if (!this.present) {
      const away = t - this.leftAt;
      this.present = true;
      this.sessionStart = t;
      this.lastLongSit = 0;
      if (away >= BACK_AFTER) {
        const h = new Date(this.leftAt).getHours();
        const overnight = away >= 4 * 3600e3 && (h >= 21 || h < 6);
        this.emit('event', { type: 'back', minutes: away / 60e3, overnight });
      }
      this.emit('change');
    }
    this.lastSeen = t;
  }

  gone() {
    if (!this.present) return;
    this.present = false;
    this.leftAt = this.lastSeen;
    this.emit('change');
  }

  /** Something cheap noticed activity: take a look soon, if we think nobody's here. */
  poke() {
    if (!this.want.cam || this.present || this.camBusy) return;
    if (now() - this.lastCam > 15e3) this.plan('cam', 0);
  }

  /* ---------- camera ---------- */

  async camCheck() {
    if (!this.running || !this.want.cam || this.camBusy || document.visibilityState !== 'visible') {
      if (this.running && this.want.cam) this.plan('cam', 30e3);
      return;
    }
    this.camBusy = true;
    this.lastCam = now();
    let stream = null;
    let result = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } },
        audio: false,
      });
      result = await this.measure(stream);
    } catch (e) {
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError' || !navigator.mediaDevices) this.refuse('cam');
    } finally {
      stream?.getTracks().forEach((tr) => tr.stop());
      if (this.video) this.video.srcObject = null;
      this.camBusy = false;
    }
    if (result) this.digest(result);
    this.plan('cam', this.camDelay());
  }

  /** Sleeping hours (1:00–9:30) in a dark room: check in rarely. */
  get asleep() {
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    return h >= SLEEP && h < WAKE && this.dark === true;
  }

  camDelay() {
    const t = now();
    if (this.confirm) return 20e3;                     // double-check a change in the light
    if (!this.present) {
      if (this.asleep) return 180e3;
      return t - this.leftAt < 30 * 60e3 ? 40e3 : 90e3; // watch for your return
    }
    if (t - this.lastSeen > 4 * 60e3) return 60e3;    // quiet lately: might be leaving
    return 120e3;
  }

  async measure(stream) {
    if (!this.video) {
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('aria-hidden', 'true');
      // iOS only decodes frames for a video that's in the document.
      v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
      document.body.append(v);
      this.video = v;
      const c = document.createElement('canvas');
      c.width = FW * 2;
      c.height = FH * 2;
      this.cv = c;
      this.cx = c.getContext('2d', { willReadFrequently: true });
    }
    const v = this.video;
    v.srcObject = stream;
    await v.play();
    await wait(SETTLE);
    const frames = [];
    for (let i = 0; i < FRAMES && this.running; i++) {
      if (i) await wait(FRAME_GAP);
      frames.push(this.grab());
    }
    if (frames.length < 3) return null;
    // Mean brightness: the camera's auto-exposure flattens most of the range, but a
    // dark room still reads clearly darker (it runs out of exposure).
    const luma = frames.reduce((a, f) => a + f.mean, 0) / frames.length;
    // Motion: pixels that change between frames, after removing global brightness
    // shifts (exposure tweaks, the screen's own glow on your face).
    let moving = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1];
      const b = frames[i];
      const off = b.mean - a.mean;
      const thr = 0.05 + 0.04 * (1 - Math.min(1, luma * 4)); // darker = noisier sensor
      let n = 0;
      for (let p = 0; p < a.px.length; p++) if (Math.abs(b.px[p] - a.px[p] - off) > thr) n++;
      if (n / a.px.length > 0.006) moving++;
    }
    return { luma, motion: moving >= 2 };
  }

  grab() {
    const { cx, video: v } = this;
    cx.drawImage(v, 0, 0, FW * 2, FH * 2);
    const d = cx.getImageData(0, 0, FW * 2, FH * 2).data;
    const px = new Float32Array(FW * FH);
    let sum = 0;
    // 2×2 box average: smooths sensor noise.
    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        let s = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const i = ((y * 2 + dy) * FW * 2 + x * 2 + dx) * 4;
          s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        }
        const l = s / (4 * 255);
        px[y * FW + x] = l;
        sum += l;
      }
    }
    return { px, mean: sum / px.length };
  }

  digest({ luma, motion }) {
    this.light = luma;
    if (motion) this.seen();
    else if (this.present && now() - this.lastSeen > AWAY_AFTER) this.gone();

    const want = luma < DARK_IN ? true : luma > DARK_OUT ? false : this.dark;
    if (want === this.dark || want == null) {
      this.confirm = null;
    } else if (this.dark == null) {
      this.setDark(want, false); // first reading: no fanfare
    } else if (this.confirm === (want ? 'dark' : 'light')) {
      this.setDark(want, true);
    } else {
      this.confirm = want ? 'dark' : 'light';
    }
    this.emit('change');
  }

  setDark(dark, announce) {
    this.wasDark = this.dark === true;
    this.dark = dark;
    this.darkAt = now();
    this.confirm = null;
    if (announce) this.emit('event', { type: dark ? 'lightsOff' : 'lightsOn' });
  }

  /** 0 → 1 as the room goes dark, eased over 45 s (drives the night palette). */
  darkFactor() {
    if (!this.want.cam || this.dark == null) return 0;
    const k = clamp01((now() - this.darkAt) / 45e3);
    if (this.dark) return k;
    return this.wasDark ? 1 - k : 0;
  }

  /* ---------- microphone ---------- */

  audioUnlock() {
    if (!this.want.mic) return;
    try {
      this.ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state !== 'running' && this.listening) this.ac.resume().catch(() => {});
    } catch {}
  }

  micDelay() {
    if (!this.present) return this.asleep ? 300e3 : 120e3;
    if (this.asleep) return 180e3;
    return 20e3;
  }

  async micSample() {
    if (!this.running || !this.want.mic || this.listening || document.visibilityState !== 'visible') {
      if (this.running && this.want.mic && !this.listening) this.plan('mic', 30e3);
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      this.ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state !== 'running') await this.ac.resume().catch(() => {});
      this.src = this.ac.createMediaStreamSource(this.stream);
      this.an = this.ac.createAnalyser();
      this.an.fftSize = 2048;
      this.an.smoothingTimeConstant = 0.55;
      this.src.connect(this.an);
      this.bins = new Float32Array(this.an.frequencyBinCount);
    } catch (e) {
      this.micClose();
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError' || !navigator.mediaDevices) this.refuse('mic');
      else this.plan('mic', 60e3);
      return;
    }
    this.listening = true;
    this.liveSince = 0;
    this.sampleEnd = now() + SAMPLE;
    this.warmUntil = now() + 500; // the first frames after opening the mic are unreliable
    this.activeAt = 0;
    this.activeFor = 0;
    this.lastFrame = performance.now();
    this.emit('listen', true);
    const loop = () => {
      if (!this.listening) return;
      this.analyse();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  analyse() {
    const t = now();
    const pf = performance.now();
    const dt = Math.min(0.1, (pf - this.lastFrame) / 1000);
    this.lastFrame = pf;
    this.an.getFloatFrequencyData(this.bins);
    const hz = this.ac.sampleRate / this.an.fftSize;
    const band = (lo, hi) => {
      let p = 0;
      for (let i = Math.max(1, Math.floor(lo / hz)); i < Math.min(this.bins.length, Math.ceil(hi / hz)); i++) p += 10 ** (this.bins[i] / 10);
      return 10 * Math.log10(p + 1e-12);
    };
    const db = [band(40, 250), band(250, 2000), band(2000, 9000)];
    // Digital silence = the mic hasn't delivered audio yet. Never learn the floor from it.
    if (Math.max(...db) < -100) return this.afterSample(t);
    if (t < this.warmUntil) {
      // Warm-up: the analyser's smoothing is still ramping up. Note where it settles.
      this.settled = db;
      return;
    }
    if (this.settled) {
      // Start from the quieter of what this room sounded like last time and right now.
      this.floor = this.floor ? this.floor.map((f, i) => Math.min(f, this.settled[i])) : this.settled;
      this.settled = null;
    }
    const lv = db.map((v, i) => {
      // Noise floor: drops fast, creeps up over about a minute (so a fan or the AC
      // fades into the background, but music doesn't vanish between beats).
      const f = this.floor[i];
      const tau = v < f ? 0.2 : 60; // seconds
      this.floor[i] = f + (v - f) * (1 - Math.exp(-dt / tau));
      return clamp01((v - this.floor[i] - 6) / 36); // ~6 dB over the room's hum → 0, ~42 dB → 1
    });
    const level = Math.max(...lv);
    const was = this.sound.level;
    this.sound = { low: lv[0], mid: lv[1], high: lv[2], level };

    if (level > ACTIVE) {
      this.activeAt = t;
      this.activeFor += dt;
      if (!this.liveSince) this.liveSince = t;
    } else if (this.liveSince && t - this.activeAt > 8e3) {
      this.liveSince = 0;
    }
    if (this.liveSince && t - this.liveSince > LIVELY_AFTER) this.livelyUntil = t + 15 * 60e3;
    if (was < 0.3 && level >= 0.3) this.poke(); // a sound while nobody's seen: look
    this.afterSample(t);
  }

  /** At the end of a listening sample, close the mic unless there's sound worth showing. */
  afterSample(t) {
    if (t >= this.sampleEnd) {
      const keep = this.activeFor > 0.5 && t - this.activeAt < LIVE_HOLD;
      if (!keep) {
        this.micClose();
        this.plan('mic', this.micDelay());
      }
    }
  }

  micClose() {
    cancelAnimationFrame(this.raf);
    try { this.src?.disconnect(); } catch {}
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = this.src = this.an = null;
    this.sound = { low: 0, mid: 0, high: 0, level: 0 };
    if (this.listening) {
      this.listening = false;
      this.ac?.suspend?.().catch(() => {});
      this.emit('listen', false);
    }
  }

  get lively() {
    return now() < this.livelyUntil;
  }

  /* ---------- motion ---------- */

  motionOn() {
    if (this.motionLive || typeof DeviceMotionEvent === 'undefined') return;
    this.onMotion ||= (e) => this.motion(e);
    addEventListener('devicemotion', this.onMotion);
    this.motionLive = true;
  }

  motionOff() {
    if (!this.motionLive) return;
    removeEventListener('devicemotion', this.onMotion);
    this.motionLive = false;
    this.grav = null;
  }

  motion(e) {
    const t = now();
    const g = e.accelerationIncludingGravity;
    const a = e.acceleration;
    if (!g || g.x == null) return;

    // Being picked up: gravity swings away from where it has rested.
    const gv = [g.x, g.y, g.z];
    const n = Math.hypot(...gv) || 1;
    const u = gv.map((v) => v / n);
    if (!this.grav) { this.grav = u; this.restFrom = t; }
    const cos = u[0] * this.grav[0] + u[1] * this.grav[1] + u[2] * this.grav[2];
    const tilted = cos < Math.cos((25 * Math.PI) / 180);
    if (tilted) {
      this.liftFrom ||= t;
      if (t - this.liftFrom > 600 && t - this.restFrom > 10e3 && t - this.lastLift > 60e3) {
        this.lastLift = t;
        this.seen();
        this.emit('event', { type: 'lifted' });
      }
    } else {
      this.liftFrom = 0;
    }
    // Rest orientation: re-learned once the phone has been still for a while.
    let mag;
    if (a && a.x != null) mag = Math.hypot(a.x, a.y, a.z);
    else {
      this.hp ||= gv.slice();
      this.hp = this.hp.map((v, i) => v + (gv[i] - v) * 0.1);
      mag = Math.hypot(gv[0] - this.hp[0], gv[1] - this.hp[1], gv[2] - this.hp[2]);
    }
    if (mag < 0.08) {
      this.still ||= t;
      if (t - this.still > 5e3 && tilted) { this.grav = u; this.restFrom = t; }
    } else {
      this.still = 0;
    }

    // Typing / leaning on the desk: a soft sign someone's here.
    if (mag > FIDGET) {
      this.fidgets.push(t);
      this.fidgets = this.fidgets.filter((x) => t - x < 15e3);
      if (this.fidgets.length >= 6) {
        if (this.present) this.lastSeen = t;
        else this.poke();
      }
    }

    // Knocks: two sharp peaks 0.14–0.7 s apart, alone.
    if (mag > KNOCK && t - (this.peaks[this.peaks.length - 1] || 0) > 90) {
      this.peaks.push(t);
      this.peaks = this.peaks.filter((x) => t - x < 2500);
      const p = this.peaks;
      const k = p.length;
      if (k >= 2) {
        const gap = p[k - 1] - p[k - 2];
        const before = k >= 3 ? p[k - 2] - p[k - 3] : Infinity;
        if (gap > 140 && gap < 700 && before > 1200) {
          clearTimeout(this.knockT);
          this.knockT = setTimeout(() => {
            if (this.peaks[this.peaks.length - 1] === p[k - 1]) {
              this.seen();
              this.emit('event', { type: 'knock' });
            }
          }, 700);
        }
      }
    }
  }

  /* ---------- for the settings panel ---------- */

  describe() {
    const out = [];
    if (this.want.cam) {
      out.push(this.present ? 'You\'re here' : 'Away');
      if (this.light != null) out.push(`${this.dark ? 'Dark' : 'Lit'} room (${Math.round(this.light * 100)})`);
    }
    if (this.want.mic) out.push(this.listening ? `Listening ${Math.round(this.sound.level * 100)}` : 'Mic resting');
    if (this.want.motion) out.push(this.motionLive ? 'Feeling the desk' : 'Motion: tap to start');
    const blocked = Object.keys(this.blocked).filter((k) => this.blocked[k]);
    if (blocked.length) out.push(`${blocked.map((k) => ({ cam: 'Camera', mic: 'Mic', motion: 'Motion' })[k]).join(', ')} blocked in iOS Settings`);
    return out;
  }
}

export const senses = new Senses();
