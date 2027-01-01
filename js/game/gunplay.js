// Weapons in use: aiming with assist, auto-fire, shooting, reloading, swapping
// and melee. Reads weapon data; never contains per-weapon numbers.
import { WEAPONS, MELEE, RARITY, START_LOADOUT } from '../config/weapons.js';
import { ASSIST, ASSIST_CONE, ASSIST_RANGE, FEEL } from '../config/feel.js';
import { buildGun } from '../engine/models.js';
import { clamp, clamp01, damp, lerp, rand, smooth, wrapAngle, invLerp, DEG, TAU } from '../core/math.js';

export class Guns {
  constructor(G) {
    this.G = G; this.models = new Map(); this.slots = []; this.cur = 0; this.target = { x: 0, y: 1, z: -10 };
    this.aim = { e: null, err: 9, dist: 0, x: 0, y: 0, z: 0, s: 0 }; this.reloadPose = { hand: 0, belt: 0, tilt: 0, roll: 0, turn: 0, lift: 0, toSlide: false }; this.shotId = 1;
    for (const id in WEAPONS) this.modelFor(id, 'common');
    this.reset();
  }

  modelFor(id, rarity) {
    const key = id + ':' + rarity; let m = this.models.get(key);
    if (!m) { m = buildGun(id, RARITY[rarity]); m.group.visible = false; this.G.scene.add(m.group); this.models.set(key, m); }
    return m;
  }

  reset() {
    for (const m of this.models.values()) m.group.visible = false;
    this.slots = START_LOADOUT.guns.map(id => this.make(id, 'common')); this.meleeDef = MELEE[START_LOADOUT.melee]; this.cur = 0;
    Object.assign(this, { cool: 0, reloading: null, swapT: 0, swapDown: false, swapTo: -1, bloom: 0, firing: false, linger: 0, meleeCool: 0, meleeWant: 0, pumpT: 0, dryT: 0, trigger: false, lookSpeed: 0, sinceShot: 9 });
    this.equip(0);
  }

  make(id, rarity) { const def = WEAPONS[id]; return { def, id, rarity, mag: def.mag, spare: def.spare }; }
  get slot() { return this.slots[this.cur]; }
  get maxSlots() { return START_LOADOUT.gunSlots; }
  damageOf(slot) { return slot.def.damage * RARITY[slot.rarity].mult * this.G.shop.now('lead'); }
  find(id) { return this.slots.findIndex(s => s.id === id); }

  equip(i) {
    if (this.model) this.model.group.visible = false;
    this.cur = i; this.model = this.modelFor(this.slot.id, this.slot.rarity); this.model.group.visible = true; this.model.mag.visible = true; this.model.mag.position.set(0, 0, 0);
    this.bloom = 0; this.G.events.emit('equip', this.slot);
  }

  // Adds a gun, replacing the current one if both slots are full.
  give(id, rarity) {
    const have = this.find(id), order = Object.keys(RARITY); this.cancelReload();
    if (have >= 0) { const s = this.slots[have]; if (order.indexOf(rarity) > order.indexOf(s.rarity)) s.rarity = rarity; s.mag = s.def.mag; s.spare = s.def.spare; this.equip(have); } else { const s = this.make(id, rarity); if (this.slots.length < this.maxSlots) { this.slots.push(s); this.equip(this.slots.length - 1); } else { this.slots[this.cur] = s; this.equip(this.cur); } }
    this.G.audio.play('rack', { gain: 0.9 }); this.swapT = 0.16; this.swapDown = false; this.G.player.pose.swap = 1;
  }
  refill(slot) { slot.mag = slot.def.mag; slot.spare = slot.def.spare; }

  // --- aiming ---------------------------------------------------------------
  look(dt) {
    const { G } = this, I = G.input, c = G.cam, a = ASSIST[I.device === 'mouse' ? 'off' : G.settings.assist] || ASSIST.medium; let dx = I.lookX, dy = I.lookY; I.lookX = I.lookY = 0;
    const T = this.aim, sp = dt > 0 ? Math.hypot(dx, dy) / dt : 0; this.lookSpeed = damp(this.lookSpeed, sp, 20, dt);
    if (T.e && T.e.alive && T.dist < ASSIST_RANGE) {
      const err = T.err / DEG; if (a.friction && err < 4) { const k = 1 - a.friction * (1 - err / 4); dx *= k; dy *= k; }
      // Gentle pull while the player is steering or moving, never when idle and
      // never against a fast swipe.
      if (a.magnet && err < ASSIST_CONE && (I.aiming || I.stick.active)) {
        const vx = T.x - c.pos.x, vy = T.y - c.pos.y, vz = T.z - c.pos.z, wy = wrapAngle(Math.atan2(-vx, -vz) - c.yaw), wp = Math.atan2(vy, Math.hypot(vx, vz)) - c.pitch, calm = 1 - invLerp(1.2, 3.6, this.lookSpeed), k = a.magnet * calm * (err < 0.01 ? 0.55 : 1 - 0.55 * err / ASSIST_CONE); c.yaw += wy * (1 - Math.exp(-k * dt)); c.pitch += wp * (1 - Math.exp(-k * 0.7 * dt));
      }
    }
    c.yaw = wrapAngle(c.yaw + dx); c.pitch += dy;
  }

  // Works out what is under the crosshair this frame.
  sight() {
    const { G } = this, c = G.cam, p = G.player, d = c.dir; const skip = this.skip = Math.max(0, (p.x - c.pos.x) * d.x + (p.y + 1.4 - c.pos.y) * d.y + (p.z - c.pos.z) * d.z - 0.25); const ox = this.ox = c.pos.x + d.x * skip, oy = this.oy = c.pos.y + d.y * skip, oz = this.oz = c.pos.z + d.z * skip;
    G.enemies.scan(ox, oy, oz, d.x, d.y, d.z, 45, this.aim); const w = G.world.raycast(ox, oy, oz, d.x, d.y, d.z, 60); let t = w ? w.t : 60; const e = G.enemies.raycast(ox, oy, oz, d.x, d.y, d.z, t); this.onHead = !!(e && e.head); this.on = !!e; if (e) t = e.t; t = Math.max(t, 2.2); this.target.x = ox + d.x * t; this.target.y = oy + d.y * t; this.target.z = oz + d.z * t;
  }

  // --- per frame --------------------------------------------------------------
  update(dt) {
    const { G } = this, I = G.input, p = G.player, s = this.slot, def = s.def; this.cool -= dt; this.meleeCool -= dt; this.dryT -= dt; this.sinceShot += dt; this.pumpT = Math.max(0, this.pumpT - dt / 0.3); this.bloom = damp(this.bloom, 0, def.bloomRecover, dt); const g = this.model.mat.uniforms; G.world.probe(p.x, p.z, LP); g.uAmb.value.set(LP[0] + 0.05, LP[1] + 0.05, LP[2] + 0.05); g.uFx.value.z = LP[3];
    if (!p.alive) { this.firing = false; return; }
    this.meleeWant -= dt; if (I.pressed('melee')) this.meleeWant = 0.25; if (this.meleeWant > 0 && this.startMelee()) this.meleeWant = 0; this.updateMelee(dt);
    if (I.pressed('swap')) this.swap(); if (I.pressed('reload')) this.reload();

    // Swap: old gun down, new gun up.
    if (this.swapT > 0) { this.swapT -= dt; if (this.swapDown && this.swapT <= 0.17) { this.swapDown = false; this.equip(this.swapTo); G.audio.play('swap', { gain: 0.6 }); } }

    // Auto-fire when a body is under, or within a whisker of, the crosshair.
    const T = this.aim, auto = !G.settings.manualFire && I.device === 'touch'; let want = I.fire;
    if (auto && T.e && T.dist < def.autoRange) { const pad = (ASSIST[G.settings.assist] || ASSIST.medium).autoPad; if (T.err < Math.atan2(pad, T.dist) || this.on) { want = true; this.linger = FEEL.autoFireLinger; } } this.linger -= dt; if (auto && this.linger > 0) want = true;
    this.trigger = want;
    if (this.reloading) this.updateReload(dt, want, auto);
    this.firing = false;
    if (want && !p.melee && this.swapT <= 0 && !this.reloading) {
      if (s.mag > 0) { this.firing = true; while (this.cool <= 0 && s.mag > 0) { this.fire(s); this.cool = Math.max(this.cool, -dt) + 60 / def.rpm; } } else if (s.spare > 0) this.reload(); else this.dry(auto);
    }
    if (this.cool < 0) this.cool = 0;
    // Finish what the last shot started: reload an empty magazine unprompted.
    if (s.mag === 0 && s.spare > 0 && !this.reloading && this.swapT <= 0 && this.sinceShot > 0.22 && !p.melee) this.reload();
  }

  dry(auto) {
    const { G } = this, o = this.slots.findIndex(q => q.mag + q.spare > 0); if (o >= 0 && o !== this.cur) { this.swap(o); return; }
    if (auto && this.aim.dist < this.meleeDef.range + 0.6) { this.startMelee(); return; } if (this.dryT < 0) { this.dryT = 0.6; G.audio.play('dry'); G.events.emit('dry'); }
  }

  swap(to = -1) { if (this.slots.length < 2 || this.swapT > 0 || !this.G.player.alive) return; this.cancelReload(); this.swapTo = to >= 0 ? to : (this.cur + 1) % this.slots.length; this.swapT = 0.3; this.swapDown = true; }

  // --- reloading --------------------------------------------------------------
  reload() {
    const s = this.slot, r = s.def.reload; if (this.reloading || s.mag >= s.def.mag || s.spare <= 0 || this.swapT > 0 || !this.G.player.alive) return;
    this.reloading = { t: 0, step: 0, stage: r.type === 'shell' ? 'start' : 'mag', r }; this.G.events.emit('reload', s, 1 - s.mag / s.def.mag); if (r.type === 'mag') this.G.audio.play('swap', { gain: 0.35 });
  }
  cancelReload() { this.reloading = null; const m = this.model; if (m) { m.mag.visible = true; m.mag.position.set(0, 0, 0); } Object.assign(this.reloadPose, { hand: 0, belt: 0, tilt: 0, roll: 0, turn: 0, lift: 0, toSlide: false }); }
  // 0 to 1 while reloading, for the ring round the crosshair.
  get reloadProgress() { const R = this.reloading; if (!R) return 0; const s = this.slot; return R.r.type === 'mag' ? R.t / R.r.time : R.stage === 'end' ? 1 : (s.mag + (R.stage === 'shells' ? R.t / R.r.per : 0)) / s.def.mag; }

  updateReload(dt, want, auto) {
    const R = this.reloading, s = this.slot, r = R.r, P = this.reloadPose, A = this.G.audio, m = this.model; R.t += dt * this.G.shop.now('hands');
    if (r.type === 'mag') {
      const u = R.t / r.time, at = (k, fn) => { if (R.step === k) { R.step++; fn(); } };
      if (u > 0.2) at(0, () => { A.play('magOut'); m.mag.visible = false; const q = this.G.player, w = m.group.localToWorld(TMP.copy(m.anchors.mag)); this.G.fx.debris.add(w.x, w.y, w.z, q.vx * 0.5 + rand(-0.4, 0.4), -0.6, q.vz * 0.5 + rand(-0.4, 0.4), 0.05, 0.13, 0.06, 0.32, 0.34, 0.38, 4, 'casing'); });
      if (u > 0.46) at(1, () => { m.mag.visible = true; }); if (u > 0.62) at(2, () => { A.play('magIn'); this.G.player.gunR.v += 5.5; this.G.player.gunX.v -= 1.1; const n = Math.min(s.def.mag - s.mag, s.spare); s.mag += n; s.spare -= n; }); if (u > 0.82) at(3, () => { A.play('rack', { gain: 0.9 }); this.G.player.gunR.v -= 4.5; this.G.player.gunX.v += 1.6; });
      P.hand = u < 0.16 ? smooth(u / 0.16) : u < 0.9 ? 1 : smooth((1 - u) / 0.1); P.belt = u < 0.2 ? 0 : u < 0.4 ? smooth((u - 0.2) / 0.16) : smooth((0.6 - u) / 0.18); P.toSlide = u > 0.72; const rack = smooth((u - 0.66) / 0.1), out = smooth(u / 0.18) * (1 - smooth((u - 0.4) / 0.2));
      P.tilt = 0.2 * out - 0.34 * rack; P.roll = 0.28 * out - 0.5 * rack; P.turn = 0.18 * out - 0.38 * rack; P.lift = -0.03 * out + 0.035 * rack; m.mag.position.y = u > 0.46 && u < 0.62 ? -0.16 * (1 - smooth((u - 0.46) / 0.16)) : 0;
      if (u >= 1) { this.cancelReload(); this.G.events.emit('reloaded', s); }
      return;
    }
    // Shell by shell: can be cut short to fire.
    if (R.stage === 'start') { P.hand = smooth(R.t / r.start); if (R.t >= r.start) { R.stage = 'shells'; R.t = 0; } return; }
    if (R.stage === 'shells') {
      const u = R.t / r.per; P.hand = 1; P.belt = u < 0.5 ? smooth(u / 0.35) : smooth((1 - u) / 0.3); const push = smooth((u - 0.55) / 0.3) * (1 - smooth((u - 0.9) / 0.1)); P.tilt = 0.04 + 0.12 * push; P.roll = 0.35 + 0.15 * push; P.turn = -0.08 * push; P.lift = -0.03 * P.belt + 0.03 * push; if (u >= 1) { R.t = 0; s.mag++; s.spare--; A.play('shellIn', { vary: 0.08 }); this.G.player.gunR.v += 3.2; this.G.events.emit('shell', s);
        const close = this.aim.e && this.aim.dist < 4.5; if (s.mag >= s.def.mag || s.spare <= 0 || (want && (!auto || s.mag >= Math.ceil(s.def.mag / 2) || close))) { R.stage = 'end'; R.t = 0; A.play('pump', { gain: 0.9 }); this.pumpT = 1; } }
      return;
    }
    P.belt = 0; P.hand = 1 - smooth(R.t / (r.end * 0.5)); if (R.t >= r.end) { this.cancelReload(); this.G.events.emit('reloaded', s); }
  }

  // --- shooting ---------------------------------------------------------------
  fire(s) {
    const { G } = this, def = s.def, c = G.cam, p = G.player, last = s.mag === 1; s.mag--; this.sinceShot = 0; const id = ++this.shotId, moving = clamp01(p.speed / 6) * 0.5 + (p.grounded ? 0 : 0.8);
    const spread = (def.spread + this.bloom + (def.pellets > 1 ? 0 : moving * def.spread)) * DEG, dmg = this.damageOf(s), shot = { slot: s, def, id, last, damage: dmg, hits: 0, kills: 0, heads: 0, tracerFrom: p.muzzle, bounced: 0 }; let d = c.dir;
    // Bullet magnetism: a near miss from a thumb counts as a hit.
    if (def.pellets === 1 && !this.on && this.aim.e && this.aim.e.alive && G.input.device === 'touch') { const b = (ASSIST[G.settings.assist] || ASSIST.medium).bullet; if (this.aim.err < b * DEG) { const x = this.aim.x - this.ox, y = this.aim.y - this.oy, z = this.aim.z - this.oz, l = Math.hypot(x, y, z); d = { x: x / l, y: y / l, z: z / l }; } }
    for (let i = 0; i < def.pellets; i++) {
      // Pellets fill the cone evenly so a centred blast is always reliable.
      const a = def.pellets > 1 ? (i / (def.pellets - 1)) * TAU + rand(-0.3, 0.3) : rand(TAU), r = def.pellets > 1 ? (i === 0 ? 0 : spread * rand(0.55, 1)) : spread * Math.sqrt(Math.random()); jitter(d, a, r); this.trace(this.ox, this.oy, this.oz, DV.x, DV.y, DV.z, shot, true);
    }
    const R = def.recoil; c.recoil(R.pitch, R.yaw); c.shake(R.shake); c.fovKick += R.fov; p.gunX.v += R.back * 26; p.gunR.v += R.twist * 24; this.bloom = Math.min(def.bloomMax, this.bloom + def.bloomPerShot);
    const m = p.muzzle; G.fx.muzzle(m.x, m.y, m.z, d.x, d.y, d.z, def); G.audio.play(def.sound, { gain: def.id === 'smg' ? 0.62 : def.id === 'shotgun' ? 1 : 0.78, vary: 0.045, send: 0.42, priority: true });
    const sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw), v = rand(1.6, 2.8); if (def.pump) { setTimeout(() => { if (G.state === 'play' && this.slot === s && !this.reloading && s.mag > 0) { this.pumpT = 1; G.audio.play('pump', { gain: 0.75 }); G.fx.casing(p.eject.x, p.eject.y, p.eject.z, sx * v, rand(1.8, 2.8), sz * v, 'shell'); } }, 230); } else G.fx.casing(p.eject.x, p.eject.y, p.eject.z, sx * v + p.vx * 0.6, rand(1.8, 3), sz * v + p.vz * 0.6, 'brass');
    G.events.emit('shot', shot); if (shot.kills > 1) G.hitstop(FEEL.multiKillHitstop);
  }

  // One projectile. Follows pierces; perks may continue it from a stone hit.
  trace(ox, oy, oz, dx, dy, dz, shot, first, mult = 1) {
    const { G } = this, def = shot.def; let left = def.pierce, max = def.range; const w = G.world.raycast(ox, oy, oz, dx, dy, dz, max), stone = w ? { t: w.t, x: w.x, y: w.y, z: w.z, nx: w.nx, ny: w.ny, nz: w.nz } : null; if (stone) max = stone.t; const tag = ++PIERCE; let endT = max, ended = false;
    const urn = G.props.rayUrn(ox, oy, oz, dx, dy, dz, max); if (urn && urn.t < max) { max = endT = urn.t; }
    for (;;) {
      const h = G.enemies.raycast(ox, oy, oz, dx, dy, dz, max, tag); if (!h) break; const e = h.e; e.pierced = tag; const fall = lerp(1, def.falloffMin, invLerp(def.falloffStart, def.falloffEnd, h.t)), amount = shot.damage * mult * fall * (h.head ? def.headMult : 1) * G.perks.damageMult(); const fresh = e.lastShot !== shot.id; e.lastShot = shot.id;
      if (fresh) shot.hits++; if (h.head) shot.heads++; const dead = G.enemies.damage(e, amount, { x: h.x, y: h.y, z: h.z, dx, dy, dz, head: h.head, joint: h.joint, knock: def.knock * (def.pellets > 1 ? fall : 1), stagger: def.stagger, kind: 'gun', weapon: shot.slot, fresh, shot, quiet: def.pellets > 1 && Math.random() < 0.4 }); if (dead) shot.kills++;
      if (left-- <= 0) { endT = h.t; ended = true; break; }
    }
    const ex = ox + dx * endT, ey = oy + dy * endT, ez = oz + dz * endT, m = shot.tracerFrom; if (first) G.fx.tracer(m.x, m.y, m.z, ex, ey, ez, def); else G.fx.beam(ox, oy, oz, ex, ey, ez, 0.035, 1, 0.8, 0.35, 0.12);
    if (!ended) { if (urn && urn.t <= max) G.props.breakUrn(urn.u, dx, dz); else if (stone) { G.fx.stoneHit(stone, def); G.audio.play('stone', { x: stone.x, z: stone.z, gain: 0.5, gap: 0.03, near: 5 }); G.perks.onStone(stone, dx, dy, dz, shot, mult); } }
    if (first && !shot.end) shot.end = { x: ex - dx * 0.1, y: ey, z: ez - dz * 0.1 };
  }

  // --- melee --------------------------------------------------------------------
  startMelee() {
    const p = this.G.player, M = this.meleeDef; if (p.melee || this.meleeCool > 0 || !p.alive || this.swapT > 0) return false; this.cancelReload(); p.startSwing(M); this.meleeCool = M.cooldown; this.G.audio.play('swing', { gain: 0.8 }); const c = this.G.cam, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); let best = null, bd = M.lungeRange;
    this.G.enemies.around(p.x, p.z, M.lungeRange, (e, d) => { const f = ((e.x - p.x) * fx + (e.z - p.z) * fz) / (d || 1); if (f > 0.55 && d < bd) { bd = d; best = e; } }); if (best && bd > 1.1) { const k = M.lunge * clamp01((bd - 0.9) / 1.6) / bd; p.vx += (best.x - p.x) * k; p.vz += (best.z - p.z) * k; }
    this.G.events.emit('swing'); return true;
  }
  updateMelee(dt) {
    const p = this.G.player, m = p.melee; if (!m) return; const M = m.def, { G } = this; m.t += dt; p.setSwing(m.t / M.swingTime);
    if (!m.hit && m.t >= M.hitAt) {
      m.hit = true; const c = G.cam, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lim = Math.cos(M.arc / 2 * DEG), list = []; G.enemies.around(p.x, p.z, M.range, (e, d) => { const f = d < 0.6 ? 1 : ((e.x - p.x) * fx + (e.z - p.z) * fz) / d; if (f > lim && Math.abs(e.y - p.y) < 1.7) list.push([d, e]); }); list.sort((a, b) => a[0] - b[0]); let n = 0;
      for (const [d, e] of list) { if (n >= M.maxTargets) break; n++; const dx = (e.x - p.x) / (d || 1), dz = (e.z - p.z) / (d || 1), side = -p.side; const kx = dx * 0.8 + fz * -side * 0.35, kz = dz * 0.8 + fx * side * 0.35; e.lastShot = -1; G.enemies.damage(e, (M.damage + M.percentHealth * e.maxHp) * G.perks.damageMult(), { x: e.joints[3], y: e.joints[4] - 0.15, z: e.joints[5], dx: kx, dy: 0.15, dz: kz, head: false, joint: 1, knock: M.knock, stagger: M.stagger, kind: 'melee', fresh: true }); G.blade.cut(e, M); }
      if (M.wave) G.blade.throw(p.x + fx * 0.6, p.y + 1, p.z + fz * 0.6, fx, fz, M, list);
      G.props.sweepUrns(p.x, p.z, M.range, fx, fz); if (n) { G.audio.play('slice', { gain: 1, priority: true }); c.shake(M.shake); G.hitstop(M.hitstop); c.recoil(0.6, 1.6); G.events.emit('meleeHit', n); }
    }
    if (m.t >= M.swingTime) p.sheath();
  }
}
let PIERCE = 1; const LP = [0, 0, 0, 0], DV = { x: 0, y: 0, z: 0 };
import { Vector3 } from '../../lib/three.min.js';
const TMP = new Vector3();
function jitter(d, a, r) { // rotate unit vector d by angle r around a random axis
  let ux = d.z, uz = -d.x; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const vx = d.y * uz, vy = d.z * ux - d.x * uz, vz = -d.y * ux, c = Math.cos(r), s = Math.sin(r), ca = Math.cos(a) * s, sa = Math.sin(a) * s; DV.x = d.x * c + ux * ca + vx * sa; DV.y = d.y * c + vy * sa; DV.z = d.z * c + uz * ca + vz * sa;
}
