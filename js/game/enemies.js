// The undead: spawning, pathing, attacks, reactions, ragdolls and drawing.
// Forty bodies cost sixteen draw calls because each body part is instanced.
import * as THREE from '../../lib/three.min.js';
import { ENEMIES } from '../config/enemies.js';
import { PLAYER } from '../config/feel.js';
import { poseUndead, bone, startRagdoll, stepRagdoll, DIM, J, JOINTS } from '../engine/rig.js';
import { undeadParts } from '../engine/models.js';
import { characterMaterial } from '../engine/shaders.js';
import { clamp, clamp01, damp, lerp, rand, smooth, wrapAngle, closestRaySegment, TAU } from '../core/math.js';

const POOL = 60, CORPSES = 16;
const PAIRS = { upperArm: true, foreArm: true, thigh: true, shin: true, foot: true };
const cp = { t: 0, s: 0, d2: 0 }, np = { x: 0, z: 0 };

class Batch {
  constructor(type, scene) {
    this.parts = {}; this.n = 0; const geos = undeadParts(type), mat = characterMaterial({ rim: 1.0, nearFade: true });
    for (const [k, g] of Object.entries(geos)) {
      const max = POOL * (PAIRS[k] ? 2 : 1), mesh = new THREE.InstancedMesh(g, mat, max); mesh.frustumCulled = false; mesh.count = 0;
      const A = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parts[k] = { mesh, M: mesh.instanceMatrix.array, light: A('iLight', 3), fx: A('iFx', 4), tint: A('iTint', 3), n: 0 }; scene.add(mesh);
    }
  }
  begin() { for (const k in this.parts) this.parts[k].n = 0; }
  slot(p, e) {
    const i = p.n++, l = e.light, c = e.tint; p.light.array.set(l.length === 4 ? l3(l) : l, i * 3);
    const f = p.fx.array, j = i * 4; f[j] = e.flash; f[j + 1] = e.glow; f[j + 2] = l[3]; f[j + 3] = e.fade; p.tint.array.set(c, i * 3); return i * 16;
  }
  add(e) {
    const P = e.joints, s = e.scale, Q = this.parts, D = DIM;
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2];
    let rx = P[18] - P[9], ry = P[19] - P[10], rz = P[20] - P[11]; const bx = ry * uz - rz * uy, by = rz * ux - rx * uz, bz = rx * uy - ry * ux;         // chest back
    rx = P[36] - P[27]; ry = P[37] - P[28]; rz = P[38] - P[29]; let hx = ry * uz - rz * uy, hy = rz * ux - rx * uz, hz = rx * uy - ry * ux;                      // hip back
    bone(Q.pelvis.M, this.slot(Q.pelvis, e), P[0], P[1], P[2], P[0] - ux, P[1] - uy, P[2] - uz, hx, hy, hz, 0, s);
    bone(Q.chest.M, this.slot(Q.chest, e), P[3], P[4], P[5], P[0], P[1], P[2], bx, by, bz, D.spine, s);
    if (!e.headless) bone(Q.head.M, this.slot(Q.head, e), P[6], P[7], P[8], P[3], P[4], P[5], bx, by, bz, 0, s);
    for (let k = 0; k < 2; k++) {
      const a = k ? 18 : 9, h = k ? 36 : 27;
      bone(Q.upperArm.M, this.slot(Q.upperArm, e), P[a], P[a + 1], P[a + 2], P[a + 3], P[a + 4], P[a + 5], bx, by, bz, D.upper, s);
      bone(Q.foreArm.M, this.slot(Q.foreArm, e), P[a + 3], P[a + 4], P[a + 5], P[a + 6], P[a + 7], P[a + 8], bx, by, bz, D.fore, s);
      bone(Q.thigh.M, this.slot(Q.thigh, e), P[h], P[h + 1], P[h + 2], P[h + 3], P[h + 4], P[h + 5], hx, hy, hz, D.thigh, s);
      bone(Q.shin.M, this.slot(Q.shin, e), P[h + 3], P[h + 4], P[h + 5], P[h + 6], P[h + 7], P[h + 8], hx, hy, hz, D.shin, s);
      if (e.alive) bone(Q.foot.M, this.slot(Q.foot, e), P[h + 6], P[h + 7], P[h + 8], P[h + 6], P[h + 7] - 1, P[h + 8], hx, 0, hz, 0, s);
      else bone(Q.foot.M, this.slot(Q.foot, e), P[h + 6], P[h + 7], P[h + 8], P[h + 6] * 2 - P[h + 3], P[h + 7] * 2 - P[h + 4], P[h + 8] * 2 - P[h + 5], hx, hy, hz, 0, s);
    }
  }
  end() { for (const k in this.parts) { const p = this.parts[k]; p.mesh.count = p.n; if (p.n) p.mesh.instanceMatrix.needsUpdate = p.light.needsUpdate = p.fx.needsUpdate = p.tint.needsUpdate = true; } }
}
const T3 = [0, 0, 0]; const l3 = l => { T3[0] = l[0]; T3[1] = l[1]; T3[2] = l[2]; return T3; };

export class Enemies {
  constructor(G) {
    this.G = G; this.list = []; this.alive = 0; this.batches = {};
    for (const id in ENEMIES) this.batches[id] = new Batch(ENEMIES[id], G.scene);
    this.pool = Array.from({ length: POOL }, () => ({ joints: new Float32Array(JOINTS * 3), prev: new Float32Array(JOINTS * 3), light: [0.2, 0.2, 0.25, 0], tint: [1, 1, 1] }));
    this.flowT = 0; this.voiceT = 0; this.attackers = 0; this.shot = 0;
    this.hit = { e: null, t: 0, head: false, joint: 0, x: 0, y: 0, z: 0 };
  }

  reset() { for (const e of this.list) this.pool.push(e); this.list.length = 0; this.alive = 0; this.flowT = 0; }

  spawn(id, sp, st) {
    if (!this.pool.length) { const i = this.list.findIndex(e => !e.alive); if (i < 0) return null; this.pool.push(this.list[i]); this.list.splice(i, 1); }
    const e = this.pool.pop(), t = ENEMIES[id], seed = Math.random(), v = rand(0.82, 1.18);
    Object.assign(e, {
      type: t, alive: true, seed, scale: t.scale * rand(0.95, 1.07), side: Math.random() < 0.5 ? -1 : 1, x: sp.x, y: 0, z: sp.z, vx: 0, vz: 0, kx: 0, kz: 0, yaw: 0,
      hp: st.hp * t.hpMult, maxHp: st.hp * t.hpMult, dmg: st.damage || 1, speed: Math.min(t.speedMax, lerp(t.speed[0], t.speed[1], Math.random()) + t.speedPerRound * (st.round - 1)),
      phase: seed, stride: t.body.stride, mvX: 0, mvF: 1, animSpeed: 0, state: sp.kind === 'window' ? 'vault' : 'rise', t: 0, sp, wind: 0, strike: 0, stag: 0, arms: 0, rise: sp.kind === 'window' ? 1 : 0, twist: 0,
      flX: 0, flZ: 0, flVX: 0, flVZ: 0, hdX: 0, hdZ: 0, hdVX: 0, hdVZ: 0, flash: 0, glow: 1, fade: 0, headless: false, stagAcc: 0, stagLock: 0, pathT: Math.random() * 0.15, tx: sp.x, tz: sp.z, direct: false,
      stuck: 0, sx: sp.x, sz: sp.z, voice: rand(0.5, 5), stepT: 0, lastShot: -1, hitDone: false, burn: 0, burnT: 0, dead: 0, acc: 0, weave: rand(TAU), near: 99, lod: 0,
    });
    e.tint[0] = t.color[0] * v; e.tint[1] = t.color[1] * v * rand(0.94, 1.06); e.tint[2] = t.color[2] * v;
    const p = this.G.player; e.yaw = sp.kind === 'window' ? sp.yaw + Math.PI : Math.atan2(-(p.x - sp.x), -(p.z - sp.z));
    if (sp.kind === 'window') { e.x = sp.ox; e.z = sp.oz; e.y = sp.sill - 0.1; } else { e.y = -1.8; this.G.fx.dirt(sp.x, sp.z, 12); this.G.audio.play('dirt', { x: sp.x, z: sp.z, gain: 0.9 }); }
    if (t.voice === 'screech') this.G.audio.play('screech1', { x: sp.x, z: sp.z, gain: 0.7, gap: 0.5, near: 5 });
    this.G.world.probe(sp.x, sp.z, e.light); this.list.push(e); this.alive++;
    return e;
  }

  update(dt) {
    const { G } = this, p = G.player, w = G.world;
    if ((this.flowT -= dt) <= 0) { this.flowT = 0.16; w.updateFlow(p.x, p.z); }
    this.voiceT -= dt; this.attackers = 0; for (const e of this.list) if (e.alive && (e.state === 'windup' || e.state === 'strike')) this.attackers++;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) { if (this.corpse(e, dt)) { this.list.splice(i, 1); this.pool.push(e); } continue; }
      this.think(e, dt, p, w);
    }
    // Keep bodies apart.
    const L = this.list;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.alive || a.state === 'vault' || a.state === 'rise') continue; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!b.alive || b.state === 'vault' || b.state === 'rise') continue; const dx = b.x - a.x, dz = b.z - a.z, r = (a.type.radius + b.type.radius) * 1.12, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; const d = Math.sqrt(d2) || 0.01, k = (r - d) / d * 0.32; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
  }

  think(e, dt, p, w) {
    const { G } = this, t = e.type, dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 0.01, px = e.x, pz = e.z; e.near = d; e.t += dt;
    // Reactions: springs for flinch, decaying flash and stagger.
    this.spring(e, dt); e.flash = Math.max(0, e.flash - dt * 9); e.stagAcc = Math.max(0, e.stagAcc - dt * 30); e.stagLock -= dt; e.glow = damp(e.glow, 1 + e.wind * 1.8, 10, dt);

    if (e.state === 'rise') {
      e.rise = Math.min(1, e.rise + dt / 1.15); e.y = -1.8 * (1 - smooth(e.rise)); if (Math.random() < dt * 14 && e.rise < 0.7) G.fx.dirt(e.x, e.z, 2); e.yaw = turn(e.yaw, dx, dz, 3, dt);
      if (e.rise >= 1) { e.y = 0; e.state = 'chase'; }
    } else if (e.state === 'vault') {
      const u = Math.min(1, e.t / (t.id === 'runner' ? 0.62 : 1.25)), sp = e.sp; e.x = lerp(sp.ox, sp.x, u); e.z = lerp(sp.oz, sp.z, u); e.y = (sp.sill - 0.1) * (1 - smooth(invl(0.55, 0.95, u))) + 0.16 * Math.sin(Math.PI * clamp01(u * 1.4)); e.arms = 1; e.animSpeed = e.speed; e.phase += dt * 1.3;
      if (u >= 1) { e.y = 0; e.state = 'chase'; G.fx.dust(e.x, 0, e.z, 3); G.audio.play('land', { x: e.x, z: e.z, gain: 0.5 }); }
    } else {
      let want = 0, gx = 0, gz = 0;
      if (e.state === 'stagger') { e.stag = damp(e.stag, 1, 16, dt); if (e.t > t.staggerTime) { e.state = 'chase'; e.t = 0; } } else e.stag = damp(e.stag, 0, 8, dt);

      if (e.state === 'chase') {
        if ((e.pathT -= dt) <= 0) {
          e.pathT = 0.14 + Math.random() * 0.06; e.direct = d < 26 && w.lineWalkable(e.x, e.z, p.x, p.z);
          if (!e.direct) { if (w.nextPoint(e.x, e.z, np)) { e.tx = np.x; e.tz = np.z; } else { e.tx = p.x; e.tz = p.z; } }
        }
        if (e.direct) { e.tx = p.x; e.tz = p.z; }
        gx = e.tx - e.x; gz = e.tz - e.z; let l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
        // A little weave spreads the pack out instead of forming a queue.
        if (d > 2.5) { const k = Math.sin(G.time * 1.3 + e.weave) * (t.id === 'runner' ? 0.34 : 0.16); const ox = gx; gx -= gz * k; gz += ox * k; }
        want = e.speed; const low = Math.abs(p.y - e.y) < 1.7;
        if (d < t.reach * 0.92 && low && p.alive) {
          if (this.attackers < PLAYER.maxAttackers && (d < 0.9 || w.lineWalkable(e.x, e.z, p.x, p.z) || p.y > 0.4)) { e.state = 'windup'; e.t = 0; e.side = -e.side; this.attackers++; this.say(e, 'growl', 0.75, 0.12); } else want = d < t.reach * 0.7 ? 0 : want * 0.4;
        }
      } else if (e.state === 'windup') {
        gx = dx / d; gz = dz / d; want = d > 0.85 ? e.speed * 0.62 : 0; e.wind = damp(e.wind, 1, 6 / t.windup, dt);
        if (e.t >= t.windup) { e.state = 'strike'; e.t = 0; e.hitDone = false; }
      } else if (e.state === 'strike') {
        gx = dx / d; gz = dz / d; want = d > 0.8 ? e.speed * 0.7 : 0; e.wind = damp(e.wind, 0, 30, dt); e.strike = damp(e.strike, 1, 28, dt);
        if (!e.hitDone && e.t > 0.07) { e.hitDone = true; const f = -Math.sin(e.yaw) * dx / d - Math.cos(e.yaw) * dz / d; if (d < t.reach + 0.12 && f > 0.25 && Math.abs(p.y - e.y) < 1.55) { p.hurt(t.damage * e.dmg, e); } else G.audio.play('swing', { x: e.x, z: e.z, gain: 0.4, rate: 0.8 }); }
        if (e.t > 0.2) { e.state = 'recover'; e.t = 0; }
      } else if (e.state === 'recover') { want = e.speed * 0.25; gx = dx / d; gz = dz / d; e.strike = damp(e.strike, 0, 6, dt); if (e.t > t.recover) { e.state = 'chase'; e.t = 0; } }
      if (e.state !== 'windup' && e.state !== 'strike') { e.wind = damp(e.wind, 0, 12, dt); if (e.state !== 'recover') e.strike = damp(e.strike, 0, 10, dt); }

      e.vx = damp(e.vx, gx * want, 7, dt); e.vz = damp(e.vz, gz * want, 7, dt); const kd = Math.exp(-6.5 * dt); e.kx *= kd; e.kz *= kd;
      e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt; np.x = e.x; np.z = e.z; w.collide(np, t.radius, 0, 1.6, 0.2); e.x = np.x; e.z = np.z;
      const pr = t.radius + PLAYER.radius, qx = e.x - p.x, qz = e.z - p.z, q = Math.hypot(qx, qz); if (q < pr && Math.abs(p.y - e.y) < 1.5 && q > 0.01) { const k = (pr - q) / q; e.x += qx * k * 0.75; e.z += qz * k * 0.75; p.push(-qx * k * 0.25, -qz * k * 0.25); }
      if (e.state !== 'stagger') e.yaw = e.state === 'chase' && want > 0.1 ? turn(e.yaw, gx, gz, t.turn, dt) : turn(e.yaw, dx, dz, t.turn * 1.3, dt);
      e.arms = damp(e.arms, d < 9 ? 1 : 0.35, 3, dt);

      // Gait from real movement, so feet match the ground.
      const mx = (e.x - px) / dt, mz = (e.z - pz) / dt, sp = Math.min(8, Math.hypot(mx, mz)); e.animSpeed = damp(e.animSpeed, sp, 12, dt);
      if (sp > 0.15) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), ix = mx / sp, iz = mz / sp; e.mvX = damp(e.mvX, ix * c - iz * s, 10, dt); e.mvF = damp(e.mvF, -ix * s - iz * c, 10, dt); }
      e.stride = t.body.stride * (0.4 + 0.6 * clamp01(e.animSpeed / t.speed[1])); const op = e.phase; e.phase += dt * e.animSpeed * t.body.stance / e.stride;
      if (Math.floor(op * 2) !== Math.floor(e.phase * 2) && d < 13) G.audio.play(t.step === 'drag' ? (Math.random() < 0.5 ? 'drag' : 'step2') : 'step1', { x: e.x, z: e.z, gain: t.step === 'drag' ? 0.3 : 0.36, gap: 0.06, near: 2.4, vary: 0.15 });

      // Unreachable or wedged: slip back into the ground and return elsewhere.
      if (e.state === 'chase' && d > 3) { e.stuck += dt; if (e.stuck > 2.5) { if (Math.hypot(e.x - e.sx, e.z - e.sz) < 0.5) { e.phase = Math.random(); const s = G.mode.findSpawn?.(); if (s) { e.state = s.kind === 'window' ? 'vault' : 'rise'; e.t = 0; e.sp = s; e.x = s.x; e.z = s.z; e.rise = s.kind === 'window' ? 1 : 0; e.y = s.kind === 'window' ? s.sill : -1.8; } } e.stuck = 0; e.sx = e.x; e.sz = e.z; } } else { e.stuck = 0; e.sx = e.x; e.sz = e.z; }

      e.voice -= dt; if (e.voice < 0) { e.voice = rand(3, 8) * (1 + this.alive * 0.06); if (this.voiceT < 0) { this.voiceT = 0.3; t.voice === 'screech' && d < 14 ? this.say(e, Math.random() < 0.5 ? 'screech1' : 'screech2', 0.45, 0.9) : this.say(e, ['groan1', 'groan2', 'groan3'][(Math.random() * 3) | 0], 0.6, 0.2); } }
      // A growl right behind you: the warning that keeps deaths fair.
      if (d < 3.4 && e.state === 'chase' && (e.warn || 0) < G.time) { const c = G.cam, bx = e.x - p.x, bz = e.z - p.z; if (bx * -Math.sin(c.yaw) + bz * -Math.cos(c.yaw) < -0.2) { e.warn = G.time + 4; this.say(e, 'growl', 1, 0.6); } }
    }
    w.probe(e.x, e.z, T4); for (let k = 0; k < 4; k++) e.light[k] = damp(e.light[k], T4[k], 6, dt);
  }

  say(e, name, gain, gap) { this.G.audio.play(name, { x: e.x, z: e.z, gain, gap, rate: 0.86 + e.seed * 0.3, vary: 0.04, near: 3.4 }); }

  spring(e, dt) {
    const h = Math.min(dt, 0.02); for (let n = Math.max(1, Math.round(dt / h)); n > 0; n--) {
      e.flVX += (-190 * e.flX - 17 * e.flVX) * h; e.flVZ += (-190 * e.flZ - 17 * e.flVZ) * h; e.flX += e.flVX * h; e.flZ += e.flVZ * h;
      e.hdVX += (-260 * e.hdX - 16 * e.hdVX) * h; e.hdVZ += (-260 * e.hdZ - 16 * e.hdVZ) * h; e.hdX = clamp(e.hdX + e.hdVX * h, -0.16, 0.16); e.hdZ = clamp(e.hdZ + e.hdVZ * h, -0.16, 0.16);
    }
    const m = Math.hypot(e.flX, e.flZ); if (m > 0.24) { e.flX *= 0.24 / m; e.flZ *= 0.24 / m; }
  }

  corpse(e, dt) {
    e.dead += dt; e.flash = Math.max(0, e.flash - dt * 9); e.glow = damp(e.glow, 0, 7, dt); e.acc = Math.min(e.acc + dt, 0.05);
    const life = this.corpseLife;
    if (e.dead < 2.2) while (e.acc >= 1 / 60) { e.acc -= 1 / 60; stepRagdoll(e, this.G.world, e.dead < 1.3); }
    if (!e.splat && e.dead > 0.5) { e.splat = true; this.G.fx.splat(e.joints[3], e.joints[5], rand(0.5, 0.85)); }
    if (e.dead > life) { const u = (e.dead - life) / 0.8; e.fade = clamp01(u); for (let j = 1; j < JOINTS * 3; j += 3) e.joints[j] -= dt * 0.5; if (!e.gone) { e.gone = true; this.G.fx.wisp(e.joints[0], e.joints[1], e.joints[2], e.type.eye); } return u >= 1; }
    return false;
  }
  get corpseLife() { return this.list.length - this.alive > CORPSES ? 1.1 : 3; }

  draw() {
    for (const k in this.batches) this.batches[k].begin();
    const t = this.G.time, fx = this.G.fx, c = this.G.camera.position;
    for (const e of this.list) {
      if (e.alive) { poseUndead(e, t); if (e.state !== 'rise') fx.shadow(e.x, Math.max(0, e.y > 0.5 ? 0 : e.y), e.z, 0.62, 0.62); } else if (!e.fade) fx.shadow(e.joints[0], 0, e.joints[2], 0.7, 0.45);
      this.batches[e.type.id].add(e);
    }
    for (const k in this.batches) this.batches[k].end();
  }

  // --- combat -------------------------------------------------------------
  // Nearest body part along a ray. `skip` is a shot id: enemies already struck
  // by it are ignored, which is how piercing works.
  raycast(ox, oy, oz, dx, dy, dz, max, skip) {
    const H = this.hit; H.e = null; H.t = max;
    for (const e of this.list) {
      if (!e.alive || (skip !== undefined && e.pierced === skip)) continue; const P = e.joints, s = e.scale;
      const cx = e.x - ox, cy = e.y + 0.95 - oy, cz = e.z - oz, along = cx * dx + cy * dy + cz * dz; if (along < -1.4 || along > H.t + 1.4) continue; if (cx * cx + cy * cy + cz * cz - along * along > 1.7) continue;
      const hx = P[6] - ox, hy = P[7] + 0.01 - oy, hz = P[8] - oz, ht = hx * dx + hy * dy + hz * dz, hr = 0.158 * s, hd = hx * hx + hy * hy + hz * hz - ht * ht;
      if (ht > 0 && hd < hr * hr) { const t = ht - Math.sqrt(hr * hr - hd); if (t < H.t && t > 0) { H.e = e; H.t = t; H.head = true; H.joint = J.HEAD; } }
      this.seg(e, ox, oy, oz, dx, dy, dz, 0, 3, 0.19 * s, J.NECK); this.seg(e, ox, oy, oz, dx, dy, dz, 27, 30, 0.1 * s, J.KNL); this.seg(e, ox, oy, oz, dx, dy, dz, 30, 33, 0.085 * s, J.FTL); this.seg(e, ox, oy, oz, dx, dy, dz, 36, 39, 0.1 * s, J.KNR); this.seg(e, ox, oy, oz, dx, dy, dz, 39, 42, 0.085 * s, J.FTR);
      this.seg(e, ox, oy, oz, dx, dy, dz, 9, 12, 0.08 * s, J.SHL); this.seg(e, ox, oy, oz, dx, dy, dz, 18, 21, 0.08 * s, J.SHR);
    }
    if (!H.e) return null; H.x = ox + dx * H.t; H.y = oy + dy * H.t; H.z = oz + dz * H.t; return H;
  }
  seg(e, ox, oy, oz, dx, dy, dz, a, b, r, joint) {
    const P = e.joints; closestRaySegment(ox, oy, oz, dx, dy, dz, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], cp);
    if (cp.d2 < r * r && cp.t > 0) { const t = Math.max(0, cp.t - Math.sqrt(r * r - cp.d2)); if (t < this.hit.t) { this.hit.e = e; this.hit.t = t; this.hit.head = false; this.hit.joint = cp.s > 0.6 && joint === J.NECK ? J.NECK : joint; } }
  }

  // Finds what the crosshair is on or nearly on. `err` is the angle in radians
  // between the ray and the edge of the nearest body.
  scan(ox, oy, oz, dx, dy, dz, range, out) {
    out.e = null; out.err = 9; let score = 9;
    for (const e of this.list) {
      if (!e.alive || (e.state === 'rise' && e.rise < 0.45)) continue; const P = e.joints;
      const cx = e.x - ox, cz = e.z - oz, along = cx * dx + (e.y + 1 - oy) * dy + cz * dz; if (along < 0.2 || along > range) continue;
      closestRaySegment(ox, oy, oz, dx, dy, dz, P[0], P[1] - 0.3, P[2], P[6], P[7], P[8], cp); const dist = Math.max(0.5, cp.t), r = lerp(0.2, 0.14, cp.s) * e.scale, err = Math.max(0, Math.atan2(Math.sqrt(cp.d2) - r, dist)), sc = err + dist * 0.0016;
      if (sc < score) { const px = lerp(P[0], P[6], cp.s), py = lerp(P[1] - 0.3, P[7], cp.s), pz = lerp(P[2], P[8], cp.s); if (!this.G.world.sees(ox + dx * 0.1, oy, oz + dz * 0.1, px, py, pz) && !this.G.world.sees(ox + dx * 0.1, oy, oz + dz * 0.1, P[6], P[7], P[8])) continue; score = sc; out.e = e; out.err = err; out.dist = dist; out.x = px; out.y = py; out.z = pz; out.s = cp.s; }
    }
    return out;
  }

  // i: { x,y,z, dx,dy,dz, head, joint, knock, stagger, kind, weapon, quiet }
  damage(e, amount, i) {
    if (!e.alive) return false; const { G } = this;
    e.hp -= amount; e.flash = Math.max(e.flash, i.soft ? 0.12 : i.head ? 0.85 : 0.5);
    const k = i.knock / e.type.mass, dead = e.hp <= 0;
    e.kx += i.dx * k * 0.55; e.kz += i.dz * k * 0.55; const f = Math.min(3.4, 0.9 + k * 0.55); e.flVX += i.dx * f; e.flVZ += i.dz * f; e.twist = (e.twist || 0) * 0.5 + rand(-0.2, 0.2);
    if (i.head) { e.hdVX += i.dx * 5; e.hdVZ += i.dz * 5; }
    if (!dead && e.stagLock <= 0 && e.state !== 'vault' && e.state !== 'rise') { e.stagAcc += i.stagger * (i.head ? 2.2 : 1); if (e.stagAcc >= e.type.staggerAt) { e.stagAcc = 0; e.stagLock = e.type.staggerTime + 0.75; e.state = 'stagger'; e.t = 0; e.wind = 0; e.vx = e.vz = 0; } }
    G.fx.numbers.show(e.joints[6], e.joints[7] + 0.22, e.joints[8], amount, dead ? 2 : i.head ? 1 : 0, e);
    if (!i.quiet) G.fx.ichor(i.x, i.y, i.z, i.dx * 0.5, 0.15, i.dz * 0.5, i.head ? 7 : 4, e.type.eye);
    if (dead) this.kill(e, i, amount);
    G.events.emit('damage', e, amount, i); if (dead) G.events.emit('kill', e, i);
    return dead;
  }

  kill(e, i, amount) {
    const { G } = this; e.alive = false; this.alive--; e.dead = 0; e.splat = false; e.gone = false; e.state = 'dead'; e.acc = 0; e.wind = e.strike = 0;
    const over = clamp(amount / e.maxHp, 0.3, 2.2), k = (i.knock * 0.62 + 1.1) * (0.7 + over * 0.5) / e.type.mass;
    startRagdoll(e, e.vx * 0.8 + e.kx * 0.25, 0.4, e.vz * 0.8 + e.kz * 0.25, i.joint === undefined ? J.NECK : i.joint, i.dx * k, i.dy * k * 0.5 + 0.5 + k * 0.17, i.dz * k);
    if (i.head) { e.headless = true; G.fx.headPop(e.joints[6], e.joints[7], e.joints[8], e.type.eye); }
    G.fx.splat(e.joints[0] + i.dx * 0.7, e.joints[2] + i.dz * 0.7, rand(0.3, 0.55));
    if (Math.random() < 0.55) this.say(e, Math.random() < 0.5 ? 'die1' : 'die2', 0.6, 0.1);
  }

  // Calls fn(e, distance) for living enemies within r, nearest first when sorted.
  around(x, z, r, fn) { for (const e of this.list) if (e.alive) { const d = Math.hypot(e.x - x, e.z - z); if (d < r) fn(e, d); } }
}
const T4 = [0, 0, 0, 0];
const invl = (a, b, v) => clamp01((v - a) / (b - a));
const turn = (yaw, dx, dz, k, dt) => yaw + wrapAngle(Math.atan2(-dx, -dz) - yaw) * (1 - Math.exp(-k * dt));
