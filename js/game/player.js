// The Delver: movement, health, and a fully procedural body that holds, fires,
// reloads and swaps real weapon models with both hands.
import * as THREE from '../../lib/three.min.js';
import { PLAYER } from '../config/feel.js';
import { DIM, J, JOINTS, bone, gait, ik, startRagdoll, stepRagdoll } from '../engine/rig.js';
import { characterMaterial, U } from '../engine/shaders.js';
import { Delver, WRIST } from '../engine/delver.js';
import { Spring, clamp, clamp01, damp, lerp, rand, smooth, wrapAngle, TAU } from '../core/math.js';

const S = 1.0, HIP = 0.94, SCARF = 7, TRAIL = 14;
const L = new Float32Array(JOINTS * 3), pr = [0, 0, 0, 0], pt = { x: 0, z: 0 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), mat = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

export class Player {
  constructor(G, body) {
    this.G = G; this.joints = new Float32Array(JOINTS * 3); this.prev = new Float32Array(JOINTS * 3); this.scale = S;
    this.group = new THREE.Group(); G.scene.add(this.group); this.body = new Delver(body); this.group.add(this.body.group); this.mat = this.body.mat; this.keyT = 0; this.keyD = new THREE.Vector3(0, 1, 0); this.keyC = new THREE.Vector3(); this.keyE = new THREE.Vector3(); this.meshes = this.body.M; this.handQ = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
    this.makeScarf(); this.makeTrail(); this.gunX = new Spring(340, 23); this.gunR = new Spring(300, 20); this.squash = new Spring(190, 17); this.pose = { sprint: 0, reload: 0, swap: 0, melee: 0 }; this.muzzle = new THREE.Vector3(); this.eject = new THREE.Vector3(); this.reset({ x: 0, z: 0, yaw: 0 });
  }

  reset(s) {
    Object.assign(this, { x: s.x, y: 0, z: s.z, vx: 0, vy: 0, vz: 0, px: 0, pz: 0, hp: PLAYER.health, alive: true, dead: 0, grounded: true, coyote: 0, buffer: 0, sprinting: false, strafe: 0, lastHurt: -99, sinceHurt: 99, phase: 0, speed: 0, mvX: 0, mvF: 1, hip: 0, speedMult: 1, acc: 0, melee: null, side: 1, hurtFlash: 0, air: 0, bodyYaw: s.yaw });
    this.gunX.reset(); this.gunR.reset(); this.squash.reset(); for (const k in this.pose) this.pose[k] = 0; for (let i = 0; i < SCARF; i++) { this.sc[i].set(s.x, 1.4 - i * 0.12, s.z + 0.15); this.sp[i].copy(this.sc[i]); } this.trailN = 0;
  }

  push(x, z) { this.px += x; this.pz += z; }

  move(dt) {
    const { G } = this, I = G.input, c = G.cam, P = PLAYER; this.sinceHurt += dt; this.hurtFlash = Math.max(0, this.hurtFlash - dt * 5);
    if (!this.alive) { this.dead = Math.min(3, this.dead + dt * 1.6); this.acc = Math.min(this.acc + dt, 0.05); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; stepRagdoll(this, G.world, true); } this.x = this.joints[0]; this.z = this.joints[2]; return; }
    if (this.sinceHurt > P.regenDelay && this.hp < P.health) this.hp = Math.min(P.health, this.hp + P.regenRate * dt);

    let mx = I.move.x, my = I.move.y; const m = Math.min(1, Math.hypot(mx, my)), sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), guns = G.guns;
    this.sprinting = m > P.sprintAt && my > 0.55 && !guns.firing && !this.melee && !guns.reloading;
    let sp = (this.sprinting ? P.sprint : P.walk) * this.speedMult * (my < -0.3 ? P.backpedal : 1) * (guns.firing ? P.firingSlow : 1); const k = this.grounded ? (m > 0.02 ? P.accel : P.stop) : P.airAccel;
    this.vx = damp(this.vx, (mx * cos - my * sin) * sp, k, dt); this.vz = damp(this.vz, (-mx * sin - my * cos) * sp, k, dt); this.strafe = mx;

    // Jump with a little forgiveness on both sides of the ledge.
    this.buffer = I.pressed('jump') ? P.jumpBuffer : this.buffer - dt; this.coyote = this.grounded ? P.coyote : this.coyote - dt;
    if (this.buffer > 0 && this.coyote > 0) { this.vy = P.jump; this.grounded = false; this.buffer = this.coyote = 0; this.squash.v += 1.1; G.audio.play('jump', { gain: 0.5 }); }
    this.vy -= P.gravity * dt; this.x += this.vx * dt + this.px; this.z += this.vz * dt + this.pz; this.px = this.pz = 0; this.y += this.vy * dt;
    pt.x = this.x; pt.z = this.z; G.world.collide(pt, P.radius, this.y, P.height, P.step); if (dt > 0) { const rx = (pt.x - this.x) / dt, rz = (pt.z - this.z) / dt; if (Math.abs(rx) > 0.5) this.vx += clamp(rx, -Math.abs(this.vx), Math.abs(this.vx)); if (Math.abs(rz) > 0.5) this.vz += clamp(rz, -Math.abs(this.vz), Math.abs(this.vz)); } this.x = pt.x; this.z = pt.z;
    const g = G.world.ground(this.x, this.z, P.radius, this.y, P.step), was = this.grounded;
    if (this.vy <= 0 && this.y <= g + (was ? 0.12 : 0)) { if (!was) { const v = -this.vy; this.squash.v -= Math.min(3.4, v * 0.34); G.cam.dip.v -= Math.min(2, v * 0.17); G.audio.play('land', { gain: clamp(v / 14, 0.2, 0.8) }); if (v > 5) G.fx.dust(this.x, g, this.z, 5); } this.y = g; this.vy = 0; this.grounded = true; this.air = 0; } else { this.grounded = false; this.air += dt; }

    const v = Math.hypot(this.vx, this.vz); this.speed = v; if (v > 0.2) { const ix = this.vx / v, iz = this.vz / v; this.mvX = damp(this.mvX, ix * cos - iz * sin, 14, dt); this.mvF = damp(this.mvF, -ix * sin - iz * cos, 14, dt); }
    const st = this.sprinting ? 0.42 : 0.52; this.stance = st; this.stride = 0.62 + v * 0.27; const op = this.phase; if (this.grounded) this.phase += dt * v * st / this.stride;
    if (Math.floor(op * 2) !== Math.floor(this.phase * 2) && v > 1) G.audio.play(Math.floor(this.phase * 2) % 2 ? 'step1' : 'step2', { gain: this.sprinting ? 0.42 : 0.26, vary: 0.1, send: 0.35 });
  }

  hurt(amount, from) {
    const { G } = this; if (!this.alive || G.time - this.lastHurt < PLAYER.hurtGrace || G.godMode) return;
    this.lastHurt = G.time; this.sinceHurt = 0; this.hp -= amount; this.hurtFlash = 1; G.cam.shake(0.5); G.cam.recoil(-1.6, 2.4); G.audio.play('claw', { gain: 0.9, priority: true }); G.audio.play('hurt', { gain: 0.6, priority: true });
    if (from) { const d = Math.hypot(this.x - from.x, this.z - from.z) || 1; this.vx += (this.x - from.x) / d * 2.4; this.vz += (this.z - from.z) / d * 2.4; }
    G.events.emit('hurt', amount, from);
    if (this.hp <= 0) { this.hp = 0; this.alive = false; this.drop = { vx: this.vx * 0.5 + rand(-0.6, 0.6), vy: 1.2, vz: this.vz * 0.5 + rand(-0.6, 0.6), spin: rand(-5, 5) }; const d = from ? Math.hypot(this.x - from.x, this.z - from.z) || 1 : 1; startRagdoll(this, this.vx * 0.6, 0.6, this.vz * 0.6, J.NECK, from ? (this.x - from.x) / d * 3 : 0, 1, from ? (this.z - from.z) / d * 3 : 0); this.sheath(); G.audio.play('death', { priority: true }); G.events.emit('death', from); }
  }
  sheath() { this.melee = null; this.trailN = 0; }

  // --- body -----------------------------------------------------------------
  animate(dt) {
    const { G } = this, c = G.cam, gun = G.guns.model, P = this.joints; G.world.probe(this.x, this.z, pr); const a = this.mat.uniforms.uAmb.value; a.set(damp(a.x, pr[0] * 0.85 + 0.05, 8, dt), damp(a.y, pr[1] * 0.85 + 0.05, 8, dt), damp(a.z, pr[2] * 0.85 + 0.06, 8, dt)); this.mat.uniforms.uFx.value.set(this.hurtFlash * 0.25, 1, pr[3], 0);
    // The strongest torchlight, looked up ten times a second and eased in between.
    const un = this.mat.uniforms; if ((this.keyT -= dt) <= 0) { this.keyT = 0.1; G.world.keyLight(this.x, this.y + 1.3, this.z, this.keyD, this.keyC); } const ke = 1 - Math.exp(-9 * dt), fl = 0.93 + 0.07 * Math.sin(G.time * 9.1) * Math.sin(G.time * 5.3); un.uKeyDir.value.lerp(this.keyD, ke).normalize(); this.keyE.lerp(this.keyC, ke); un.uKeyCol.value.copy(this.keyE).multiplyScalar(fl);
    this.group.visible = c.dist > 0.62; U.uLPos.value[2].set(this.x - Math.cos(c.yaw) * 0.3, this.y + 1.0, this.z + Math.sin(c.yaw) * 0.3, 6.5); U.uLCol.value[2].set(0.26, 0.135, 0.05);
    if (this.alive) this.solve(dt, gun); else this.dropGun(dt, gun.group); this.write(); this.scarf(dt); this.trail();
  }

  solve(dt, gun) {
    const { G } = this, c = G.cam, P = this.joints, po = this.pose, guns = G.guns, yaw = c.yaw, cw = Math.cos(yaw), sw = Math.sin(yaw); this.gunX.step(dt); this.gunR.step(dt); this.squash.step(dt);
    const run = clamp01(this.speed / PLAYER.sprint), cyc = this.phase * TAU, air = this.grounded ? 0 : 1, sprint = po.sprint = damp(po.sprint, this.sprinting ? 1 : 0, 12, dt);
    po.reload = damp(po.reload, guns.reloading ? 1 : 0, 15, dt); po.swap = damp(po.swap, guns.swapDown ? 1 : 0, 26, dt); po.melee = damp(po.melee, this.melee ? 1 : 0, 24, dt);
    // Hips turn towards the way we are running; the chest stays on target.
    let ang = Math.atan2(this.mvX, this.mvF); if (Math.abs(ang) > 1.9) ang = wrapAngle(ang + Math.PI); this.hip = damp(this.hip, this.speed > 0.4 ? clamp(ang * 0.6, -0.95, 0.95) : 0.35, 10, dt); const hc = Math.cos(this.hip), hs = Math.sin(this.hip);
    const sq = clamp(-this.squash.x, -0.12, 0.3), py = HIP - 0.03 - sq - Math.abs(Math.sin(cyc)) * 0.035 * run + air * 0.03, sway = Math.sin(cyc) * 0.025 * run, breath = Math.sin(G.time * 1.9) * 0.006;
    L[0] = sway; L[1] = py; L[2] = -0.04 - sprint * 0.05; const lean = 0.07 + 0.12 * run * Math.max(0, this.mvF) + 0.2 * sprint - c.pitch * 0.22 + sq * 0.7 + this.gunR.x * -0.12, side = this.mvX * run * 0.07;
    L[3] = sway + side; L[4] = py + DIM.spine * Math.cos(lean) + breath; L[5] = L[2] + DIM.spine * Math.sin(lean); L[6] = L[3] + side * 0.4; L[7] = L[4] + DIM.head * 0.96; L[8] = L[5] + 0.045 - c.pitch * 0.05 + sprint * 0.03;
    const sm = this.melee, tw = 0.32 - sprint * 0.2 + Math.sin(cyc) * 0.1 * run * (1 - po.melee) + (sm ? Math.sin(this.swing) * 0.6 : 0), tc = Math.cos(tw), ts = Math.sin(tw);
    for (const q of [-1, 1]) {
      const sh = q < 0 ? 9 : 18, hip = q < 0 ? 27 : 36, ft = hip + 6; L[sh] = L[3] + q * DIM.shW * tc; L[sh + 1] = L[4] - 0.05; L[sh + 2] = L[5] - q * DIM.shW * ts; L[hip] = L[0] + q * DIM.hipW * hc; L[hip + 1] = py - 0.04; L[hip + 2] = L[2] - q * DIM.hipW * hs;
      const g = gait(this.phase + (q > 0 ? 0.5 : 0), this.stance || 0.5, (this.stride || 0.7) * Math.min(1, run * 2.4), (0.1 + 0.16 * sprint) * Math.min(1, run * 2.2)), idle = 1 - Math.min(1, run * 2.4), w = DIM.hipW + 0.035;
      let fx = q * w * hc + this.mvX * g.f, fz = -q * w * hs + this.mvF * g.f + idle * (q < 0 ? 0.13 : -0.13), fy = DIM.ankle + g.y; if (air) { const u = smooth(clamp01(this.air * 6)), tuck = q < 0 ? 0.34 : 0.14; fy = lerp(fy, tuck + clamp(-this.vy * 0.02, -0.1, 0.05), u); fz = lerp(fz, q < 0 ? 0.16 : -0.24, u); }
      L[ft] = fx; L[ft + 1] = fy; L[ft + 2] = fz; ik(L, hip / 3, hip / 3 + 1, ft / 3, DIM.thigh, DIM.shin, hs * 0.8 + q * 0.12, 0.15, hc);
    }
    for (let i = 0; i < JOINTS * 3; i += 3) { if (i === 12 || i === 15 || i === 21 || i === 24) continue; const x = L[i], f = L[i + 2]; P[i] = this.x + x * cw - f * sw; P[i + 1] = this.y + L[i + 1]; P[i + 2] = this.z - x * sw - f * cw; }

    // Weapon in hand. Offsets for each pose are blended, then the hands follow.
    const A = gun.anchors, cpit = Math.cos(c.pitch), spit = Math.sin(c.pitch), bx = 0.2 + po.reload * 0.13 - sprint * 0.1 - po.melee * 0.44, bob = Math.sin(cyc * 2) * 0.012 * run;
    const reach = A.hold - this.gunX.x - sprint * 0.1 + po.reload * 0.02 - po.melee * 0.16, up = -0.075 - sprint * 0.2 + po.reload * (0.05 + guns.reloadPose.lift) - po.swap * 0.34 - po.melee * 0.33 + bob; const lx = L[3] + bx, ly = L[4] + up * cpit + reach * spit, lf = L[5] + reach * cpit - up * spit * 0.6;
    const gp = gun.group.position.set(this.x + lx * cw - lf * sw, this.y + ly, this.z - lx * sw - lf * cw); const t = G.guns.target; v1.set(t.x - gp.x, t.y - gp.y - 0.08, t.z - gp.z); const gy = Math.atan2(-v1.x, -v1.z), gpit = Math.atan2(v1.y, Math.hypot(v1.x, v1.z)), near = clamp01((v1.length() - 0.8) / 1.5);
    e1.set(lerp(c.pitch, gpit, near), yaw + wrapAngle(gy - yaw) * near, 0); q1.setFromEuler(e1); const rl = guns.reloadPose; e1.set(this.gunR.x - sprint * 0.62 + po.reload * (0.42 + rl.tilt) - po.swap * 0.95 - po.melee * 0.75, sprint * 0.85 + po.reload * (0.62 + rl.turn), -po.reload * (0.5 + rl.roll) + sprint * 0.25 - this.gunR.x * 0.25); gun.group.quaternion.copy(q1).multiply(q2.setFromEuler(e1)); gun.group.updateMatrixWorld(true);
    gun.group.localToWorld(this.muzzle.copy(A.muzzle)); gun.group.localToWorld(this.eject.copy(A.eject));

    const rh = J.HAR * 3, lh = J.HAL * 3; let R = v2.copy(gp); const F = v3;
    if (rl.hand > 0) { gun.group.localToWorld(F.copy(rl.toSlide ? A.slide : A.mag)); const f0 = gun.group.localToWorld(v1.copy(A.fore)); F.lerpVectors(f0, F, rl.hand); if (rl.belt > 0) { v1.set(this.x + (-0.17) * cw - 0.1 * sw, this.y + HIP + 0.02, this.z + 0.17 * sw - 0.1 * cw); F.lerp(v1, rl.belt); } } else gun.group.localToWorld(F.copy(A.fore));
    if (guns.pumpT > 0) F.addScaledVector(v1.set(sw, 0, cw), Math.sin(guns.pumpT * Math.PI) * 0.13);
    if (po.melee > 0.02) { gun.group.localToWorld(v1.set(0, 0, 0)); F.lerp(v1, po.melee); }
    if (sm) { // Sword: the hand sweeps an arc across the body.
      const th = this.swing, r = 0.56, sx = Math.sin(th) * r + 0.05, sf = Math.cos(th) * r + 0.12, sy = L[4] - 0.04 + this.swingY, w = clamp01(sm.t / 0.05); R.lerp(v1.set(this.x + sx * cw - sf * sw, this.y + sy, this.z - sx * sw - sf * cw), w);
    }
    // Hands turn with what they hold; wrists follow the hands and arms follow the wrists.
    const qr = this.handQ.R.copy(gun.group.quaternion), ql = this.handQ.L.copy(gun.group.quaternion); if (A.foreRot) ql.multiply(q3.copy(A.foreRot).slerp(q2.identity(), rl.hand));
    if (sm) { this.blade(); bone(mat.elements, 0, 0, 0, 0, -this.bx, -this.by, -this.bz, P[J.ELR * 3] - R.x, P[J.ELR * 3 + 1] - R.y, P[J.ELR * 3 + 2] - R.z, 0, 1); qr.slerp(q3.setFromRotationMatrix(mat), clamp01(sm.t / 0.05)); }
    R.add(v1.copy(WRIST.R).applyQuaternion(qr)); F.add(v1.copy(WRIST.L).applyQuaternion(ql));
    P[rh] = R.x; P[rh + 1] = R.y; P[rh + 2] = R.z; P[lh] = F.x; P[lh + 1] = F.y; P[lh + 2] = F.z; const back = 0.35;
    ik(P, J.SHR, J.ELR, J.HAR, DIM.upper, DIM.fore, cw * 0.55 + sw * back, -1, -sw * 0.55 + cw * back); ik(P, J.SHL, J.ELL, J.HAL, DIM.upper, DIM.fore, -cw * 0.55 + sw * back, -0.9, sw * 0.55 + cw * back);
  }

  // The gun leaves the hand on death: it tumbles, bounces once and lies flat.
  dropGun(dt, g) {
    const d = this.drop, f = this.G.world.ground(g.position.x, g.position.z, 0.05, g.position.y, 0.3) + 0.05; d.vy -= 16 * dt; g.position.x += d.vx * dt; g.position.z += d.vz * dt; g.position.y += d.vy * dt; g.rotateX(d.spin * dt);
    if (g.position.y < f) { g.position.y = f; if (d.vy < -1.5) { d.vy *= -0.3; d.spin *= 0.4; this.G.audio.play('shell', { gain: 0.5 }); } else d.vy = d.spin = 0; d.vx *= 0.5; d.vz *= 0.5; e1.setFromQuaternion(g.quaternion); e1.set(0, e1.y, 1.5); g.quaternion.slerp(q1.setFromEuler(e1), 1 - Math.exp(-18 * dt)); }
  }

  startSwing(def) { this.side = -this.side; this.melee = { t: 0, def, hit: false }; this.trailN = 0; this.setSwing(0); }
  setSwing(t) { const u = clamp01(t), k = u < 0.14 ? -0.12 * Math.sin(u / 0.14 * Math.PI) : smooth((u - 0.14) / 0.56), s = this.side; this.swing = s * lerp(1.95, -1.75, clamp(k, -0.2, 1)); this.swingY = lerp(0.3, -0.24, clamp01(k)) * (s > 0 ? 1 : 0.6) + (s > 0 ? 0 : -0.05); }

  // Direction of the blade during a swing.
  blade() { const sw = Math.sin(this.G.cam.yaw), cw = Math.cos(this.G.cam.yaw), th = this.swing - this.side * 0.45, f = Math.cos(th), r = Math.sin(th); this.bx = r * cw - f * sw; this.by = 0.18 + this.swingY * 0.6; this.bz = -r * sw - f * cw; }

  write() {
    const P = this.joints, B = this.body, M = B.M, live = this.alive, cw = Math.cos(this.G.cam.yaw), sw = Math.sin(this.G.cam.yaw);
    if (live) { // The head looks exactly where the camera aims.
      const t = this.G.cam.pitch * 0.7, lift = h => clamp((P[h * 3 + 1] - this.y - DIM.ankle) * 2.4, 0, 0.9) * 2; B.pose(P, { headAt: { ux: sw * Math.sin(t), uy: Math.cos(t), uz: cw * Math.sin(t), bx: sw, by: 0, bz: cw }, feet: { L: lift(J.FTL), R: lift(J.FTR) } });
      const l = J.HAL * 3, r = J.HAR * 3; B.hand('L', this.handQ.L, P[l], P[l + 1], P[l + 2]); B.hand('R', this.handQ.R, P[r], P[r + 1], P[r + 2]);
    } else { B.pose(P, { limp: true }); B.limpHand('L', P); B.limpHand('R', P); }
    B.hairStill();

    // Scabbard across the back, hilt over the left shoulder.
    const [X, Y, Z] = B.back, ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], ul = Math.hypot(ux, uy, uz) || 1; let sx = P[18] - P[9], sy = P[19] - P[10], sz = P[20] - P[11]; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const dx = ux / ul * 0.8 - sx * 0.6, dy = uy / ul * 0.8 - sy * 0.6, dz = uz / ul * 0.8 - sz * 0.6, d = 0.178, ox = P[3] + X * d - ux * 0.95 + sx * 0.2, oy = P[4] + Y * d - uy * 0.95 + sy * 0.2, oz = P[5] + Z * d - uz * 0.95 + sz * 0.2;
    bone(M.scab, 0, ox, oy, oz, ox - dx, oy - dy, oz - dz, X, Y, Z, 0, S);
    if (this.melee) { const h = M.handR; bone(M.sword, 0, h[12], h[13], h[14], h[12] - this.bx, h[13] - this.by, h[14] - this.bz, 0, 1, 0, 0, S); } else { const k = 0.982; bone(M.sword, 0, ox + dx * k, oy + dy * k, oz + dz * k, ox + dx * 2, oy + dy * 2, oz + dz * 2, X, Y, Z, 0, S); }
    B.flush();
  }

  makeScarf() {
    this.sc = Array.from({ length: SCARF }, () => new THREE.Vector3()); this.sp = Array.from({ length: SCARF }, () => new THREE.Vector3()); const g = new THREE.BufferGeometry(), n = SCARF * 2, idx = [], col = new Float32Array(n * 4); for (let i = 0; i < SCARF; i++) { const k = 1 - i / SCARF * 0.45; for (const s of [0, 1]) col.set([0.85 * k, 0.2 * k, 0.045 * k, 0.05], (i * 2 + s) * 4); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx); this.scarfMesh = new THREE.Mesh(g, characterMaterial({ side: THREE.DoubleSide, rim: 0.6 })); this.scarfMesh.frustumCulled = false; this.group.add(this.scarfMesh);
  }
  scarf(dt) {
    const P = this.joints, C = this.sc, Q = this.sp, M = this.meshes.chest; const bx = M[8], bz = M[10], rx = M[0], rz = M[2]; C[0].set(P[3] + bx * 0.17 - rx * 0.05, P[4] + 0.07, P[5] + bz * 0.17 - rz * 0.05); const t = this.G.time, h = Math.min(dt, 1 / 30), r = 0.115;
    for (let i = 1; i < SCARF; i++) { const c = C[i], q = Q[i], vx = (c.x - q.x) * 0.93, vy = (c.y - q.y) * 0.93, vz = (c.z - q.z) * 0.93; q.copy(c); const w = Math.sin(t * 3.1 + i * 0.9) * 1.6 + Math.sin(t * 7.3 + i) * 0.7; c.x += vx + (bx * 1.5 + rx * w) * h * h * 3; c.y += vy - 8 * h * h; c.z += vz + (bz * 1.5 + rz * w) * h * h * 3; }
    for (let k = 0; k < 3; k++) for (let i = 1; i < SCARF; i++) { const a = C[i - 1], b = C[i]; v1.subVectors(b, a); const d = v1.length() || 1e-4; b.addScaledVector(v1, (r - d) / d); if (i > 1) a.addScaledVector(v1, -(r - d) / d * 0.3); const ex = b.x - P[0], ez = b.z - P[2], s = ex * bx + ez * bz; if (b.y < P[4] && s < 0.2) { b.x += bx * (0.2 - s); b.z += bz * (0.2 - s); } }
    const g = this.scarfMesh.geometry, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < SCARF; i++) { const w = 0.055 + i * 0.008, c = C[i], tw = Math.sin(t * 2.4 + i * 0.7) * 0.4, ax = rx * Math.cos(tw), ay = Math.sin(tw), az = rz * Math.cos(tw); p.setXYZ(i * 2, c.x - ax * w, c.y - ay * w, c.z - az * w); p.setXYZ(i * 2 + 1, c.x + ax * w, c.y + ay * w, c.z + az * w); n.setXYZ(i * 2, bx, 0.45, bz); n.setXYZ(i * 2 + 1, bx, 0.45, bz); } p.needsUpdate = n.needsUpdate = true; this.scarfMesh.material.uniforms.uAmb.value.copy(this.mat.uniforms.uAmb.value);
  }

  makeTrail() {
    const g = new THREE.BufferGeometry(), idx = []; for (let i = 1; i < TRAIL; i++) { const a = i * 2 - 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)); const u = new Float32Array(TRAIL * 4); for (let i = 0; i < TRAIL; i++) u.set([i / (TRAIL - 1), 0, i / (TRAIL - 1), 1], i * 4); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(idx);
    this.trailMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ float a = pow(vUv.x, 1.6) * smoothstep(0., .5, vUv.y) * uA; gl_FragColor = vec4(mix(vec3(1., .45, .12), vec3(1., .95, .85), pow(vUv.y, 3.) * vUv.x) * a, 1.); }' })); this.trailMesh.frustumCulled = false; this.trailMesh.visible = false; this.trailMesh.renderOrder = 6; this.G.scene.add(this.trailMesh); this.trailN = 0;
  }
  trail() {
    const m = this.melee, T = this.trailMesh; if (!m) { T.visible = false; return; } const p = T.geometry.attributes.position, a = p.array, h = J.HAR * 3, P = this.joints; if (!this.trailN) for (let i = 0; i < TRAIL; i++) this.edge(a, i, P, h); a.copyWithin(0, 6); this.edge(a, TRAIL - 1, P, h); this.trailN++; p.needsUpdate = true; T.visible = true; T.material.uniforms.uA.value = 0.55 * (1 - smooth((m.t - 0.2) / 0.2));
  }
  edge(a, i, P, h) { const j = i * 6; a[j] = P[h] + this.bx * 0.25; a[j + 1] = P[h + 1] + this.by * 0.25; a[j + 2] = P[h + 2] + this.bz * 0.25; a[j + 3] = P[h] + this.bx * 1.12; a[j + 4] = P[h + 1] + this.by * 1.12; a[j + 5] = P[h + 2] + this.bz * 1.12; }
}
