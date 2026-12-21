// Audio engine: everything is synthesised with the Web Audio API (no audio files).
// 3D positional sounds use HRTF PannerNodes; the listener follows the camera.
export class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false; this.volume = 0.8; this.amb = null;
    this.t = { creak: 4, thunder: 14, beat: 0, whisper: 7, windGust: 6 };
    this.fear = 0; this.chase = 0; this.hb = 0;
    this.lis = { x: 0, y: 1.6, z: 0, yaw: 0 };
    this._lastStep = 0;
  }
  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { /* ignore */ } } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = (this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate));
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.ready = true;
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* ignore */ } }
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  // ---- building blocks ----
  _noise(dur, { type = 'bandpass', f0 = 800, f1 = 0, q = 1, gain = 0.2, attack = 0.004, pos = null, when = 0 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g);
    g.connect(this._out(pos));
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }
  _tone(type, f0, f1, dur, gain, { when = 0, pos = null, attack = 0.006, curve = 'exp', detune = 0 } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (detune) o.detune.value = detune;
    if (f1 && f1 !== f0) { if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur); else o.frequency.linearRampToValueAtTime(f1, t0 + dur); }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this._out(pos));
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  _out(pos) {
    if (!pos) return this.sfx;
    const ctx = this.ctx;
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 1.6; pan.maxDistance = 26; pan.rolloffFactor = 1.25;
    if (pan.positionX) { pan.positionX.value = pos.x; pan.positionY.value = pos.y ?? 1.4; pan.positionZ.value = pos.z; }
    else pan.setPosition(pos.x, pos.y ?? 1.4, pos.z);
    pan.connect(this.sfx);
    return pan;
  }

  // ---- ambience bed ----
  startAmbience() {
    if (!this.ready || this.amb) return;
    const ctx = this.ctx;
    const g = (this.amb = ctx.createGain()); g.gain.value = 0.0001; g.connect(this.master);
    g.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 2.5);
    // low detuned drone
    for (const [f, type, vol] of [[38, 'sawtooth', 0.05], [57.5, 'sine', 0.09], [76.2, 'triangle', 0.035]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 1.2;
      const vg = ctx.createGain(); vg.gain.value = vol;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.06;
      const lg = ctx.createGain(); lg.gain.value = vol * 0.5; lfo.connect(lg); lg.connect(vg.gain); lfo.start();
      o.connect(lp); lp.connect(vg); vg.connect(g); o.start();
    }
    // wind through broken windows
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.07;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = ctx.createGain(); lfoG.gain.value = 210; lfo.connect(lfoG); lfoG.connect(bp.frequency); lfo.start();
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.13;
    const lfo2G = ctx.createGain(); lfo2G.gain.value = 0.035; lfo2.connect(lfo2G); lfo2G.connect(wg.gain); lfo2.start();
    src.connect(bp); bp.connect(wg); wg.connect(g); src.start();
    // thin high whistle
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1318;
    const og = ctx.createGain(); og.gain.value = 0.006;
    const ol = ctx.createOscillator(); ol.frequency.value = 0.17; const olg = ctx.createGain(); olg.gain.value = 0.005; ol.connect(olg); olg.connect(og.gain); ol.start();
    o.connect(og); og.connect(g); o.start();
  }
  stopAmbience() {
    if (!this.amb) return;
    const a = this.amb; this.amb = null;
    try { a.gain.cancelScheduledValues(this.ctx.currentTime); a.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.3); } catch (e) { /* ignore */ }
    setTimeout(() => { try { a.disconnect(); } catch (e) { /* ignore */ } }, 1200);
  }

  // ---- listener + automatic scares ----
  update(dt, st) {
    if (!this.ready) return;
    this.lis.x = st.x; this.lis.y = st.y; this.lis.z = st.z; this.lis.yaw = st.yaw;
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = st.x; L.positionY.value = st.y; L.positionZ.value = st.z;
      L.forwardX.value = -Math.sin(st.yaw); L.forwardY.value = 0; L.forwardZ.value = -Math.cos(st.yaw);
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else if (L.setPosition) {
      L.setPosition(st.x, st.y, st.z);
      L.setOrientation(-Math.sin(st.yaw), 0, -Math.cos(st.yaw), 0, 1, 0);
    }
    this.fear = st.fear; this.chase = st.chase;
    // heartbeat
    this.hb -= dt;
    if (this.fear > 0.12 && this.hb <= 0) {
      const f = Math.min(1, Math.max(0.12, this.fear));
      const g = 0.16 + f * 0.5;
      this._tone('sine', 62, 38, 0.13, g, { attack: 0.012 });
      this._tone('sine', 54, 34, 0.11, g * 0.7, { when: 0.17, attack: 0.012 });
      this.hb = 1.05 - f * 0.62;
    }
    // ambient random events
    const T = this.t;
    if (this.amb) {
      if ((T.creak -= dt) <= 0) { T.creak = 5 + Math.random() * 9; this.creak(0.35 + Math.random() * 0.3); }
      if ((T.thunder -= dt) <= 0) { T.thunder = 22 + Math.random() * 30; this.thunder(); }
      if ((T.whisper -= dt) <= 0) { T.whisper = 10 + Math.random() * 14; if (Math.random() < 0.5 + this.fear) this.whisper(); }
      if ((T.windGust -= dt) <= 0) { T.windGust = 7 + Math.random() * 10; this._noise(2.6, { type: 'bandpass', f0: 260, f1: 760, q: 0.7, gain: 0.16, attack: 1.1 }); }
      if (this.chase > 0.5 && Math.random() < dt * 0.5) this.whisper(1.2);
    }
  }

  // ---- game sounds ----
  footstep(run = false, crouch = false) {
    const g = crouch ? 0.05 : run ? 0.2 : 0.11;
    this._noise(run ? 0.13 : 0.16, { type: 'lowpass', f0: run ? 420 : 300, f1: 120, q: 0.8, gain: g });
    this._noise(0.05, { type: 'bandpass', f0: 1700, f1: 900, q: 1.4, gain: g * 0.35, when: 0.01 });
    if (Math.random() < 0.28) this._tone('sine', 88 - Math.random() * 26, 60, 0.09, g * 0.5, { attack: 0.02 });
  }
  uiClick() { this._tone('sine', 880, 660, 0.06, 0.07); }
  flashlightClick() { this._tone('square', 1500, 700, 0.035, 0.05, { attack: 0.002 }); this._noise(0.03, { type: 'highpass', f0: 2500, gain: 0.06 }); }
  pickup(kind) {
    if (kind === 'key') { for (let i = 0; i < 3; i++) this._tone('triangle', 1900 + i * 420, 1800 + i * 420, 0.16, 0.07, { when: i * 0.055 }); this._tone('sine', 320, 240, 0.3, 0.1); }
    else if (kind === 'battery') { this._tone('square', 300, 520, 0.09, 0.045); this._tone('square', 520, 700, 0.09, 0.04, { when: 0.09 }); }
    else if (kind === 'fuse') { this._tone('triangle', 240, 180, 0.22, 0.12); this._noise(0.08, { type: 'highpass', f0: 2000, gain: 0.06 }); }
    else { this._noise(0.22, { type: 'bandpass', f0: 2400, f1: 900, q: 0.8, gain: 0.12 }); }
    this._tone('sine', 196, 147, 0.5, 0.07, { when: 0.08 });
  }
  doorCreak(pos = null, open = true, locked = false) {
    if (locked) {
      for (let i = 0; i < 3; i++) { this._noise(0.05, { type: 'bandpass', f0: 1100 + i * 120, q: 3, gain: 0.2, when: i * 0.085, pos }); this._tone('square', 170, 120, 0.06, 0.05, { when: i * 0.085, pos }); }
      return;
    }
    // creaking hinge: a rising/falling narrow saw through a bandpass
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const f0 = open ? 95 : 150, f1 = open ? 185 : 80;
    o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f1, t0 + 0.5);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 17;
    const lg = ctx.createGain(); lg.gain.value = 22; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + 0.8);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 3.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.13, t0 + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
    o.connect(bp); bp.connect(g); g.connect(this._out(pos)); o.start(t0); o.stop(t0 + 0.8);
    this._noise(0.12, { type: 'lowpass', f0: 240, gain: 0.22, pos, when: 0.55, attack: 0.01 }); // latch thud
  }
  powerOn() {
    this._tone('sawtooth', 50, 100, 0.5, 0.14, { attack: 0.05 });
    this._noise(0.3, { type: 'highpass', f0: 1800, gain: 0.12 });
    for (let i = 0; i < 4; i++) this._tone('square', 2400, 2400, 0.03, 0.03, { when: 0.3 + i * 0.11 + Math.random() * 0.05 });
    this._tone('sine', 60, 45, 1.4, 0.16, { when: 0.15, attack: 0.3 });
  }
  creak(gain = 0.35, pos = null) {
    // slow wooden creak: narrow bandpass noise sweeping
    this._noise(0.9 + Math.random() * 0.5, { type: 'bandpass', f0: 380 + Math.random() * 300, f1: 180 + Math.random() * 200, q: 11, gain: gain * 0.4, attack: 0.25, pos });
    if (Math.random() < 0.5) this._tone('sine', 110 + Math.random() * 60, 70, 0.5, gain * 0.14, { attack: 0.2, pos });
  }
  thunder() {
    this._noise(4.2, { type: 'lowpass', f0: 150, f1: 50, q: 0.6, gain: 0.5, attack: 0.25 });
    this._noise(1.4, { type: 'bandpass', f0: 420, f1: 110, q: 0.8, gain: 0.18, attack: 0.08, when: 0.1 });
  }
  whisper(vol = 1) {
    const pan = this._panRandom();
    for (let i = 0; i < 5; i++) {
      this._noise(0.22 + Math.random() * 0.2, { type: 'bandpass', f0: 1500 + Math.random() * 1800, f1: 900 + Math.random() * 900, q: 6, gain: 0.05 * vol, attack: 0.07, when: i * 0.21 + Math.random() * 0.05, pos: pan });
    }
  }
  _panRandom() {
    const a = Math.random() * Math.PI * 2, d = 2.5 + Math.random() * 3;
    return { x: this.lis.x + Math.cos(a) * d, y: 1.5, z: this.lis.z + Math.sin(a) * d };
  }
  growl(pos, intensity = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(62, t0); o.frequency.linearRampToValueAtTime(46, t0 + 0.9);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11; const lg = ctx.createGain(); lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + 1.0);
    const shaper = ctx.createWaveShaper(); const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.5); } shaper.curve = curve;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16 * intensity, t0 + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.0);
    o.connect(shaper); shaper.connect(lp); lp.connect(g); g.connect(this._out(pos)); o.start(t0); o.stop(t0 + 1.05);
    this._noise(0.9, { type: 'bandpass', f0: 340, f1: 180, q: 2.5, gain: 0.08 * intensity, attack: 0.1, pos });
  }
  stinger(vol = 0.5) {
    // sharp dissonant hit for scripted apparitions
    for (const f of [932, 987, 1397, 1480]) this._tone('sawtooth', f, f * 0.94, 0.9, 0.045 * vol, { attack: 0.004 });
    this._noise(0.7, { type: 'highpass', f0: 1400, f1: 5200, gain: 0.16 * vol, attack: 0.01 });
    this._tone('sine', 70, 34, 1.2, 0.32 * vol, { attack: 0.01 });
  }
  scream() {
    // the jumpscare: a wall of noise, a shrieking cluster and a sub drop
    this._noise(1.6, { type: 'highpass', f0: 600, f1: 3800, q: 0.7, gain: 0.55, attack: 0.01 });
    this._noise(1.4, { type: 'bandpass', f0: 1900, f1: 520, q: 1.6, gain: 0.5, attack: 0.01 });
    for (const [f, d] of [[1318, 0], [1245, 18], [1568, -22], [932, 9], [1865, 30]]) this._tone('sawtooth', f, f * 0.55, 1.5, 0.09, { attack: 0.008, detune: d });
    this._tone('sine', 92, 26, 1.9, 0.65, { attack: 0.01 });
    this._tone('square', 246, 61, 1.2, 0.12, { attack: 0.01 });
  }
  win() {
    for (let i = 0; i < 4; i++) this._tone('triangle', [262, 330, 392, 523][i], [262, 330, 392, 523][i], 1.8, 0.09, { when: i * 0.16, attack: 0.05 });
    this._noise(2.2, { type: 'bandpass', f0: 900, f1: 2400, q: 0.8, gain: 0.14, attack: 0.5 });
  }
  death() {
    this._tone('sawtooth', 110, 30, 2.2, 0.3, { attack: 0.02 });
    this._noise(2.4, { type: 'lowpass', f0: 900, f1: 80, gain: 0.4, attack: 0.02 });
  }
  victory() { this.win(); }
}
