// Senses for the Ambient board: what a web page on an iPhone is allowed to know about
// the room it sits in.
//
//   camera  → faces (is someone at the desk? a guest? leaning in?), hand gestures
//             (a wave, a thumbs up…), movement, room light
//   mic     → how much sound there is, in low / mid / high bands (edge glow), bangs,
//             music, long silences
//   motion  → knocks on the desk, the phone being picked up and put back
//
// iOS gives web apps no ambient-light or proximity sensor, so the front camera stands
// in for both. While the Ambient face is showing the sensors stay open, but are read
// sparingly (a phone running vision models gets hot): every few seconds, faster only
// for a few seconds while a hand is in view. Reactions can lag by 3–4 s; that's fine. Nothing leaves the phone:
// each frame is shrunk to 48×36 brightness values (plus on-device face and hand models),
// audio is reduced to a few loudness numbers, and both are thrown away immediately.

import { SLEEP, WAKE } from './messages.js';

const now = () => Date.now();
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const DEG = Math.PI / 180;

// Camera
const FW = 48, FH = 36;          // analysed frame size
const FRAME_MS = 3000;           // light + movement, every 3 s
const FACE_MS = 6000;            // face detection, every 6 s
const HAND_IDLE = 3000;          // hand detection when no hand is in view…
const HAND_BUSY = 250;           // …and quicker for a few seconds once one is (waves are quick)
const HAND_BUSY_FOR = 3500;
const AUDIO_MS = 100;            // sound, 10×/s: plenty for a soft glow
const SETTLE = 1500;             // ignore frames while auto-exposure settles
const DARK_IN = 0.075, DARK_OUT = 0.15; // mean luma (0–1), with hysteresis
const LIGHT_HOLD = 3000;         // a change in the light must hold this long
const AWAY_FACE = 90e3;           // nobody seen this long → away (with face detection)
const AWAY_MOTION = 120e3;       // … with movement only
const BACK_AFTER = 3 * 60e3;     // away at least this long → "welcome back"
const LONG_SIT = 2 * 3600e3;
// Mic
const ACTIVE = 0.15;             // band level that counts as sound
const LIVELY_AFTER = 20e3;       // sound this long → the room is lively
const QUIET_AFTER = 15 * 60e3;   // silence this long (with you here) → quiet room
// Motion
const KNOCK = 0.45;              // m/s², a knock reaching the phone through the desk
const FIDGET = 0.12;             // m/s², typing / leaning on the desk
const LIFT_ANGLE = 18 * DEG;     // tilted this far from rest → picked up
const LIFT_JOLT = 2.5;           // m/s², or jolted this hard

// Gestures
const GESTURE_GAP = 5000;        // between any two gesture reactions
const SAME_GESTURE_GAP = 15e3;   // before the same gesture counts again
const HELD = { Thumb_Up: ['thumbsUp', 450], Thumb_Down: ['thumbsDown', 450], Victory: ['peace', 450], ILoveYou: ['rock', 450], Pointing_Up: ['pointUp', 600], Closed_Fist: ['fist', 900] };

const VENDOR = new URL('../vendor/mediapipe/', import.meta.url).href;
const WASM = { wasmLoaderPath: `${VENDOR}vision_wasm_internal.js`, wasmBinaryPath: `${VENDOR}vision_wasm_internal.wasm` };

class Senses extends EventTarget {
  constructor() {
    super();
    this.want = { cam: false, mic: false, motion: false }; // the user's switches
    this.blocked = { cam: false, mic: false, motion: false };
    this.running = false;
    this.gen = 0;
    this.last = {};      // when each event last fired (rate limits)
    // light
    this.light = null;
    this.dark = null;
    this.darkAt = 0;
    this.pending = null;
    // presence
    this.present = true;
    this.lastSeen = now();
    this.leftAt = 0;
    this.sessionStart = now();
    this.faces = 0;
    this.lastFace = 0;
    this.moves = [];
    this.faceState = 'off'; // off | loading | ready | failed
    this.handState = 'off';
    this.hands = 0;
    this.handAt = 0;
    this.track = [];     // recent palm positions, for waves
    this.hold = null;    // the gesture being held, and since when
    this.lastGesture = 0;
    // sound
    this.sound = { low: 0, mid: 0, high: 0, level: 0, hit: 0 };
    this.listening = false;
    this.floor = null;
    this.livelyUntil = 0;
    this.quietSince = now();
    this.recent = [];    // short history of levels, for bangs
    // motion
    this.peaks = [];
    this.fidgets = [];
    this.rest = null;
    this.lifted = false;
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
    this.quietSince = now();
    if (this.want.motion) this.motionOn();
    this.acquire();
    this.tick = setInterval(() => this.housekeeping(), 5000);
  }

  stop() {
    this.running = false;
    clearInterval(this.tick);
    this.release();
    this.motionOff();
  }

  pause() { // page hidden: iOS stops capture anyway
    if (this.running) this.release();
  }

  resume() {
    if (this.running) this.acquire();
  }

  /** Turn a sense on or off. Call from a tap: iOS asks for permission then. */
  async toggle(kind, on) {
    this.want[kind] = on;
    this.blocked[kind] = false;
    this.emit('change');
    if (kind === 'motion') {
      if (!on) return this.motionOff();
      try {
        if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
          if ((await DeviceMotionEvent.requestPermission()) !== 'granted') throw new Error('denied');
        }
        if (this.running) this.motionOn();
      } catch {
        this.refuse('motion');
      }
      return;
    }
    if (kind === 'cam' && !on) { this.dark = null; this.faces = this.hands = 0; }
    if (kind === 'mic') this.audioUnlock();
    if (this.running) this.acquire();
  }

  /** Any tap: someone's here, and a gesture lets iOS start audio / motion. */
  touch() {
    if (!this.running) return; // other faces: leave the sensors alone
    this.seen();
    this.audioUnlock();
    if (this.want.motion && !this.motionLive && typeof DeviceMotionEvent !== 'undefined') {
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

  /** Fire a sensor event, at most once per `gap` ms for its type. */
  fire(type, detail = {}, gap = 0) {
    const t = now();
    if (gap && t - (this.last[type] || 0) < gap) return;
    this.last[type] = t;
    this.emit('event', { type, ...detail });
  }

  housekeeping() {
    const t = now();
    if (this.present && t - this.sessionStart >= LONG_SIT) {
      this.fire('longSit', { minutes: (t - this.sessionStart) / 60e3 }, LONG_SIT);
    }
    if (this.want.cam && this.stream) this.checkAway(t);
  }

  /** Sleeping hours (1–9:30am) in a dark room. */
  get asleep() {
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    return h >= SLEEP && h < WAKE && this.dark === true;
  }

  /* ---------- capture ---------- */

  /** (Re)open the camera and mic as one stream, with whatever is switched on. */
  async acquire() {
    const gen = ++this.gen;
    this.release(true);
    if (!this.running || document.visibilityState !== 'visible') return;
    const cam = this.want.cam;
    const mic = this.want.mic;
    if (!cam && !mic) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      if (cam) this.refuse('cam');
      if (mic) this.refuse('mic');
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(this.constraints(cam, mic));
    } catch (e) {
      if (gen !== this.gen) return;
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
        // Find out which one was refused, then carry on with the other.
        for (const [kind, c] of [['cam', this.constraints(true, false)], ['mic', this.constraints(false, true)]]) {
          if (!this.want[kind]) continue;
          try {
            (await navigator.mediaDevices.getUserMedia(c)).getTracks().forEach((tr) => tr.stop());
          } catch (err) {
            if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') this.refuse(kind);
          }
        }
        if (gen === this.gen && (this.want.cam || this.want.mic)) setTimeout(() => gen === this.gen && this.acquire(), 500);
      } else {
        this.retry = setTimeout(() => gen === this.gen && this.acquire(), 5000); // busy / no device: try again
      }
      return;
    }
    if (gen !== this.gen || !this.running) {
      stream.getTracks().forEach((tr) => tr.stop());
      return;
    }
    this.stream = stream;
    // Calls, Siri and the like can end a track: pick things up again shortly after.
    stream.getTracks().forEach((tr) => tr.addEventListener('ended', () => {
      if (gen === this.gen) this.retry = setTimeout(() => gen === this.gen && this.acquire(), 1500);
    }));
    if (cam && stream.getVideoTracks().length) this.camStart(stream);
    if (mic && stream.getAudioTracks().length) this.micStart(stream);
    this.emit('change');
  }

  constraints(cam, mic) {
    return {
      video: cam ? { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 5, max: 10 } } : false,
      audio: mic ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
    };
  }

  release(silent) {
    clearTimeout(this.retry);
    clearInterval(this.camTimer);
    clearInterval(this.faceTimer);
    clearTimeout(this.handTimer);
    this.camTimer = this.faceTimer = this.handTimer = 0;
    clearInterval(this.audioTimer);
    try { this.src?.disconnect(); } catch {}
    this.src = this.an = null;
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    this.sound = { low: 0, mid: 0, high: 0, level: 0, hit: 0 };
    if (this.listening) {
      this.listening = false;
      this.ac?.suspend?.().catch(() => {});
      this.emit('listen', false);
    }
    if (!silent) this.gen++;
  }

  /* ---------- camera ---------- */

  async camStart(stream) {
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
      this.cx = c.getContext('2d', { willReadFrequently: true });
    }
    this.video.srcObject = new MediaStream(stream.getVideoTracks());
    try { await this.video.play(); } catch {}
    this.openedAt = now();
    this.prev = null;
    this.camTimer = setInterval(() => this.frame(), FRAME_MS);
    this.faceTimer = setInterval(() => this.face(), FACE_MS);
    const gen = this.gen;
    this.handTimer = setTimeout(() => this.handLoop(gen), HAND_IDLE);
    // One model at a time: faces first (presence matters most), then hands.
    await this.loadFaces();
    this.loadHands();
  }

  async loadFaces() {
    if (this.faceState !== 'off') return;
    this.faceState = 'loading';
    try {
      const { FaceDetector } = await import(`${VENDOR}vision_bundle.mjs`);
      this.detector = await FaceDetector.createFromOptions(
        WASM,
        {
          baseOptions: { modelAssetPath: `${VENDOR}blaze_face_short_range.tflite`, delegate: 'CPU' },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.55,
        },
      );
      this.faceState = 'ready';
    } catch (e) {
      this.faceState = 'failed'; // movement alone still works
      console.warn('Face detection unavailable:', e);
    }
    this.emit('change');
  }

  async loadHands() {
    if (this.handState !== 'off') return;
    this.handState = 'loading';
    try {
      const { GestureRecognizer } = await import(`${VENDOR}vision_bundle.mjs`);
      this.recognizer = await GestureRecognizer.createFromOptions(WASM, {
        baseOptions: { modelAssetPath: `${VENDOR}gesture_recognizer.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      this.handState = 'ready';
    } catch (e) {
      this.handState = 'failed';
      console.warn('Gesture recognition unavailable:', e);
    }
    this.emit('change');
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
        for (let k = 0; k < 4; k++) {
          const i = ((y * 2 + (k >> 1)) * FW * 2 + x * 2 + (k & 1)) * 4;
          s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        }
        const l = s / (4 * 255);
        px[y * FW + x] = l;
        sum += l;
      }
    }
    return { px, mean: sum / px.length };
  }

  frame() {
    if (!this.video || this.video.readyState < 2 || !this.video.videoWidth) return;
    const t = now();
    const f = this.grab();
    if (t - this.openedAt < SETTLE) { this.prev = f; return; }

    // Light: auto-exposure flattens most of the range, but a dark room still reads
    // clearly darker (the camera runs out of exposure).
    this.light = this.light == null ? f.mean : this.light + (f.mean - this.light) * 0.6;
    this.judgeLight(t);

    // Movement: pixels that change between frames, after removing global brightness
    // shifts (exposure tweaks, the screen's own glow).
    if (this.prev) {
      const off = f.mean - this.prev.mean;
      const thr = 0.05 + 0.04 * (1 - Math.min(1, this.light * 4)); // darker = noisier
      let n = 0;
      for (let p = 0; p < f.px.length; p++) if (Math.abs(f.px[p] - this.prev.px[p] - off) > thr) n++;
      // With face detection running, only clear movement counts (someone walking in),
      // so flickering light can't fake a person.
      const need = this.faceState === 'ready' ? 0.025 : 0.008;
      if (n / f.px.length > need) {
        this.moves.push(t);
        this.moves = this.moves.filter((x) => t - x < 10e3); // two hits in a few frames
        if (this.moves.length >= 2) this.seen();
      }
    }
    this.prev = f;
    this.checkAway(t);
  }

  face() {
    if (!this.detector || !this.video || this.video.readyState < 2 || !this.video.videoWidth) return;
    const t = now();
    if (t - this.openedAt < SETTLE) return;
    let dets;
    try {
      dets = this.detector.detectForVideo(this.video, performance.now()).detections;
    } catch {
      return;
    }
    const w = this.video.videoWidth;
    const faces = dets.filter((d) => (d.categories?.[0]?.score ?? 1) >= 0.55);
    const prevFaces = this.faces;
    this.faces = faces.length;
    if (!faces.length) {
      this.closeSince = 0;
      if (prevFaces) this.emit('change');
      return;
    }
    this.lastFace = t;
    this.seen();
    // Two faces twice in a row: you've got company.
    if (faces.length >= 2 && prevFaces >= 2) this.fire('company', {}, 30 * 60e3);
    // A face filling half the frame for a moment: leaning in to read.
    const big = Math.max(...faces.map((d) => d.boundingBox.width / w));
    if (big > 0.5) {
      this.closeSince ||= t;
      if (t - this.closeSince > 1500) this.fire('leanIn', {}, 20 * 60e3);
    } else {
      this.closeSince = 0;
    }
    if (prevFaces !== this.faces) this.emit('change');
  }

  /* ---------- hands ---------- */

  handLoop(gen) {
    if (gen !== this.gen || !this.stream) return;
    try { this.hand(); } catch (e) { console.warn(e); }
    const busy = now() - this.handAt < HAND_BUSY_FOR;
    this.handTimer = setTimeout(() => this.handLoop(gen), busy ? HAND_BUSY : HAND_IDLE);
  }

  hand() {
    const v = this.video;
    if (!this.recognizer || !v || v.readyState < 2 || !v.videoWidth) return;
    const t = now();
    if (t - this.openedAt < SETTLE) return;
    // Nobody here, or too dark to see a hand: don't spend the battery (and the heat) looking.
    if (!this.present || this.dark) return;
    let r;
    try {
      r = this.recognizer.recognizeForVideo(v, performance.now());
    } catch {
      return;
    }
    const n = r.landmarks?.length || 0;
    const had = this.hands;
    this.hands = n;
    if (had !== n) this.emit('change');
    if (!n) {
      this.track = [];
      this.hold = null;
      return;
    }
    this.handAt = t;
    this.seen();
    // Follow the hand the model is surest about.
    let best = 0;
    let bs = -1;
    r.gestures.forEach((g, i) => {
      const s = g[0]?.score ?? 0;
      if (s > bs) { bs = s; best = i; }
    });
    const g = r.gestures[best]?.[0];
    const name = g && g.score >= 0.55 ? g.categoryName : 'None';
    const lm = r.landmarks[best];
    const x = (lm[9].x + lm[12].x) / 2; // knuckles to fingertip: what swings in a wave
    const size = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y); // wrist → knuckles
    this.track.push({ t, x, name });
    while (this.track.length && t - this.track[0].t > 1800) this.track.shift();

    if (this.waving(size)) {
      this.gesture('wave');
      this.track = [];
      this.hold = null;
      return;
    }
    if (!this.hold || this.hold.name !== name) this.hold = { name, since: t, x };
    const held = t - this.hold.since;
    const [type, need] = HELD[name] || [];
    if (type && held >= need) this.gesture(type);
    // An open palm held up and still: a high five.
    if (name === 'Open_Palm' && held >= 1200 && Math.abs(x - this.hold.x) < size * 0.5) this.gesture('palm');
  }

  /** An open hand swinging side to side: at least three swings in the last 1.8 s. */
  waving(size) {
    const pts = this.track.filter((p) => p.name === 'Open_Palm' || p.name === 'None');
    if (pts.length < 5 || pts.filter((p) => p.name === 'Open_Palm').length < pts.length / 2) return false;
    const thr = Math.max(0.035, size * 0.45);
    let ext = pts[0].x;
    let dir = 0;
    let swings = 0;
    for (const p of pts.slice(1)) {
      const d = p.x - ext;
      if (!dir) {
        if (Math.abs(d) > thr) { dir = Math.sign(d); ext = p.x; swings = 1; }
      } else if (d * dir > 0) {
        ext = p.x; // still going the same way
      } else if (-d * dir > thr) {
        dir = -dir;
        ext = p.x;
        swings++;
      }
    }
    return swings >= 3;
  }

  gesture(type) {
    const t = now();
    if (t - this.lastGesture < GESTURE_GAP || t - (this.last[type] || 0) < SAME_GESTURE_GAP) return;
    this.lastGesture = t;
    this.fire(type);
  }

  judgeLight(t) {
    const want = this.light < DARK_IN ? true : this.light > DARK_OUT ? false : this.dark;
    if (want == null || want === this.dark) {
      this.pending = null;
      return;
    }
    if (this.dark == null) return this.setDark(want, false); // first reading: no fanfare
    if (!this.pending || this.pending.dark !== want) this.pending = { dark: want, since: t };
    else if (t - this.pending.since >= LIGHT_HOLD) this.setDark(want, true);
  }

  setDark(dark, announce) {
    this.wasDark = this.dark === true;
    this.dark = dark;
    this.darkAt = now();
    this.pending = null;
    if (announce) this.fire(dark ? 'lightsOff' : 'lightsOn', {}, 60e3);
    this.emit('change');
  }

  /* ---------- presence ---------- */

  seen() {
    const t = now();
    if (!this.present) {
      const away = t - this.leftAt;
      this.present = true;
      this.sessionStart = t;
      this.last.longSit = 0;
      if (away >= BACK_AFTER) {
        const h = new Date(this.leftAt).getHours();
        const overnight = away >= 4 * 3600e3 && (h >= 21 || h < 6);
        this.fire('back', { minutes: away / 60e3, overnight });
      } else {
        this.fire('return');
      }
      this.emit('change');
    }
    this.lastSeen = t;
  }

  checkAway(t) {
    if (!this.present || !this.want.cam) return;
    const after = this.faceState === 'ready' ? AWAY_FACE : AWAY_MOTION;
    if (t - this.lastSeen > after) {
      this.present = false;
      this.leftAt = this.lastSeen;
      this.fire('left');
      this.emit('change');
    }
  }

  /** Minutes at the desk this session (only meaningful while present). */
  get satMinutes() {
    return (now() - this.sessionStart) / 60e3;
  }

  /* ---------- microphone ---------- */

  audioUnlock() {
    if (!this.want.mic) return;
    try {
      this.ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state !== 'running' && this.listening) this.ac.resume().catch(() => {});
    } catch {}
  }

  async micStart(stream) {
    try {
      this.ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state !== 'running') await this.ac.resume().catch(() => {});
      this.src = this.ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
      this.an = this.ac.createAnalyser();
      this.an.fftSize = 1024;
      this.an.smoothingTimeConstant = 0.6;
      this.src.connect(this.an);
      this.bins = new Float32Array(this.an.frequencyBinCount);
    } catch {
      return;
    }
    this.listening = true;
    this.warmUntil = now() + 500; // the first frames after opening the mic are unreliable
    this.settled = null;
    this.activeAt = 0;
    this.liveSince = 0;
    this.lastFrame = performance.now();
    this.emit('listen', true);
    clearInterval(this.audioTimer);
    this.audioTimer = setInterval(() => {
      if (this.listening && this.an) this.analyse();
    }, AUDIO_MS);
  }

  analyse() {
    const t = now();
    const pf = performance.now();
    const dt = Math.min(0.1, (pf - this.lastFrame) / 1000);
    this.lastFrame = pf;
    if (this.ac.state !== 'running') return;
    this.an.getFloatFrequencyData(this.bins);
    const hz = this.ac.sampleRate / this.an.fftSize;
    const band = (lo, hi) => {
      let p = 0;
      for (let i = Math.max(1, Math.floor(lo / hz)); i < Math.min(this.bins.length, Math.ceil(hi / hz)); i++) p += 10 ** (this.bins[i] / 10);
      return 10 * Math.log10(p + 1e-12);
    };
    const db = [band(40, 250), band(250, 2000), band(2000, 9000)];
    // Digital silence = the mic hasn't delivered audio yet. Never learn the floor from it.
    if (Math.max(...db) < -100) return;
    if (t < this.warmUntil) {
      this.settled = db; // the analyser's smoothing is still ramping up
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
      return clamp01((v - this.floor[i] - 4) / 30); // ~4 dB over the room's hum → 0, ~34 dB → 1
    });
    const level = Math.max(...lv);
    // Onsets (claps, beats, a door): a sudden jump over the last fraction of a second.
    const before = this.recent.length ? Math.min(...this.recent.slice(-6).map((r) => r.level)) : level;
    const hit = clamp01((level - before - 0.2) / 0.5);
    this.sound = { low: lv[0], mid: lv[1], high: lv[2], level, hit };
    this.recent.push({ t, level });
    while (this.recent.length && t - this.recent[0].t > 3000) this.recent.shift();

    if (level > ACTIVE) {
      this.activeAt = t;
      this.liveSince ||= t;
      this.quietSince = t;
    } else if (this.liveSince && t - this.activeAt > 4000) {
      this.liveSince = 0;
    }
    if (this.liveSince && t - this.liveSince > LIVELY_AFTER) {
      if (t > this.livelyUntil) this.fire('lively', {}, 20 * 60e3);
      this.livelyUntil = t + 15 * 60e3;
    }
    // A bang out of a quiet room.
    const calm = this.recent.length > 20 && this.recent.slice(0, -6).every((r) => r.level < 0.2);
    if (calm && level > 0.8 && hit > 0.6) this.fire('bang', {}, 3 * 60e3);
  }

  get lively() {
    return now() < this.livelyUntil;
  }

  get quietRoom() {
    return this.listening && this.present && now() - this.quietSince > QUIET_AFTER;
  }

  /* ---------- motion ---------- */

  motionOn() {
    if (this.motionLive || typeof DeviceMotionEvent === 'undefined') return;
    this.onMotion ||= (e) => this.motion(e);
    addEventListener('devicemotion', this.onMotion);
    this.motionLive = true;
    this.emit('change');
  }

  motionOff() {
    if (!this.motionLive) return;
    removeEventListener('devicemotion', this.onMotion);
    this.motionLive = false;
    this.rest = null;
    this.lifted = false;
  }

  motion(e) {
    const t = now();
    const g = e.accelerationIncludingGravity;
    const a = e.acceleration;
    if (!g || g.x == null) return;
    const gv = [g.x, g.y, g.z];
    const n = Math.hypot(...gv) || 1;
    const u = gv.map((v) => v / n);
    let mag;
    if (a && a.x != null) mag = Math.hypot(a.x, a.y, a.z);
    else {
      this.hp ||= gv.slice();
      this.hp = this.hp.map((v, i) => v + (gv[i] - v) * 0.1);
      mag = Math.hypot(gv[0] - this.hp[0], gv[1] - this.hp[1], gv[2] - this.hp[2]);
    }
    if (!this.rest) { this.rest = u; this.restSince = t; }
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * this.rest[0] + u[1] * this.rest[1] + u[2] * this.rest[2])));

    if (!this.lifted) {
      // Picked up: tilted away from where it rests, or jolted, for a fifth of a second.
      if (angle > LIFT_ANGLE || mag > LIFT_JOLT) {
        this.liftFrom ||= t;
        if (t - this.liftFrom > 200 && t - this.restSince > 3000) {
          this.lifted = true;
          this.stillFrom = 0;
          this.seen();
          this.fire('lifted');
        }
      } else {
        this.liftFrom = 0;
        // Resting: let the rest position follow slow drift.
        if (mag < 0.08) this.rest = this.rest.map((v, i) => v + (u[i] - v) * 0.01);
      }
    } else {
      // Put down: perfectly still for a moment (a hand is never this still).
      if (mag < 0.06) {
        this.stillFrom ||= t;
        if (t - this.stillFrom > 1200) {
          this.lifted = false;
          this.rest = u;
          this.restSince = t;
          this.liftFrom = 0;
          this.fire('putDown');
        }
      } else {
        this.stillFrom = 0;
      }
      return; // no knocks or fidgets while it's in your hand
    }

    // Typing / leaning on the desk: a soft sign someone's here.
    if (mag > FIDGET) {
      this.fidgets.push(t);
      this.fidgets = this.fidgets.filter((x) => t - x < 15e3);
      if (this.fidgets.length >= 6 && this.present) this.lastSeen = t;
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
            if (this.peaks[this.peaks.length - 1] === p[k - 1] && !this.lifted) {
              this.seen();
              this.fire('knock');
            }
          }, 600);
        }
      }
    }
  }

  /* ---------- for the settings panel ---------- */

  describe() {
    const out = [];
    if (this.want.cam) {
      const who = this.faces > 1 ? `${this.faces} faces` : this.faces ? 'Face seen' : this.present ? 'You\'re here' : 'Away';
      out.push(this.faceState === 'loading' ? `${who} (loading face detection)` : who);
      if (this.handState === 'loading') out.push('Loading gestures');
      else if (this.handState === 'ready') out.push(this.hands ? 'Hand in view' : 'Watching for gestures');
      if (this.light != null) out.push(`${this.dark ? 'Dark' : 'Lit'} room (${Math.round(this.light * 100)})`);
    }
    if (this.want.mic) out.push(this.listening ? `Sound ${Math.round(this.sound.level * 100)}` : 'Mic starting');
    if (this.want.motion) out.push(this.motionLive ? (this.lifted ? 'In your hand' : 'Feeling the desk') : 'Motion: tap to start');
    const blocked = Object.keys(this.blocked).filter((k) => this.blocked[k]);
    if (blocked.length) out.push(`${blocked.map((k) => ({ cam: 'Camera', mic: 'Mic', motion: 'Motion' })[k]).join(', ')} blocked in iOS Settings`);
    return out;
  }
}

export const senses = new Senses();
