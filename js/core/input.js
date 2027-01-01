// Touch, mouse and keyboard, reduced to one small state object that the game
// reads each frame. Touch is handled on a single full-screen layer with our own
// hit testing, so any number of fingers work together and every action starts on
// touchstart, not on the delayed click event.

import { BUTTONS, placed, STICK, KEYS, TAP } from '../config/controls.js';
import { LOOK } from '../config/feel.js';
import { clamp, invLerp, lerp } from './math.js';

export class Input {
  constructor(pad, settings) {
    this.pad = pad;
    this.settings = settings;
    this.move = { x: 0, y: 0 };
    this.lookX = 0; this.lookY = 0;        // radians waiting to be consumed
    this.fire = false;
    this.aiming = false;                   // a finger (or mouse) is steering
    this.device = 'touch';
    this.enabled = false;
    this.queue = new Set();
    this.touches = new Map();
    this.keys = new Set();
    this.mouseFire = false;
    this.rects = [];                       // live hit areas, set by layout()
    this.extra = [];                       // prompt and pause areas from the HUD
    this.stick = { active: false, x: 0, y: 0, kx: 0, ky: 0 };
    this.held = new Set();
    this.safe = { t: 0, r: 0, b: 0, l: 0 };
    this.lastTap = null;                   // a tap waiting for its second half
    this.onPress = null;
    this.bind();
  }

  layout() {
    const w = this.pad.clientWidth, h = this.pad.clientHeight;
    const cs = getComputedStyle(this.pad);
    const px = v => parseFloat(cs.getPropertyValue(v)) || 0;
    this.safe = { t: px('padding-top'), r: px('padding-right'), b: px('padding-bottom'), l: px('padding-left') };
    this.w = w; this.h = h;
    this.rects = [];
    for (const b of Object.values(BUTTONS)) {
      if (b.manualOnly && !this.settings.manualFire) continue;
      const o = placed(b, this.settings, w > h);
      const x = clamp(w - this.safe.r - o.x, o.r, w - o.r);
      const y = clamp(h - this.safe.b - o.y, o.r, h - o.r);
      this.rects.push({ id: b.id, x, y, r: o.r, label: b.label });
    }
    return this.rects;
  }

  bind() {
    const pad = this.pad, opt = { passive: false };
    pad.addEventListener('touchstart', e => { e.preventDefault(); this.device = 'touch'; for (const t of e.changedTouches) this.down(t, e.timeStamp); }, opt);
    pad.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) this.moveTouch(t, e.timeStamp); }, opt);
    const end = e => { if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) this.up(t, e.type === 'touchend' ? e.timeStamp : 0); };
    pad.addEventListener('touchend', end, opt);
    pad.addEventListener('touchcancel', end, opt);

    // Stop Safari's page gestures everywhere in the app.
    for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, e => e.preventDefault(), opt);
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('dblclick', e => e.preventDefault(), opt);

    pad.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      this.device = 'mouse';
      const hit = this.hit(e.clientX, e.clientY);
      if (document.pointerLockElement !== pad && hit) { this.press(hit); return; }
      if (document.pointerLockElement !== pad) { pad.requestPointerLock?.()?.catch?.(() => {}); return; }
      if (e.button === 0) this.mouseFire = true; else this.press('melee');
    });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouseFire = false; });
    window.addEventListener('mousemove', e => {
      if (!this.enabled || document.pointerLockElement !== pad) return;
      const s = LOOK.mouse * this.settings.sensitivity;
      this.lookX -= e.movementX * s;
      this.lookY -= e.movementY * s * (this.settings.invertY ? -1 : 1);
      this.aiming = true;
    });
    window.addEventListener('keydown', e => {
      const a = KEYS[e.code];
      if (!a || e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (!this.enabled) { if (a === 'pause' || a === 'mute') this.press(a); return; }
      e.preventDefault();
      this.device = 'mouse';
      this.keys.add(a);
      this.press(a);
    });
    window.addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) this.keys.delete(a); });
    window.addEventListener('blur', () => this.clear());
  }

  hit(x, y) {
    for (const r of this.extra) if (r.on && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r.id;
    let best = null, bd = 1e9;
    for (const r of this.rects) {
      const d = Math.hypot(x - r.x, y - r.y);
      if (d < r.r * 1.16 + 3 && d < bd) { bd = d; best = r.id; }
    }
    return best;
  }

  press(id) { this.queue.add(id); this.onPress?.(id); }
  pressed(id) { return this.queue.delete(id); }

  down(t, stamp) {
    if (!this.enabled) return;
    const x = t.clientX, y = t.clientY;
    const btn = this.hit(x, y);
    const rec = { role: 'aim', btn: null, x, y, sx: x, sy: y, time: performance.now(), drag: false, born: stamp, far: 0 };
    if (btn) {
      rec.role = 'button'; rec.btn = btn;
      this.held.add(btn);
      this.press(btn);
    } else if (x < this.w * STICK.zone && !this.stick.active) {
      rec.role = 'stick';
      Object.assign(this.stick, { active: true, x, y, kx: x, ky: y });
    }
    // The second tap counts as it lands, so the sword answers at once. The finger
    // can stay down and go on steering.
    const tap = this.lastTap;
    if (!btn && tap && this.settings.doubleTap) {
      this.lastTap = null;
      if (stamp - tap.t < TAP.gap && Math.hypot(x - tap.x, y - tap.y) < TAP.near) { rec.used = true; this.press('melee'); }
    }
    this.touches.set(t.identifier, rec);
  }

  moveTouch(t, stamp) {
    const rec = this.touches.get(t.identifier);
    if (!rec) return;
    const x = t.clientX, y = t.clientY;
    rec.far = Math.max(rec.far, Math.hypot(x - rec.sx, y - rec.sy));
    if (rec.role === 'stick') {
      const s = this.stick, R = STICK.radius;
      let dx = x - s.x, dy = y - s.y;
      const d = Math.hypot(dx, dy);
      // Past the rim the base follows the thumb, so reversing is instant.
      if (d > R) { const k = (d - R) / d; s.x += dx * k; s.y += dy * k; dx = x - s.x; dy = y - s.y; }
      s.kx = x; s.ky = y;
      const m = Math.min(1, Math.hypot(dx, dy) / R);
      if (m < STICK.dead) { this.move.x = this.move.y = 0; } else {
        const g = (m - STICK.dead) / (1 - STICK.dead) / m;
        this.move.x = (dx / R) * g; this.move.y = (-dy / R) * g;
      }
    } else {
      // Fingers that land on a button can slide off it and keep aiming.
      if (rec.role === 'button' && !rec.drag) {
        if (Math.hypot(x - rec.sx, y - rec.sy) < 9) return;
        rec.drag = true; rec.x = x; rec.y = y; rec.time = stamp; return;
      }
      const dx = x - rec.x, dy = y - rec.y;
      const dt = clamp((stamp - rec.time) / 1000, 0.004, 0.05);
      const speed = Math.hypot(dx, dy) / dt;
      const gain = LOOK.touch * this.settings.sensitivity * lerp(1, LOOK.accelMax, invLerp(LOOK.accelFrom, LOOK.accelTo, speed));
      this.lookX -= dx * gain;
      this.lookY -= dy * gain * LOOK.touchPitch * (this.settings.invertY ? -1 : 1);
    }
    rec.x = x; rec.y = y; rec.time = stamp;
  }

  up(t, stamp) {
    const rec = this.touches.get(t.identifier);
    if (!rec) return;
    this.touches.delete(t.identifier);
    if (rec.role === 'stick') { this.stick.active = false; this.move.x = this.move.y = 0; }
    if (rec.btn) this.held.delete(rec.btn);
    else if (stamp && !rec.used && stamp - rec.born < TAP.hold && rec.far < TAP.drift) this.lastTap = { t: stamp, x: rec.sx, y: rec.sy };
  }

  // Called once per frame before the game reads the state.
  poll() {
    let aim = false;
    for (const r of this.touches.values()) if (r.role === 'aim' || r.drag) aim = true;
    if (this.device === 'mouse') {
      const k = this.keys;
      let x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), y = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0);
      const m = Math.hypot(x, y) || 1;
      if (!this.stick.active) { this.move.x = x / m; this.move.y = y / m; }
      this.aiming = document.pointerLockElement === this.pad;
    } else this.aiming = aim;
    this.fire = this.mouseFire || this.held.has('fire');
  }

  clear() {
    this.touches.clear(); this.keys.clear(); this.held.clear(); this.queue.clear();
    this.stick.active = false; this.mouseFire = false; this.fire = false; this.lastTap = null;
    this.move.x = this.move.y = 0; this.lookX = this.lookY = 0;
  }

  setEnabled(on) {
    this.enabled = on;
    this.clear();
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }
}
