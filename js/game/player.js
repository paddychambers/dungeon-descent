// The Delver: movement, health, and a fully procedural body that holds, fires,
// reloads and swaps real weapon models with both hands.
import * as THREE from '../../lib/three.min.js';
import { PLAYER } from '../config/feel.js';
import { DIM, J, JOINTS, bone, gait, ik, startRagdoll, stepRagdoll } from '../engine/rig.js';
import { U } from '../engine/shaders.js';
import { Delver, WRIST } from '../engine/delver.js';
import { Drape } from '../engine/drape.js';
import { Spring, clamp, clamp01, damp, lerp, rand, smooth, wrapAngle, TAU } from '../core/math.js';

const S = 1.0, HIP = 0.94, TRAIL = 14;
const L = new Float32Array(JOINTS * 3), pr = [0, 0, 0, 0], pt = { x: 0, z: 0 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), mat = new THREE.Matrix4(), m2 = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

export class Player {
  constructor(G, body) {
    this.G = G; this.joints = new Float32Array(JOINTS * 3); this.prev = new Float32Array(JOINTS * 3); this.scale = S;
    this.group = new THREE.Group(); G.scene.add(this.group); this.body = new Delver(body); this.group.add(this.body.group); this.mat = this.body.mat; this.keyT = 0; this.keyD = new THREE.Vector3(0, 1, 0); this.keyC = new THREE.Vector3(); this.keyE = new THREE.Vector3(); this.meshes = this.body.M; this.handQ = { L: new THREE.Quaternion(), R: new THREE.Quaternion() }; this.lastQ = new THREE.Quaternion();
    this.drape = new Drape(this.body, body); this.feet = { L: { x: 0, z: 1, lift: 0 }, R: { x: 0, z: 1, lift: 0 } }; this.plant = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, t: 1, x0: 0, z0: 0, yaw0: 0, gx: 0, gz: 0 })); this.handOff = new THREE.Vector3(); this.swordM = new THREE.Matrix4(); this.makeTrail(); this.gunX = new Spring(340, 23); this.gunR = new Spring(300, 20); this.squash = new Spring(190, 17); this.pose = { sprint: 0, reload: 0, swap: 0, melee: 0 }; this.muzzle = new THREE.Vector3(); this.eject = new THREE.Vector3(); this.reset({ x: 0, z: 0, yaw: 0 });
  }

  reset(s) {
    Object.assign(this, { x: s.x, y: 0, z: s.z, vx: 0, vy: 0, vz: 0, px: 0, pz: 0, hp: PLAYER.health, maxHp: PLAYER.health, alive: true, dead: 0, grounded: true, coyote: 0, buffer: 0, sprinting: false, strafe: 0, lastHurt: -99, sinceHurt: 99, phase: 0, speed: 0, mvX: 0, mvF: 1, hip: 0, speedMult: 1, acc: 0, melee: null, side: 1, hurtFlash: 0, air: 0, bodyYaw: s.yaw });
    this.gunX.reset(); this.gunR.reset(); this.squash.reset(); for (const k in this.pose) this.pose[k] = 0; this.trailN = 0; this.drape.reset(); this.turned = null; this.chestLag = this.bank = 0; this.planted = 1; this.turning = false; this.run = this.tuck = this.sheathing = 0; this.handOff.set(0, 0, 0); for (const t of this.plant) { t.t = 1; t.x = 1e3; }
  }

  push(x, z) { this.px += x; this.pz += z; }

  move(dt) {
    const { G } = this, I = G.input, c = G.cam, P = PLAYER; this.sinceHurt += dt; this.hurtFlash = Math.max(0, this.hurtFlash - dt * 5);
    if (!this.alive) { this.dead = Math.min(3, this.dead + dt * 1.6); this.acc = Math.min(this.acc + dt, 0.05); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; stepRagdoll(this, G.world, true); } this.x = this.joints[0]; this.z = this.joints[2]; return; }
    if (this.sinceHurt > P.regenDelay && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + P.regenRate * this.maxHp / P.health * dt);

    let mx = I.move.x, my = I.move.y; const m = Math.min(1, Math.hypot(mx, my)), sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), guns = G.guns;
    const fast = m > P.sprintAt && my > 0.55 && !guns.firing && !guns.reloading; this.sprinting = fast && !this.melee;   // a swing doesn't slow a sprint
    let sp = (fast ? P.sprint : P.walk) * this.speedMult * (my < -0.3 ? P.backpedal : 1) * (guns.firing ? P.firingSlow : 1); const k = this.grounded ? (m > 0.02 ? P.accel : P.stop) : P.airAccel;
    this.vx = damp(this.vx, (mx * cos - my * sin) * sp, k, dt); this.vz = damp(this.vz, (-mx * sin - my * cos) * sp, k, dt); this.strafe = mx;

    // Jump with a little forgiveness on both sides of the ledge.
    this.buffer = I.pressed('jump') ? P.jumpBuffer : this.buffer - dt; this.coyote = this.grounded ? P.coyote : this.coyote - dt;
    if (this.buffer > 0 && this.coyote > 0) { this.vy = P.jump; this.grounded = false; this.buffer = this.coyote = 0; this.squash.v += 1.1; G.audio.play('jump', { gain: 0.5 }); }
    this.vy -= P.gravity * dt; this.x += this.vx * dt + this.px; this.z += this.vz * dt + this.pz; this.px = this.pz = 0; this.y += this.vy * dt;
    pt.x = this.x; pt.z = this.z; G.world.collide(pt, P.radius, this.y, P.height, P.step); if (dt > 0) { const rx = (pt.x - this.x) / dt, rz = (pt.z - this.z) / dt; if (Math.abs(rx) > 0.5) this.vx += clamp(rx, -Math.abs(this.vx), Math.abs(this.vx)); if (Math.abs(rz) > 0.5) this.vz += clamp(rz, -Math.abs(this.vz), Math.abs(this.vz)); } this.x = pt.x; this.z = pt.z;
    const g = G.world.ground(this.x, this.z, P.radius, this.y, P.step), was = this.grounded;
    if (this.vy <= 0 && this.y <= g + (was ? 0.12 : 0)) { if (!was) { const v = -this.vy; this.squash.v -= Math.min(3.4, v * 0.34); G.cam.dip.v -= Math.min(2, v * 0.17); G.audio.play('land', { gain: clamp(v / 14, 0.2, 0.8) }); if (v > 5) G.fx.dust(this.x, g, this.z, 5); } this.y = g; this.vy = 0; this.grounded = true; this.air = 0; } else { this.grounded = false; this.air += dt; }

    const v = Math.hypot(this.vx, this.vz); this.speed = v; if (v > 0.2) { const ix = this.vx / v, iz = this.vz / v; this.mvX = damp(this.mvX, ix * cos - iz * sin, 14, dt); this.mvF = damp(this.mvF, -ix * sin - iz * cos, 14, dt); }
    const st = lerp(0.52, 0.42, this.pose.sprint); this.stance = st; this.stride = 0.62 + this.run * P.sprint * 0.27; const op = this.phase; if (this.grounded) this.phase += dt * v * st / this.stride;
    if (Math.floor(op * 2) !== Math.floor(this.phase * 2) && v > 1) G.audio.play(Math.floor(this.phase * 2) % 2 ? 'step1' : 'step2', { gain: this.sprinting ? 0.42 : 0.26, vary: 0.1, send: 0.35 });
  }

  hurt(amount, from) {
    const { G } = this; if (!this.alive || G.time - this.lastHurt < PLAYER.hurtGrace || G.godMode) return;
    this.lastHurt = G.time; this.sinceHurt = 0; this.hp -= amount; this.hurtFlash = 1; G.cam.shake(0.5); G.cam.recoil(-1.6, 2.4); G.audio.play('claw', { gain: 0.9, priority: true }); G.audio.play('hurt', { gain: 0.6, priority: true });
    if (from) { const d = Math.hypot(this.x - from.x, this.z - from.z) || 1; this.vx += (this.x - from.x) / d * 2.4; this.vz += (this.z - from.z) / d * 2.4; }
    G.events.emit('hurt', amount, from);
    if (this.hp <= 0 && G.shop.rise()) return;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; this.drop = { vx: this.vx * 0.5 + rand(-0.6, 0.6), vy: 1.2, vz: this.vz * 0.5 + rand(-0.6, 0.6), spin: rand(-5, 5) }; const d = from ? Math.hypot(this.x - from.x, this.z - from.z) || 1 : 1; startRagdoll(this, this.vx * 0.6, 0.6, this.vz * 0.6, J.NECK, from ? (this.x - from.x) / d * 3 : 0, 1, from ? (this.z - from.z) / d * 3 : 0); this.sheath(); G.audio.play('death', { priority: true }); G.events.emit('death', from); }
  }
  sheath() { this.melee = null; this.trailN = 0; }

  // --- body -----------------------------------------------------------------
  animate(dt) {
    const { G } = this, c = G.cam, gun = G.guns.model, P = this.joints; G.world.probe(this.x, this.z, pr); const a = this.mat.uniforms.uAmb.value; a.set(damp(a.x, pr[0] * 0.85 + 0.05, 8, dt), damp(a.y, pr[1] * 0.85 + 0.05, 8, dt), damp(a.z, pr[2] * 0.85 + 0.06, 8, dt)); this.mat.uniforms.uFx.value.set(this.hurtFlash * 0.25, 1, pr[3], 0); const bd = G.guns.meleeDef; this.edgeGlow = damp(this.edgeGlow || 0, bd.glow * (this.melee ? 1 : 0.5), this.melee ? 30 : 5, dt); this.mat.uniforms.uEdge.value.set(...bd.color).multiplyScalar(this.edgeGlow);
    // The strongest torchlight, looked up ten times a second and eased in between.
    const un = this.mat.uniforms; if ((this.keyT -= dt) <= 0) { this.keyT = 0.1; G.world.keyLight(this.x, this.y + 1.3, this.z, this.keyD, this.keyC); } const ke = 1 - Math.exp(-9 * dt), fl = 0.93 + 0.07 * Math.sin(G.time * 9.1) * Math.sin(G.time * 5.3); un.uKeyDir.value.lerp(this.keyD, ke).normalize(); this.keyE.lerp(this.keyC, ke); un.uKeyCol.value.copy(this.keyE).multiplyScalar(fl);
    this.group.visible = c.dist > 0.62; U.uLPos.value[2].set(this.x - Math.cos(c.yaw) * 0.3, this.y + 1.0, this.z + Math.sin(c.yaw) * 0.3, 6.5); U.uLCol.value[2].set(0.26, 0.135, 0.05);
    if (this.alive) this.solve(dt, gun); else this.dropGun(dt, gun.group); this.write(dt); this.trail();
  }

  solve(dt, gun) {
    const { G } = this, c = G.cam, P = this.joints, po = this.pose, guns = G.guns, yaw = c.yaw, cw = Math.cos(yaw), sw = Math.sin(yaw); this.gunX.step(dt); this.gunR.step(dt); this.squash.step(dt);
    const run = this.run = damp(this.run, clamp01(this.speed / PLAYER.sprint), 13, dt), cyc = this.phase * TAU, air = this.grounded ? 0 : 1, sprint = po.sprint = damp(po.sprint, this.sprinting ? 1 : 0, 12, dt);
    po.reload = damp(po.reload, guns.reloading ? 1 : 0, 15, dt); po.swap = damp(po.swap, guns.swapDown ? 1 : 0, 26, dt); po.melee = damp(po.melee, this.melee ? 1 : 0, 24, dt);
    // The gun is always on target. The chest follows a moment later, the hips after
    // that: towards the way we run, or, standing still, only once a turn goes too far.
    const dy = this.turned === null ? 0 : wrapAngle(yaw - this.turned); this.turned = yaw; this.chestLag = clamp(this.chestLag + dy, -0.45, 0.45) * Math.exp(-15 * dt); this.bank = damp(this.bank, clamp(dy / Math.max(dt, 0.004) * run * 0.018, -0.09, 0.09), 7, dt);
    let ang = Math.atan2(this.mvX, this.mvF); if (Math.abs(ang) > 1.9) ang = wrapAngle(ang + Math.PI); this.hip = clamp(this.hip + dy, -1.05, 1.15);
    if (this.speed > 0.4) { this.hip = damp(this.hip, clamp(ang * 0.6, -0.95, 0.95), 10, dt); this.turning = false; } else { if (Math.abs(this.hip - 0.35) > 0.55) this.turning = true; if (this.turning) { this.hip = damp(this.hip, 0.35, 9, dt); if (Math.abs(this.hip - 0.35) < 0.05) this.turning = false; } } this.planted = damp(this.planted, this.speed < 0.4 && !air ? 1 : 0, 14, dt); const hc = Math.cos(this.hip), hs = Math.sin(this.hip);
    // Legs tuck after take-off and reach down again within a few frames of landing.
    this.tuck = air ? Math.min(1, Math.max(this.tuck, 0) + dt * 6) : this.tuck * Math.exp(-20 * dt); const sq = clamp(-this.squash.x, -0.12, 0.3), py = HIP - 0.03 - sq - Math.abs(Math.sin(cyc)) * 0.035 * run + this.tuck * 0.03, sway = Math.sin(cyc) * 0.025 * run, breath = Math.sin(G.time * 1.9) * 0.006;
    L[0] = sway; L[1] = py; L[2] = -0.04 - sprint * 0.05; const lean = 0.07 + 0.12 * run * Math.max(0, this.mvF) + 0.2 * sprint - c.pitch * 0.22 + sq * 0.7 + this.gunR.x * -0.12, side = this.mvX * run * 0.07 - this.bank;
    L[3] = sway + side; L[4] = py + DIM.spine * Math.cos(lean) + breath; L[5] = L[2] + DIM.spine * Math.sin(lean); L[6] = L[3] + side * 0.4; L[7] = L[4] + DIM.head * 0.96; L[8] = L[5] + 0.045 - c.pitch * 0.05 + sprint * 0.03;
    const sm = this.melee, tw = 0.32 - sprint * 0.2 + Math.sin(cyc) * 0.1 * run * (1 - po.melee) + (sm ? Math.sin(this.swing) * 0.6 : 0) + this.chestLag, tc = Math.cos(tw), ts = Math.sin(tw);
    for (const q of [-1, 1]) {
      const sh = q < 0 ? 9 : 18, hip = q < 0 ? 27 : 36, ft = hip + 6; L[sh] = L[3] + q * DIM.shW * tc; L[sh + 1] = L[4] - 0.05 + Math.max(0, c.pitch) * 0.045; L[sh + 2] = L[5] - q * DIM.shW * ts; L[hip] = L[0] + q * DIM.hipW * hc; L[hip + 1] = py - 0.04; L[hip + 2] = L[2] - q * DIM.hipW * hs;
      const g = gait(this.phase + (q > 0 ? 0.5 : 0), this.stance || 0.5, (this.stride || 0.7) * Math.min(1, run * 2.4), (0.1 + 0.16 * sprint) * Math.min(1, run * 2.2)), idle = 1 - Math.min(1, run * 2.4), w = DIM.hipW + 0.035;
      const st = idle * (q < 0 ? 0.13 : -0.13); let fx = q * w * hc + st * hs + this.mvX * g.f, fz = -q * w * hs + st * hc + this.mvF * g.f, fy = DIM.ankle + g.y; if (this.tuck > 0.01) { const u = smooth(this.tuck), tuck = q < 0 ? 0.34 : 0.14; fy = lerp(fy, tuck + clamp(-this.vy * 0.02, -0.1, 0.05), u); fz = lerp(fz, q < 0 ? 0.16 : -0.24, u); }
      // Standing still, each foot stays where it is until the body has turned or
      // drifted away from it, then takes a step; never both at once.
      const T = this.plant[q < 0 ? 0 : 1], other = this.plant[q < 0 ? 1 : 0], wx = this.x + fx * cw - fz * sw, wz = this.z - fx * sw - fz * cw, wy = yaw - this.hip - q * (0.06 + 0.12 * idle), far = Math.hypot(wx - T.x, wz - T.z); let off = wrapAngle(wy - T.yaw);
      if (this.planted < 0.5 || far > 0.7) {
        // Moving: a foot carrying weight holds its spot however the body swerves, and
        // makes up the difference while it swings.
        const ph = this.phase + (q > 0 ? 0.5 : 0), down = !air && ph - Math.floor(ph) < this.stance, k = down ? 1 : Math.exp(-16 * dt); let ox = (T.x - (down ? wx : T.gx)) * k, oz = (T.z - (down ? wz : T.gz)) * k; const o = Math.hypot(ox, oz); if (o > 1.5) ox = oz = 0; else if (o > 0.34) { ox *= 0.34 / o; oz *= 0.34 / o; }
        T.x = wx + ox; T.z = wz + oz; T.yaw = wy; T.t = 1; off = 0;
      } else if (T.t >= 1 && other.t >= 0.6 && (far > 0.13 || Math.abs(off) > 0.42)) { T.t = 0; T.x0 = T.x; T.z0 = T.z; T.yaw0 = T.yaw; }
      if (T.t < 1) { T.t = Math.min(1, T.t + dt / 0.2); const u = smooth(T.t); T.x = lerp(T.x0, wx, u); T.z = lerp(T.z0, wz, u); T.yaw = T.yaw0 + wrapAngle(wy - T.yaw0) * u; fy += Math.sin(T.t * Math.PI) * 0.075 * this.planted; off = wrapAngle(wy - T.yaw); }
      const px = T.x - this.x, pz = T.z - this.z; T.gx = wx; T.gz = wz; fx = px * cw - pz * sw; fz = -px * sw - pz * cw; const fw = wy - off * this.planted, F = q < 0 ? this.feet.L : this.feet.R; F.x = Math.sin(fw); F.z = Math.cos(fw);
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
      this.handOff.copy(R); const th = this.swing, r = 0.56, sx = Math.sin(th) * r + 0.05, sf = Math.cos(th) * r + 0.12, sy = L[4] - 0.04 + this.swingY, w = clamp01(sm.t / 0.05); R.lerp(v1.set(this.x + sx * cw - sf * sw, this.y + sy, this.z - sx * sw - sf * cw), w); this.handOff.subVectors(R, this.handOff); this.sheathing = 1;
    } else if (this.sheathing > 0) { R.addScaledVector(this.handOff, smooth(this.sheathing)); this.sheathing = Math.max(0, this.sheathing - dt / 0.2); }
    // Hands turn with what they hold; wrists follow the hands and arms follow the wrists.
    const qr = this.handQ.R.copy(gun.group.quaternion), ql = this.handQ.L.copy(gun.group.quaternion); if (A.foreRot) ql.multiply(q3.copy(A.foreRot).slerp(q2.identity(), rl.hand));
    if (sm) { this.blade(); bone(mat.elements, 0, 0, 0, 0, -this.bx, -this.by, -this.bz, P[J.ELR * 3] - R.x, P[J.ELR * 3 + 1] - R.y, P[J.ELR * 3 + 2] - R.z, 0, 1); qr.slerp(q3.setFromRotationMatrix(mat), clamp01(sm.t / 0.05)); this.lastQ.copy(qr); } else if (this.sheathing > 0) qr.slerp(this.lastQ, smooth(this.sheathing));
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

  // After a swing the sword arcs back over the shoulder into its scabbard.
  sheathe(M, k) {
    m2.multiplyMatrices(mat.fromArray(M.chest), this.swordM); q1.setFromRotationMatrix(m2); v1.setFromMatrixPosition(m2); m2.fromArray(M.sword); q2.setFromRotationMatrix(m2); v2.setFromMatrixPosition(m2);
    v2.lerp(v1, k); v2.y += Math.sin(k * Math.PI) * 0.25; q2.slerp(q1, k); m2.makeRotationFromQuaternion(q2).setPosition(v2).toArray(M.sword);
  }

  // Direction of the blade during a swing.
  blade() { const sw = Math.sin(this.G.cam.yaw), cw = Math.cos(this.G.cam.yaw), th = this.swing - this.side * 0.45, f = Math.cos(th), r = Math.sin(th); this.bx = r * cw - f * sw; this.by = 0.18 + this.swingY * 0.6; this.bz = -r * sw - f * cw; }

  write(dt) {
    const P = this.joints, B = this.body, M = B.M, live = this.alive, cw = Math.cos(this.G.cam.yaw), sw = Math.sin(this.G.cam.yaw);
    if (live) { // The head looks exactly where the camera aims.
      const t = this.G.cam.pitch * 0.7, lift = h => smooth(clamp01((P[h * 3 + 1] - this.y - DIM.ankle) * 7)); B.pose(P, { headAt: { ux: sw * Math.sin(t), uy: Math.cos(t), uz: cw * Math.sin(t), bx: sw, by: 0, bz: cw }, feet: (this.feet.L.lift = lift(J.FTL), this.feet.R.lift = lift(J.FTR), this.feet) });
      const l = J.HAL * 3, r = J.HAR * 3; B.hand('L', this.handQ.L, P[l], P[l + 1], P[l + 2]); B.hand('R', this.handQ.R, P[r], P[r + 1], P[r + 2]);
    } else { B.pose(P, { limp: true }); B.limpHand('L', P); B.limpHand('R', P); }

    // Scabbard across the back, hilt over the left shoulder.
    const [X, Y, Z] = B.back, ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], ul = Math.hypot(ux, uy, uz) || 1; let sx = P[18] - P[9], sy = P[19] - P[10], sz = P[20] - P[11]; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const dx = ux / ul * 0.8 - sx * 0.6, dy = uy / ul * 0.8 - sy * 0.6, dz = uz / ul * 0.8 - sz * 0.6, d = 0.178, ox = P[3] + X * d - ux * 0.95 + sx * 0.2, oy = P[4] + Y * d - uy * 0.95 + sy * 0.2, oz = P[5] + Z * d - uz * 0.95 + sz * 0.2;
    bone(M.scab, 0, ox, oy, oz, ox - dx, oy - dy, oz - dz, X, Y, Z, 0, S);
    if (this.melee) { const h = M.handR; bone(M.sword, 0, h[12], h[13], h[14], h[12] - this.bx, h[13] - this.by, h[14] - this.bz, 0, 1, 0, 0, S); this.swordM.multiplyMatrices(mat.fromArray(M.chest).invert(), m2.fromArray(M.sword)); } else { const k = 0.982; bone(M.sword, 0, ox + dx * k, oy + dy * k, oz + dz * k, ox + dx * 2, oy + dy * 2, oz + dz * 2, X, Y, Z, 0, S); if (this.sheathing > 0 && live) this.sheathe(M, smooth(this.sheathing)); }
    this.drape.step(dt, P, this.y, this.G.time); B.flush();
  }

  makeTrail() {
    const g = new THREE.BufferGeometry(), idx = []; for (let i = 1; i < TRAIL; i++) { const a = i * 2 - 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)); const u = new Float32Array(TRAIL * 4); for (let i = 0; i < TRAIL; i++) u.set([i / (TRAIL - 1), 0, i / (TRAIL - 1), 1], i * 4); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(idx);
    this.trailMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 }, uC: { value: new THREE.Vector3(0.5, 0.7, 1) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vUv; uniform float uA; uniform vec3 uC; void main(){ float a = pow(vUv.x, 1.6) * smoothstep(0., .5, vUv.y) * uA; gl_FragColor = vec4(mix(uC, vec3(1.), pow(vUv.y, 3.) * vUv.x * .8) * a, 1.); }' })); this.trailMesh.frustumCulled = false; this.trailMesh.visible = false; this.trailMesh.renderOrder = 6; this.G.scene.add(this.trailMesh); this.trailN = 0;
  }
  trail() {
    const m = this.melee, T = this.trailMesh; if (!m) { T.visible = false; return; } const p = T.geometry.attributes.position, a = p.array, h = J.HAR * 3, P = this.joints; if (!this.trailN) for (let i = 0; i < TRAIL; i++) this.edge(a, i, P, h); a.copyWithin(0, 6); this.edge(a, TRAIL - 1, P, h); this.trailN++; p.needsUpdate = true; T.visible = true; T.material.uniforms.uA.value = (0.45 + 0.12 * m.def.glow) * (1 - smooth((m.t / m.def.swingTime - 0.5) / 0.5)); T.material.uniforms.uC.value.set(...m.def.color);
    if (m.def.burn) for (let i = 0; i < 3; i++) { const k = rand(0.3, 1.1) * (m.def.blade || 1), c = m.def.color; this.G.fx.p.add(0, P[h] + this.bx * k, P[h + 1] + this.by * k, P[h + 2] + this.bz * k, rand(-0.4, 0.4), rand(0.2, 1.4), rand(-0.4, 0.4), rand(0.18, 0.4), 0.06, 0.01, c[0], c[1], c[2], 0.9, { drag: 2 }); }
  }
  edge(a, i, P, h) { const j = i * 6, tip = 1.12 * (this.melee.def.blade || 1); a[j] = P[h] + this.bx * 0.25; a[j + 1] = P[h + 1] + this.by * 0.25; a[j + 2] = P[h + 2] + this.bz * 0.25; a[j + 3] = P[h] + this.bx * tip; a[j + 4] = P[h + 1] + this.by * tip; a[j + 5] = P[h + 2] + this.bz * tip; }
}
