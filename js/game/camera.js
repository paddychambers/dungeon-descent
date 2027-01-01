// Over-the-shoulder camera: collision, recoil, shake and field-of-view kicks.
import * as THREE from '../../lib/three.min.js';
import { CAMERA, FEEL } from '../config/feel.js';
import { Spring, clamp, damp, rand, DEG } from '../core/math.js';

export class CameraRig {
  constructor(G) {
    this.G = G; this.cam = G.camera; this.cam.rotation.order = 'YXZ';
    this.yaw = 0; this.pitch = 0; this.dir = new THREE.Vector3(0, 0, -1); this.pos = new THREE.Vector3();
    this.kp = new Spring(FEEL.recoilStiffness, FEEL.recoilDamping); this.ky = new Spring(FEEL.recoilStiffness, FEEL.recoilDamping);
    this.trauma = 0; this.fovKick = 0; this.dist = CAMERA.dist; this.side = CAMERA.right; this.py = 0; this.dip = new Spring(160, 18); this.sprint = 0; this.roll = 0; this.t = 0; this.w = 1; this.h = 1; this.orbit = 0;
  }
  reset(yaw) { this.yaw = yaw; this.pitch = 0; this.kp.reset(); this.ky.reset(); this.dip.reset(); this.trauma = 0; this.fovKick = 0; this.dist = CAMERA.dist; this.py = this.G.player.y; this.sprint = 0; }
  resize(w, h) {
    this.w = w; this.h = h; this.cam.aspect = w / h; this.portrait = h > w; this.shift = this.portrait ? CAMERA.lensShift : 0.02;
    this.cam.setViewOffset(w, h, 0, h * this.shift, w, h);
  }
  shake(v) { this.trauma = Math.min(1, this.trauma + v * this.G.settings.shake); }
  recoil(pitch, yaw) { this.kp.v += pitch * DEG * 26; this.ky.v += yaw * DEG * 26 * (Math.random() < 0.5 ? -1 : 1); }

  update(dt) {
    const G = this.G, p = G.player, W = G.world; this.t += dt; this.pitch = clamp(this.pitch, CAMERA.pitchMin, CAMERA.pitchMax);
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); this.dir.set(-sy * cp, Math.sin(this.pitch), -cy * cp); const d = this.dir, rx = cy, rz = -sy;
    this.py = p.grounded ? damp(this.py, p.y, 16, dt) : damp(this.py, p.y, 22, dt); this.dip.step(dt);
    const hx = p.x, hy = this.py + CAMERA.pivot + this.dip.x, hz = p.z;
    // Slide out to the shoulder, then back from it, stopping short of walls.
    let side = CAMERA.right; const s = W.raycast(hx, hy, hz, rx, 0, rz, side + 0.3, 1.5); if (s) side = Math.max(0, s.t - 0.3); this.side = damp(this.side, side, side < this.side ? 26 : 6, dt);
    const ox = hx + rx * this.side, oy = hy + CAMERA.up, oz = hz + rz * this.side; let dist = CAMERA.dist + (p.dead || 0) * 0.5;
    for (const [a, b] of RAYS) { const h = W.raycast(ox + rx * a, oy + b, oz + rz * a, -d.x, -d.y, -d.z, dist + 0.3, 1.5); if (h) dist = Math.min(dist, Math.max(0.35, h.t - 0.28)); }
    this.dist = damp(this.dist, dist, dist < this.dist ? CAMERA.pullIn : CAMERA.pushOut, dt);
    this.pos.set(ox - d.x * this.dist, Math.max(0.25, oy - d.y * this.dist), oz - d.z * this.dist);

    this.trauma = Math.max(0, this.trauma - FEEL.shakeDecay * dt); const q = this.trauma * this.trauma * FEEL.shakeMax, t = this.t * 38;
    this.sprint = damp(this.sprint, p.sprinting ? 1 : 0, 7, dt); this.fovKick = damp(this.fovKick, 0, 16, dt); this.roll = damp(this.roll, -(p.strafe || 0) * 0.012, 6, dt);
    const c = this.cam; c.position.copy(this.pos); c.rotation.set(this.pitch + this.kp.step(dt) + q * wob(t), this.yaw + this.ky.step(dt) + q * wob(t + 40), this.roll + q * 0.8 * wob(t + 90));
    const f = (this.portrait ? CAMERA.fov : CAMERA.fovLandscape) + this.sprint * CAMERA.sprintFov + this.fovKick; if (Math.abs(f - c.fov) > 0.02) { c.fov = f; c.updateProjectionMatrix(); }
    c.updateMatrixWorld(); G.audio.listen(p.x, p.y + 1.6, p.z, rx, rz);
  }

  // Slow drift around the map behind the menus.
  attract(dt) {
    this.orbit += dt * 0.05; const w = this.G.world, [cx, cz] = w.center(...w.map.focus), r = 8.2, a = this.orbit; const c = this.cam;
    c.position.set(cx + Math.sin(a) * r, 2.3 + 0.4 * Math.sin(a * 1.7), cz + Math.cos(a) * r); c.rotation.set(0.05, a + 0.42, 0); if (c.fov !== 74) { c.fov = 74; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
const RAYS = [[0, 0], [0.2, 0], [-0.2, 0], [0, -0.18]];
const wob = t => Math.sin(t) * 0.6 + Math.sin(t * 1.73 + 1.3) * 0.4;
