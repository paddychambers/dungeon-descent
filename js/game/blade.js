// What an upgraded sword does beyond cutting: fire that clings to the undead,
// and waves that fly off the swing. Numbers live in js/config/shop.js.
import * as THREE from '../../lib/three.min.js';
import { U } from '../engine/shaders.js';
import { clamp01, rand, DEG } from '../core/math.js';

const TICK = 0.35, WAVES = 5;

// A flat crescent, one metre to its tips, leading edge towards -z.
function crescent() {
  const p = [], uv = [], idx = [], N = 22; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, a = u * 78 * DEG, thick = 0.34 * (1 - u * u); p.push(Math.sin(a), 0, -Math.cos(a) + 0.35, Math.sin(a) * (1 - thick), 0, -Math.cos(a) * (1 - thick * 1.25) + 0.35); uv.push(u, 1, u, 0); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export class Blade {
  constructor(G) {
    this.G = G; const geo = crescent(); this.tipX = 0;
    this.waves = Array.from({ length: WAVES }, () => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform float uA, uTime; void main(){ float lick = .75 + .25 * sin(vUv.x * 23. + uTime * 31.) * sin(vUv.x * 11. - uTime * 17.), a = pow(vUv.y, 1.7) * smoothstep(1., .55, abs(vUv.x)) * uA * lick; gl_FragColor = vec4(mix(uC, vec3(1.), pow(vUv.y, 7.) * .75) * a * 2.1, 1.); }' }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 6; G.scene.add(m); return { m, on: false, hit: new Set() };
    });
  }
  reset() { for (const w of this.waves) { w.on = false; w.m.visible = false; } }

  // Called for every body the sword cuts.
  cut(e, M) { if (M.burn && e.alive) { e.burn = M.burn.time; e.burning = M.burn; e.burnT = Math.min(e.burnT || TICK, TICK); } }

  // Sends a wave from a point along a level direction. It passes through whatever the
  // blade has already cut: `cut` lists [distance, undead].
  throw(x, y, z, dx, dz, M, cut = []) {
    const w = this.waves.find(q => !q.on) || this.waves[0], c = M.color; Object.assign(w, { on: true, x, y, z, dx, dz, gone: 0, M }); w.hit.clear(); for (const [, e] of cut.slice(0, M.maxTargets)) w.hit.add(e); w.m.visible = true; w.m.rotation.set(0.5, Math.atan2(-dx, -dz), 0, 'YXZ'); w.m.material.uniforms.uC.value.set(...c); this.G.audio.play('swing', { gain: 0.55, rate: 0.62, x, z, near: 6 });
  }

  update(dt) {
    const { G } = this, E = G.enemies;
    for (const e of E.list) {
      if (!e.alive || !(e.burn > 0)) continue; const J = e.joints, b = e.burning, c = G.shop.color; e.burn -= dt;
      if (e.near < 16 && Math.random() < dt * 16) { const k = Math.random(); G.fx.p.add(0, J[0] + (J[6] - J[0]) * k + rand(-0.14, 0.14), J[1] - 0.2 + (J[7] - J[1]) * k, J[2] + (J[8] - J[2]) * k + rand(-0.14, 0.14), rand(-0.2, 0.2), rand(0.7, 1.7), rand(-0.2, 0.2), rand(0.25, 0.5), 0.11, 0.02, c[0], c[1], c[2], 0.8, { drag: 1 }); }
      if ((e.burnT -= dt) <= 0) { e.burnT = TICK; E.damage(e, (b.damage + b.percentHealth * e.maxHp) * TICK * G.perks.damageMult(), { x: J[3], y: J[4], z: J[5], dx: 0, dy: 0.2, dz: 0, head: false, joint: 1, knock: 0, stagger: 0, kind: 'perk', sword: true, soft: true, quiet: true, fresh: false }); }
    }
    for (const w of this.waves) {
      if (!w.on) continue; const M = w.M, W = M.wave, step = W.speed * dt, left = 1 - w.gone / W.range; w.gone += step; const nx = w.x + w.dx * step, nz = w.z + w.dz * step;
      if (left <= 0 || !G.world.sees(w.x, w.y, w.z, nx + w.dx * 0.4, w.y, nz + w.dz * 0.4)) { w.on = false; w.m.visible = false; for (let i = 0; i < 10; i++) G.fx.p.add(0, w.x - w.dz * rand(-1, 1) * W.width, w.y, w.z + w.dx * rand(-1, 1) * W.width, w.dx * 2 + rand(-1, 1), rand(0, 2), w.dz * 2 + rand(-1, 1), rand(0.2, 0.4), 0.06, 0.01, ...M.color, 1, { drag: 2 }); continue; }
      w.x = nx; w.z = nz; const wide = W.width * (0.65 + 0.35 * clamp01(w.gone / 2)), m = w.m; m.position.set(nx, w.y, nz); m.scale.set(wide, 1, wide); m.material.uniforms.uA.value = Math.min(1, left * 3); G.fx.light(1, nx, w.y, nz, 4.5, ...M.color, 0.7, 9);
      let n = 0; E.around(nx, nz, wide + 0.5, (e, d) => { if (w.hit.has(e) || e.state === 'rise' && e.rise < 0.45 || Math.abs(e.y + 0.9 - w.y) > 1.3) return; const rx = e.x - nx, rz = e.z - nz, along = rx * w.dx + rz * w.dz; if (along < -1 || along > 0.6) return; w.hit.add(e); n++; E.damage(e, (M.damage + M.percentHealth * e.maxHp) * W.share * G.perks.damageMult(), { x: e.joints[3], y: e.joints[4] - 0.15, z: e.joints[5], dx: w.dx * 0.8, dy: 0.15, dz: w.dz * 0.8, head: false, joint: 1, knock: M.knock * 0.7, stagger: M.stagger, kind: 'melee', fresh: true }); this.cut(e, M); });
      if (n) G.audio.play('slice', { x: nx, z: nz, gain: 0.7, gap: 0.05, near: 6 }); G.props.sweepUrns(nx, nz, wide, w.dx, w.dz);
    }
  }
}
