// Watches the frame rate and lowers effects before anything else suffers.
import { QUALITY } from '../config/feel.js';

const STEPS = [1, 0.86, 0.74, 0.62, 0.52];

export class Quality {
  constructor(G) { this.G = G; this.step = 0; this.t = 0; this.n = 0; this.bad = 0; this.fps = 60; this.before = 0; this.capped = false; this.warm = 0; this.sum = 0; }
  reset() { this.step = 0; this.bad = 0; this.capped = false; this.before = 0; this.warm = 0; this.t = this.n = 0; }
  get dpr() { const q = QUALITY[this.G.settings.quality] || QUALITY.medium; return Math.max(0.75, Math.min(window.devicePixelRatio || 1, q.dpr, 2) * STEPS[this.step]); }

  frame(dt) {
    this.t += dt; this.n++; if (this.t < 1) return; this.fps = Math.round(this.n / this.t); this.t = this.n = 0;
    if (this.warm < 3) { this.warm++; return; }                          // ignore start-up hitches
    if (!this.G.settings.autoQuality || this.capped) return;
    // Did the last reduction help? If not, the phone itself is limiting us
    // (Low Power Mode holds Safari at 30), so give the pixels back.
    if (this.before && ++this.wait >= 3) { if (this.fps < this.before * 1.08 && this.fps >= 27 && this.fps <= 32) { this.step = 0; this.capped = true; this.G.resize(); return; } this.before = 0; }
    this.bad = this.fps < 50 ? this.bad + 1 : 0;
    if (this.bad >= 3 && this.step < STEPS.length - 1) { this.bad = 0; this.before = this.fps; this.wait = 0; this.step++; if (this.step === 3) this.G.fx.quality('low'); this.G.resize(); }
  }
}
