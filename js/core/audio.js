import { RECIPES, SR, impulse } from './synth.js';
import { clamp, rand } from './math.js';

const MAX_VOICES = 26;

export class Audio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.raw = {};           // samples made at boot, before audio is allowed
    this.buffers = {};
    this.last = {};          // per-sound throttle
    this.voices = 0;
    this.lx = 0; this.ly = 1.6; this.lz = 0; this.rx = 1; this.rz = 0;
    this.muffle = 0;
  }

  // Generates samples a few at a time so the loading screen keeps moving.
  async prepare(progress) {
    const names = Object.keys(RECIPES);
    let mark = performance.now();
    for (let i = 0; i < names.length; i++) {
      this.raw[names[i]] = RECIPES[names[i]]();
      if (performance.now() - mark > 30) { progress?.(i / names.length); await new Promise(r => setTimeout(r)); mark = performance.now(); }
    }
    this.ir = impulse();
  }

  // Must be called from a tap. Safe to call repeatedly. Sound is never allowed
  // to stop the game from starting.
  unlock() { try { this.open(); } catch (e) { console.warn('Sound unavailable', e); if (!this.ready) this.ctx = null; } }

  open() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // Lets the game be heard with the iPhone's silent switch on (Safari 16.4+).
    try { if (navigator.audioSession) navigator.audioSession.type = this.settings.playInSilentMode ? 'playback' : 'ambient'; } catch { /* unsupported */ }
    if (!this.ctx) {
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = c.createGain();
      this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 20000;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -15; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; comp.knee.value = 8;
      this.dry = c.createGain(); this.wet = c.createGain(); this.wet.gain.value = 0.34;
      this.ui = c.createGain();
      const conv = c.createConvolver();
      // Convolvers insist on the device's own sample rate (48 kHz on iPhone).
      const rate = c.sampleRate, n = Math.floor(this.ir[0].length * rate / SR), ir = c.createBuffer(2, n, rate);
      for (let ch = 0; ch < 2; ch++) { const src = this.ir[ch], dst = ir.getChannelData(ch); for (let i = 0; i < n; i++) dst[i] = src[Math.min(src.length - 1, Math.floor(i * SR / rate))]; }
      conv.buffer = ir;
      this.send = c.createGain(); this.send.connect(conv); conv.connect(this.wet);
      this.dry.connect(this.filter); this.wet.connect(this.filter);
      this.filter.connect(comp); this.ui.connect(comp); comp.connect(this.master); this.master.connect(c.destination);
      for (const k of Object.keys(this.raw)) {
        const b = c.createBuffer(1, this.raw[k].length, SR); b.copyToChannel(this.raw[k], 0); this.buffers[k] = b;
      }
      this.applyVolume();
      const w = c.createBufferSource(); w.buffer = this.buffers.wind; w.loop = true;
      this.windGain = c.createGain(); this.windGain.gain.value = 0.3; w.connect(this.windGain); this.windGain.connect(this.dry); w.start(); this.ready = true; this.raw = {};
    }
    if (this.ctx.state !== 'running') this.ctx.resume()?.catch?.(() => {});
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, this.ctx.currentTime, 0.02);
  }

  listen(x, y, z, rx, rz) { this.lx = x; this.ly = y; this.lz = z; this.rx = rx; this.rz = rz; }

  // 0 = clear, 1 = badly hurt and muffled.
  setMuffle(v) {
    if (!this.ctx || Math.abs(v - this.muffle) < 0.02) return;
    this.muffle = v;
    this.filter.frequency.setTargetAtTime(20000 * Math.pow(0.045, v), this.ctx.currentTime, 0.12);
  }

  setWind(v) { if (this.ctx) this.windGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.8); }

  play(name, o = {}) {
    const c = this.ctx, b = this.buffers[name];
    if (!c || !b || c.state !== 'running' || this.settings.muted) return;
    const now = c.currentTime;
    if (o.gap && now - (this.last[name] || -9) < o.gap) return;
    if (this.voices >= MAX_VOICES && !o.priority) return;
    this.last[name] = now;
    const s = c.createBufferSource(); s.buffer = b;
    const v = o.vary === undefined ? 0.05 : o.vary;
    s.playbackRate.value = (o.rate || 1) * (1 + rand(-v, v));
    const g = c.createGain();
    let gain = o.gain === undefined ? 1 : o.gain, pan = 0, send = o.send === undefined ? 0.25 : o.send;
    let head = s;
    if (o.x !== undefined) {
      const dx = o.x - this.lx, dz = o.z - this.lz, d = Math.hypot(dx, dz);
      const near = o.near || 3;
      gain *= near / (near + Math.max(0, d - near * 0.5));
      if (gain < 0.012) return;
      pan = d > 0.2 ? clamp((dx * this.rx + dz * this.rz) / d, -1, 1) * clamp(d / 2.5, 0, 0.85) : 0;
      // Sounds behind the listener are a little duller, which reads as "behind".
      const behind = d > 0.6 ? (dx * this.rz - dz * this.rx) / d : 0;
      const f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.value = clamp(15000 / (1 + d * 0.11), 900, 15000) * (behind > 0.2 ? 0.45 : 1);
      s.connect(f); head = f;
      send += clamp(d / 30, 0, 0.5);
    }
    g.gain.value = gain;
    head.connect(g);
    let out = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(o.ui ? this.ui : this.dry);
    if (send && !o.ui) { const sg = c.createGain(); sg.gain.value = send; out.connect(sg); sg.connect(this.send); }
    this.voices++;
    s.onended = () => { this.voices--; out.disconnect(); };
    s.start(now + (o.delay || 0));
  }
}
