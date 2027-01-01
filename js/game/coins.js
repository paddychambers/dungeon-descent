// Gold on the floor: coins burst out of the fallen, settle, and fly to the
// player when they come close. All of them are one draw call.
import * as THREE from '../../lib/three.min.js';
import { GOLD } from '../config/shop.js';
import { characterMaterial } from '../engine/shaders.js';
import { Sculpt } from '../engine/sculpt.js';
import { clamp01, rand, TAU } from '../core/math.js';

const MAX = GOLD.max, pt = { x: 0, z: 0 }, pr = [0, 0, 0, 0];

export class Coins {
  constructor(G) {
    this.G = G; this.list = []; this.streak = 0; this.streakT = 0;
    const s = new Sculpt(5), gold = [1.0, 0.52, 0.1], rim = [1.0, 0.68, 0.24];
    s.lathe(0, 0, [[-0.016, 0.105], [0.016, 0.105]], 12, rim, { glow: 0.62 }); s.lathe(0, 0, [[-0.021, 0.074], [0.021, 0.074]], 12, gold, { glow: 0.5 });
    const g = s.build(); g.rotateX(Math.PI / 2); const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.light = A('iLight', 3); this.fx = A('iFx', 4); A('iTint', 3).array.fill(1); this.mesh = new THREE.InstancedMesh(g, characterMaterial({ rim: 1.2 }), MAX); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; G.scene.add(this.mesh);
  }
  reset() { this.list.length = 0; this.mesh.count = 0; this.streak = 0; }

  // Throws out `gold` as coins. With the floor full, the oldest coin's worth moves to the newest.
  drop(x, y, z, gold, dx = 0, dz = 0) {
    for (let left = gold; left > 0; left -= GOLD.coin) {
      let extra = 0; if (this.list.length >= MAX) extra = this.list.shift().worth; const a = rand(TAU), v = rand(0.8, 2.2);
      this.list.push({ x, y, z, vx: Math.cos(a) * v + dx, vy: rand(3, 5.2), vz: Math.sin(a) * v + dz, worth: Math.min(left, GOLD.coin) + extra, t: 0, spin: rand(TAU), rest: false, pull: 0 });
    }
  }
  // The round is over: nothing is left behind.
  gather() { for (const c of this.list) if (!c.pull) c.pull = 6; }

  // Whatever is still on its way is paid at once, before the shop opens.
  sweep() { for (const c of this.list) this.G.shop.earn(c.worth); this.list.length = 0; this.mesh.count = 0; }

  update(dt) {
    const { G } = this, p = G.player, reach = G.shop.now('magnet'), M = this.mesh.instanceMatrix.array; if ((this.streakT -= dt) < 0) this.streak = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; c.t += dt; c.spin += dt * (c.pull ? 14 : 3.4); const dx = p.x - c.x, dy = p.y + 0.9 - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz) || 0.01;
      if (c.pull && p.alive) {
        c.pull = Math.min(24, c.pull + dt * 30); const s = Math.min(d, c.pull * dt); c.x += dx / d * s; c.y += dy / d * s; c.z += dz / d * s;
        if (d < 0.55) { this.list.splice(i, 1); this.collect(c); }
        continue;
      }
      if (p.alive && c.t > 0.35 && Math.hypot(dx, dz) < reach && Math.abs(dy) < 2.4) { c.pull = 5; continue; }
      if (!c.rest) {
        c.vy -= 17 * dt; c.y += c.vy * dt; pt.x = c.x + c.vx * dt; pt.z = c.z + c.vz * dt; if (G.world.collide(pt, 0.12, c.y, 0.2, 0.05)) { c.vx *= -0.3; c.vz *= -0.3; } c.x = pt.x; c.z = pt.z;
        const f = G.world.ground(c.x, c.z, 0.05, c.y, 0.25) + 0.14; if (c.y < f && c.vy < 0) { c.y = f; if (c.vy < -1.6) { c.vy *= -0.38; c.vx *= 0.55; c.vz *= 0.55; G.audio.play('casing', { x: c.x, z: c.z, gain: 0.3, gap: 0.05, near: 3, rate: 0.8 }); } else c.rest = true; }
      } else if (c.t > GOLD.life) this.list.splice(i, 1);
    }
    let n = 0; for (const c of this.list) {
      const left = GOLD.life - c.t, k = c.pull || left > GOLD.blink ? 1 : clamp01(left * 2) * (Math.sin(left * 15) > -0.35 ? 1 : 0.25), s = k * (c.pull ? 0.9 : 1), cs = Math.cos(c.spin) * s, sn = Math.sin(c.spin) * s, j = n * 16, lift = c.rest ? 0.05 + 0.03 * Math.sin(G.time * 3 + c.x * 5) : 0;
      M[j] = cs; M[j + 1] = 0; M[j + 2] = -sn; M[j + 3] = 0; M[j + 4] = 0; M[j + 5] = s; M[j + 6] = 0; M[j + 7] = 0; M[j + 8] = sn; M[j + 9] = 0; M[j + 10] = cs; M[j + 11] = 0; M[j + 12] = c.x; M[j + 13] = c.y + lift; M[j + 14] = c.z; M[j + 15] = 1;
      G.world.probe(c.x, c.z, pr); const q = n * 3, f = n * 4, L = this.light.array, F = this.fx.array; L[q] = pr[0] + 0.1; L[q + 1] = pr[1] + 0.1; L[q + 2] = pr[2] + 0.1; F[f] = 0; F[f + 1] = 0.75 + 0.5 * Math.max(0, Math.sin(c.spin * 2)) ** 6; F[f + 2] = pr[3]; F[f + 3] = 0; n++;
    }
    this.mesh.count = n; if (n) this.mesh.instanceMatrix.needsUpdate = this.light.needsUpdate = this.fx.needsUpdate = true;
  }

  collect(c) {
    const { G } = this; this.streak = Math.min(16, this.streak + 1); this.streakT = 0.7; G.shop.earn(c.worth); G.events.emit('coin'); G.audio.play('coin', { ui: true, gain: 0.3, rate: 0.9 * 2 ** (this.streak / 16), gap: 0.035, vary: 0.01 });
    for (let i = 0; i < 2; i++) G.fx.p.add(0, c.x, c.y, c.z, rand(-1, 1), rand(0.4, 1.6), rand(-1, 1), 0.28, 0.035, 0.01, 1, 0.66, 0.2, 1, { drag: 3 });
  }
}
