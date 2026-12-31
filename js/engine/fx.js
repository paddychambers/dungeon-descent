// All visual effects. Everything is pooled: one draw call each for particles,
// flat quads (decals, shadows, shockwaves), damage numbers, debris and flames.
import * as THREE from '../../lib/three.min.js';
import { spriteAtlas } from './textures.js';
import { characterMaterial, U } from './shaders.js';
import { Sculpt } from './sculpt.js';
import { QUALITY } from '../config/feel.js';
import { rand, lerp, clamp01, TAU } from '../core/math.js';

const PREMULT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const TILE = `vec2 tileUv(vec2 uv, float t){ return (vec2(mod(t, 4.), 1. - floor(t / 4.)) + uv) * vec2(.25, .5); }`;
const OUT = `\n#include <colorspace_fragment>\n`;   // includes must start a line

function quadGeometry(buffer, attrs, stride) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const ib = new THREE.InstancedInterleavedBuffer(buffer, stride, 1); ib.setUsage(THREE.DynamicDrawUsage);
  let o = 0; for (const [n, s] of attrs) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o)); o += s; }
  g.instanceCount = 0;
  return [g, ib];
}
function upload(ib, floats) { ib.clearUpdateRanges(); ib.addUpdateRange(0, floats); ib.needsUpdate = true; }

const MAXP = 820, PS = 14;
class Particles {
  constructor(scene, atlas) {
    this.n = 0; this.limit = 520;
    const f = n => new Float32Array(MAXP * n);
    this.d = f(20); // x y z vx vy vz life max size0 size1 r g b a grav drag rot spin stretch add
    this.tile = new Uint8Array(MAXP); this.buf = f(PS);
    const [g, ib] = quadGeometry(this.buf, [['iPos', 3], ['iVel', 3], ['iCol', 4], ['iMisc', 4]], PS); this.g = g; this.ib = ib;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas } }, ...PREMULT,
      vertexShader: `attribute vec3 iPos, iVel; attribute vec4 iCol, iMisc; varying vec2 vUv; varying vec4 vC; varying float vA; ${TILE}
        void main(){ vec4 v = viewMatrix * vec4(iPos, 1.); vec3 s = mat3(viewMatrix) * iVel; float l = length(s); vec2 c = position.xy;
          if (l > .004) { vec3 a = s / l; vec3 p = cross(a, normalize(v.xyz)); float pl = length(p); p = pl > .05 ? p / pl : vec3(1.,0.,0.); v.xyz += a * c.y * (l * .5 + iMisc.x * .5) + p * c.x * iMisc.x; }
          else { float cs = cos(iMisc.y), sn = sin(iMisc.y); v.xy += vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * iMisc.x; }
          vUv = tileUv(c * .5 + .5, iMisc.z); vC = iCol; vA = iMisc.w; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vA; void main(){ float a = texture2D(map, vUv).a * vC.a; gl_FragColor = vec4(vC.rgb, 1.); ${OUT} gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - vA)); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  add(tile, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, o) {
    if (this.n >= this.limit) { if (!o || !o.must) return; this.n = this.limit - 1; }
    const i = this.n++, d = this.d, k = i * 20; this.tile[i] = tile;
    d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = vx; d[k + 4] = vy; d[k + 5] = vz; d[k + 6] = d[k + 7] = life; d[k + 8] = s0; d[k + 9] = s1; d[k + 10] = r; d[k + 11] = g; d[k + 12] = b; d[k + 13] = a;
    d[k + 14] = o && o.grav || 0; d[k + 15] = o && o.drag || 0; d[k + 16] = o && o.rot !== undefined ? o.rot : rand(TAU); d[k + 17] = o && o.spin || 0; d[k + 18] = o && o.stretch || 0; d[k + 19] = o && o.add !== undefined ? o.add : 1;
  }
  update(dt) {
    const d = this.d, B = this.buf; let n = this.n;
    for (let i = 0; i < n; i++) {
      let k = i * 20;
      if ((d[k + 6] -= dt) <= 0) { n--; if (i !== n) { d.copyWithin(k, n * 20, n * 20 + 20); this.tile[i] = this.tile[n]; } i--; continue; }
      const beam = d[k + 18] < 0;
      if (!beam) {
        const dr = Math.exp(-d[k + 15] * dt); d[k + 3] *= dr; d[k + 4] = d[k + 4] * dr - d[k + 14] * dt; d[k + 5] *= dr;
        d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt; d[k + 16] += d[k + 17] * dt;
        if (d[k + 1] < 0.02 && d[k + 14] > 0) { d[k + 1] = 0.02; d[k + 4] *= -0.32; d[k + 3] *= 0.5; d[k + 5] *= 0.5; }
      }
      const u = d[k + 6] / d[k + 7], j = i * PS, st = beam ? 1 : d[k + 18];
      B[j] = d[k]; B[j + 1] = d[k + 1]; B[j + 2] = d[k + 2]; B[j + 3] = d[k + 3] * st; B[j + 4] = d[k + 4] * st; B[j + 5] = d[k + 5] * st;
      B[j + 6] = d[k + 10]; B[j + 7] = d[k + 11]; B[j + 8] = d[k + 12]; B[j + 9] = d[k + 13] * (u < 0.6 ? u / 0.6 : 1);
      B[j + 10] = lerp(d[k + 9], d[k + 8], u); B[j + 11] = d[k + 16]; B[j + 12] = this.tile[i]; B[j + 13] = d[k + 19];
    }
    this.n = n; this.g.instanceCount = n; if (n) upload(this.ib, n * PS);
  }
}

const QS = 16;
class Quads {
  constructor(scene, atlas, max, order) {
    this.max = max; this.limit = max; this.buf = new Float32Array(max * QS); this.i = 0; this.count = 0; this.dirty = false;
    const [g, ib] = quadGeometry(this.buf, [['iPos', 3], ['iU', 3], ['iV', 3], ['iCol', 4], ['iT', 3]], QS); this.g = g; this.ib = ib;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas }, uTime: U.uTime, uFogDensity: U.uFogDensity }, ...PREMULT, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `attribute vec3 iPos, iU, iV, iT; attribute vec4 iCol; varying vec2 vUv; varying vec4 vC; uniform float uTime, uFogDensity; ${TILE}
        void main(){ vec3 p = iPos + iU * position.x + iV * position.y; vUv = tileUv(position.xy * .5 + .5, iT.x); float age = iT.z > 0. ? clamp((iT.y + iT.z - uTime) / 1.5, 0., 1.) : 1.;
          float d = distance(p, cameraPosition) * uFogDensity; vC = iCol * age * exp(-d * d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (age <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ gl_FragColor = vec4(vC.rgb, 1.); ${OUT} gl_FragColor = vec4(gl_FragColor.rgb, vC.a) * texture2D(map, vUv).a; }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  put(i, tile, x, y, z, ux, uy, uz, vx, vy, vz, r, g, b, a, birth, life) {
    const B = this.buf, j = i * QS;
    B[j] = x; B[j + 1] = y; B[j + 2] = z; B[j + 3] = ux; B[j + 4] = uy; B[j + 5] = uz; B[j + 6] = vx; B[j + 7] = vy; B[j + 8] = vz; B[j + 9] = r; B[j + 10] = g; B[j + 11] = b; B[j + 12] = a; B[j + 13] = tile; B[j + 14] = birth; B[j + 15] = life;
  }
  // Persistent decal lying on a surface with the given normal.
  decal(tile, x, y, z, nx, ny, nz, size, r, g, b, a, life) {
    let ux = Math.abs(ny) > 0.9 ? 1 : nz, uy = 0, uz = Math.abs(ny) > 0.9 ? 0 : -nx; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, t = rand(TAU), c = Math.cos(t) * size, s = Math.sin(t) * size;
    this.put(this.i, tile, x + nx * 0.012, y + ny * 0.012, z + nz * 0.012, ux * c + vx * s, uy * c + vy * s, uz * c + vz * s, vx * c - ux * s, vy * c - uy * s, vz * c - uz * s, r, g, b, a, U.uTime.value, life);
    this.i = (this.i + 1) % this.limit; this.count = Math.min(this.limit, Math.max(this.count, this.i || this.limit)); this.dirty = true;
  }
  flush() { if (this.dirty) { this.g.instanceCount = this.count; upload(this.ib, this.count * QS); this.dirty = false; } }
  // Per-frame flat quads on the ground.
  begin() { this.count = 0; }
  flat(tile, x, y, z, sx, sz, r, g, b, a) { if (this.count < this.max) this.put(this.count++, tile, x, y, z, sx, 0, 0, 0, 0, sz, r, g, b, a, 0, 0); }
  end() { this.g.instanceCount = this.count; if (this.count) upload(this.ib, this.count * QS); }
  clear() { this.count = 0; this.i = 0; this.g.instanceCount = 0; }
}

const MAXN = 48, NG = 6, NS = 12;
class Numbers {
  constructor(scene) {
    this.items = Array.from({ length: MAXN }, () => ({ life: 0 })); this.next = 0; this.on = true; this.buf = new Float32Array(MAXN * NG * NS);
    const T = 64, cv = document.createElement('canvas'); cv.width = T * 12; cv.height = T; const cx = cv.getContext('2d');
    cx.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round'; cx.lineWidth = 9;
    '0123456789+!'.split('').forEach((ch, i) => { cx.strokeStyle = 'rgba(8,6,6,.9)'; cx.strokeText(ch, i * T + T / 2, T / 2 + 3); cx.fillStyle = '#fff'; cx.fillText(ch, i * T + T / 2, T / 2 + 3); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = true;
    const [g, ib] = quadGeometry(this.buf, [['iPos', 3], ['iOff', 2], ['iSize', 2], ['iTile', 1], ['iCol', 4]], NS); this.g = g; this.ib = ib;
    this.view = { value: new THREE.Vector2(390, 844) };
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uView: this.view }, ...PREMULT, depthTest: false,
      vertexShader: `attribute vec3 iPos; attribute vec2 iOff, iSize; attribute float iTile; attribute vec4 iCol; uniform vec2 uView; varying vec2 vUv; varying vec4 vC;
        void main(){ vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.); c.xy += (position.xy * iSize + iOff) / uView * 2. * c.w; gl_Position = c; vUv = vec2((iTile + position.x * .5 + .5) / 12., position.y * .5 + .5); vC = iCol; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vC.rgb, t.a); ${OUT} gl_FragColor *= vC.a; }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; scene.add(this.mesh);
  }
  // Hits on the same enemy in quick succession merge into one rising number.
  show(x, y, z, value, kind, owner) {
    if (!this.on) return;
    let it = null;
    if (owner) for (const q of this.items) if (q.life > 0 && q.owner === owner && q.age < 0.11) { it = q; break; }
    if (it) { it.value += value; it.age = 0.02; if (kind > it.kind) it.kind = kind; } else {
      it = this.items[this.next]; this.next = (this.next + 1) % MAXN;
      it.value = value; it.kind = kind; it.age = 0; it.dx = rand(-16, 16); it.vx = rand(-26, 26); it.owner = owner;
    }
    it.x = x; it.y = y; it.z = z; it.life = kind === 2 ? 0.95 : 0.7;
  }
  update(dt) {
    let n = 0; const B = this.buf;
    for (const it of this.items) {
      if (it.life <= 0) continue; it.life -= dt; it.age += dt; if (it.life <= 0) { it.owner = null; continue; }
      const s = String(Math.min(99999, Math.round(it.value))), pop = 1 + 0.75 * Math.exp(-it.age * 17), sz = (it.kind === 0 ? 12.5 : it.kind === 1 ? 17 : 21) * pop, a = clamp01(it.life / 0.25);
      const y = 16 + 62 * (1 - Math.exp(-it.age * 3.4)), x = it.dx + it.vx * it.age, adv = sz * 0.86;
      const c = it.kind === 0 ? [0.95, 0.9, 0.78] : it.kind === 1 ? [1, 0.62, 0.12] : [1, 0.3, 0.14];
      const txt = it.kind === 2 ? s + '!' : s;
      for (let k = 0; k < txt.length && k < NG; k++) {
        const j = n * NS; B[j] = it.x; B[j + 1] = it.y; B[j + 2] = it.z; B[j + 3] = x + (k - (txt.length - 1) / 2) * adv; B[j + 4] = y; B[j + 5] = B[j + 6] = sz; B[j + 7] = txt[k] === '!' ? 11 : +txt[k]; B[j + 8] = c[0]; B[j + 9] = c[1]; B[j + 10] = c[2]; B[j + 11] = a; n++;
      }
    }
    this.g.instanceCount = n; if (n) upload(this.ib, n * NS);
  }
  clear() { for (const i of this.items) { i.life = 0; i.owner = null; } }
}

const MAXD = 70;
class Debris {   // brass, dropped magazines, pottery, bone
  constructor(scene, atlas, world) {
    this.world = world; this.items = Array.from({ length: MAXD }, () => ({ life: 0, x: 0, y: 0, z: 0 })); this.next = 0; this.limit = 50; this.audio = null;
    const s = new Sculpt(3); s.box(0, 0, 0, 1, 1, 1, [1, 1, 1], { topW: 0.86, topD: 0.86 });
    this.mesh = new THREE.InstancedMesh(s.build(), characterMaterial({ rim: 0.5 }), MAXD); this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXD * k), k); a.setUsage(THREE.DynamicDrawUsage); this.mesh.geometry.setAttribute(n, a); return a; };
    this.light = A('iLight', 3); this.fx = A('iFx', 4); this.tint = A('iTint', 3);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.pr = [0, 0, 0, 0];
  }
  add(x, y, z, vx, vy, vz, sx, sy, sz, r, g, b, life, tink) {
    const d = this.items[this.next]; this.next = (this.next + 1) % this.limit;
    Object.assign(d, { x, y, z, vx, vy, vz, sx, sy, sz, r, g, b, life, tink, ax: rand(TAU), ay: rand(TAU), az: rand(TAU), wx: rand(-16, 16), wy: rand(-10, 10), wz: rand(-16, 16), rest: false }); this.world.probe(x, z, this.pr); d.l0 = this.pr[0]; d.l1 = this.pr[1]; d.l2 = this.pr[2];
  }
  update(dt) {
    let n = 0;
    for (const d of this.items) {
      if (d.life <= 0) continue; d.life -= dt; if (d.life <= 0) continue;
      if (!d.rest) {
        d.vy -= 17 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.ax += d.wx * dt; d.ay += d.wy * dt; d.az += d.wz * dt; const h = Math.min(d.sx, d.sy, d.sz) * 0.5;
        if (d.y < h) { d.y = h; if (d.tink) { this.audio?.play(d.tink, { x: d.x, z: d.z, gain: 0.35, gap: 0.05, vary: 0.2 }); d.tink = null; } if (Math.abs(d.vy) < 1.2) { d.rest = true; d.ax = Math.round(d.ax / (Math.PI / 2)) * Math.PI / 2; d.az = Math.round(d.az / (Math.PI / 2)) * Math.PI / 2; } d.vy *= -0.38; d.vx *= 0.55; d.vz *= 0.55; d.wx *= 0.5; d.wz *= 0.5; }
      }
      const f = Math.min(1, d.life / 0.4); this.q.setFromEuler(this.e.set(d.ax, d.ay, d.az)); this.m.compose(this.v.set(d.x, d.y, d.z), this.q, this.sc.set(d.sx * f, d.sy * f, d.sz * f)); this.mesh.setMatrixAt(n, this.m);
      this.light.setXYZ(n, d.l0, d.l1, d.l2); this.fx.setXYZW(n, 0, 0, 0.5, 0); this.tint.setXYZ(n, d.r, d.g, d.b); n++;
    }
    this.mesh.count = n; if (n) { this.mesh.instanceMatrix.needsUpdate = this.light.needsUpdate = this.fx.needsUpdate = this.tint.needsUpdate = true; }
  }
  clear() { for (const d of this.items) d.life = 0; }
}

function flames(scene, torches) {
  const n = torches.length, pos = new Float32Array(n * 4); torches.forEach((t, i) => { pos[i * 4] = t.x; pos[i * 4 + 1] = t.y + 0.3; pos[i * 4 + 2] = t.z; pos[i * 4 + 3] = Math.random() * 20; });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uFogDensity: U.uFogDensity }, ...PREMULT,
    vertexShader: `attribute vec4 iPos; varying vec2 vP; varying float vS, vF; uniform float uTime, uFogDensity; void main(){ vec4 v = viewMatrix * vec4(iPos.xyz, 1.); v.xy += position.xy * vec2(.95, .95); v.z += .18; vP = position.xy; vS = iPos.w; float d = -v.z * uFogDensity * .7; vF = exp(-d * d); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vP; varying float vS, vF; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p = vP * 2.1; p.y += .42; float t = uTime * 2.6 + vS; float w = ns(vec2(p.x * 2.2, p.y * 2. - t * 2.)) - .5; p.x += w * (.5 * max(p.y + .2, 0.)); float up = p.y + .25;
        float shape = 1. - smoothstep(.0, .36 * (1. - up * .58), abs(p.x)); float f = shape * smoothstep(-.12, .12, up) * smoothstep(1.55 + w, .1, up);
        vec3 c = mix(vec3(1., .22, .03), vec3(1., .74, .3), smoothstep(.15, .85, f)) * f * 1.5; float halo = pow(max(0., 1. - length(vP)), 2.6); c += vec3(1., .42, .12) * halo * (.34 + .05 * sin(uTime * 11. + vS)); gl_FragColor = vec4(c * vF, 0.); ${OUT} }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh);
  const s = new Sculpt(1);
  for (const t of torches) { s.box(t.x, t.y - 0.02, t.z, 0.07, 0.42, 0.07, [0.16, 0.09, 0.05], { topW: 1.5, topD: 1.5 }); s.box(t.x, t.y + 0.2, t.z, 0.17, 0.08, 0.17, [0.12, 0.12, 0.13], { topW: 1.2, topD: 1.2 }); s.box(t.x - t.nx * 0.07, t.y - 0.08, t.z - t.nz * 0.07, t.nx ? 0.16 : 0.06, 0.05, t.nx ? 0.06 : 0.16, [0.12, 0.12, 0.13]); }
  const h = new THREE.Mesh(s.build(), characterMaterial()); h.material.uniforms.uAmb.value.set(0.7, 0.4, 0.2); scene.add(h);
}

export class FX {
  constructor(scene, world, audio) {
    const atlas = spriteAtlas(); this.world = world; this.audio = audio;
    this.p = new Particles(scene, atlas); this.decals = new Quads(scene, atlas, 100, 1); this.flat = new Quads(scene, atlas, 110, 2);
    this.numbers = new Numbers(scene); this.debris = new Debris(scene, atlas, world); this.debris.audio = audio; flames(scene, world.torches);
    this.rings = []; this.lights = [0, 1].map(i => ({ i, k: 0, decay: 1, r: 1, g: 1, b: 1 })); this.ember = 0; this.near = { x: 0, z: 0 };
  }
  quality(name) { const q = QUALITY[name]; this.p.limit = Math.min(MAXP, q.particles); this.decals.limit = q.decals; this.decals.clear(); this.debris.limit = Math.min(MAXD, q.casings + 26); this.casingRate = name === 'low' ? 0.5 : 1; }
  clear() { this.p.n = 0; this.decals.clear(); this.numbers.clear(); this.debris.clear(); this.rings.length = 0; for (const l of this.lights) l.k = 0; }

  // Moving lights: slot 0 muzzle, 1 blasts. Slots 2 and 3 belong to the lantern and chest.
  light(slot, x, y, z, radius, r, g, b, power, decay) { const l = this.lights[slot]; if (l.k > power * 1.2) return; l.k = power; l.decay = decay; l.r = r; l.g = g; l.b = b; U.uLPos.value[slot].set(x, y, z, radius); }

  update(dt, cam) {
    for (const l of this.lights) { l.k *= Math.exp(-l.decay * dt); if (l.k < 0.01) l.k = 0; U.uLCol.value[l.i].set(l.r * l.k, l.g * l.k, l.b * l.k); }
    // Embers drift up from nearby torches.
    if ((this.ember -= dt) < 0) { this.ember = 0.07; const t = this.world.torches[(Math.random() * this.world.torches.length) | 0]; if (Math.hypot(t.x - cam.x, t.z - cam.z) < 15) this.p.add(0, t.x + rand(-0.07, 0.07), t.y + 0.4, t.z + rand(-0.07, 0.07), rand(-0.25, 0.25), rand(0.5, 1.3), rand(-0.25, 0.25), rand(0.7, 1.7), 0.028, 0.012, 1, 0.42, 0.1, 1, { drag: 0.5 }); }
    this.p.update(dt); this.numbers.update(dt); this.debris.update(dt); this.decals.flush();
  }
  // Called after shadows are queued for the frame.
  drawRings(dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt / r.life; if (r.t >= 1) { this.rings.splice(i, 1); continue; } const e = 1 - (1 - r.t) ** 3, s = r.r * (0.12 + 0.98 * e), a = (1 - r.t) ** 1.4; this.flat.flat(5, r.x, r.y, r.z, s, s, r.c[0] * a, r.c[1] * a, r.c[2] * a, 0); this.flat.flat(0, r.x, r.y, r.z, s, s, r.c[0] * a * 0.3, r.c[1] * a * 0.3, r.c[2] * a * 0.3, 0); }
  }
  ring(x, y, z, r, c, life = 0.5) { if (this.rings.length < 8) this.rings.push({ x, y: y + 0.03, z, r, c, life, t: 0 }); }
  shadow(x, y, z, s, a) { this.flat.flat(7, x, y + 0.016, z, s, s, 0, 0, 0, a); }

  muzzle(x, y, z, dx, dy, dz, def) {
    const f = def.flash, c = f.color, s = f.size; const o = { must: true };
    this.p.add(3, x + dx * 0.08, y + dy * 0.08, z + dz * 0.08, 0, 0, 0, 0.05, s * 0.5, s * 0.7, 1, 0.9, 0.7, 1, o); this.p.add(0, x + dx * 0.1, y + dy * 0.1, z + dz * 0.1, 0, 0, 0, 0.065, s * 0.95, s * 0.6, c[0], c[1], c[2], 0.75, o);
    this.p.add(0, x + dx * s * 0.42, y + dy * s * 0.42, z + dz * s * 0.42, dx * s * 0.9, dy * s * 0.9, dz * s * 0.9, 0.045, s * 0.13, s * 0.05, 1, 0.85, 0.55, 1, { stretch: 1, must: true });
    const n = def.id === 'shotgun' ? 11 : 3; for (let i = 0; i < n; i++) { const v = rand(5, 15); this.p.add(0, x, y, z, dx * v + rand(-2.4, 2.4), dy * v + rand(-1.4, 2.6), dz * v + rand(-2.4, 2.4), rand(0.09, 0.26), 0.022, 0.01, 1, 0.62, 0.22, 1, { grav: 9, drag: 3, stretch: 0.028 }); }
    const k = def.id === 'shotgun' ? 4 : 1; for (let i = 0; i < k; i++) this.p.add(2, x + dx * 0.15, y + dy * 0.15, z + dz * 0.15, dx * rand(0.6, 2.4) + rand(-0.3, 0.3), dy * 1.2 + rand(0.2, 0.7), dz * rand(0.6, 2.4) + rand(-0.3, 0.3), rand(0.35, 0.75), 0.1, 0.42, 0.34, 0.33, 0.33, 0.16, { drag: 3, spin: rand(-1, 1), add: 0.15 });
    this.light(0, x + dx * 0.3, y + 0.1, z + dz * 0.3, 9 + f.light * 0.5, c[0], c[1], c[2], f.light * 0.42, 26);
  }
  tracer(ax, ay, az, bx, by, bz, def) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 1.2) return; const c = def.tracer.color, a = rand(0.1, 0.35), l = Math.min(1 - a, 0.55 + rand(0.2));
    this.p.add(0, ax + dx * (a + l / 2), ay + dy * (a + l / 2), az + dz * (a + l / 2), dx * l, dy * l, dz * l, 0.055, def.tracer.width * 1.5, def.tracer.width * 0.4, c[0], c[1], c[2], 0.95, { stretch: -1 });
  }
  beam(ax, ay, az, bx, by, bz, w, r, g, b, life) { this.p.add(0, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, bx - ax, by - ay, bz - az, life, w, w * 0.3, r, g, b, 1, { stretch: -1, must: true }); }
  bolt(ax, ay, az, bx, by, bz) {
    const n = 6; for (let s = 0; s < 2; s++) { let px = ax, py = ay, pz = az; for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : 0.32 / (s + 1); const x = lerp(ax, bx, t) + rand(-j, j), y = lerp(ay, by, t) + rand(-j, j), z = lerp(az, bz, t) + rand(-j, j); this.beam(px, py, pz, x, y, z, s ? 0.03 : 0.075, s ? 0.95 : 0.3, s ? 1 : 0.8, 1, s ? 0.13 : 0.2); px = x; py = y; pz = z; } }
    this.p.add(0, bx, by, bz, 0, 0, 0, 0.16, 0.7, 0.3, 0.4, 0.85, 1, 0.9); this.light(1, bx, by, bz, 7, 0.4, 0.8, 1, 1.3, 14);
  }
  stoneHit(h, def) {
    const { x, y, z, nx, ny, nz } = h, big = def && def.pellets > 1 ? 0.55 : 1;
    for (let i = 0; i < 5 * big; i++) this.p.add(0, x, y, z, nx * rand(1.5, 5) + rand(-2.6, 2.6), ny * rand(1.5, 5) + rand(-1, 3.4), nz * rand(1.5, 5) + rand(-2.6, 2.6), rand(0.12, 0.32), 0.02, 0.008, 1, 0.7, 0.34, 1, { grav: 13, stretch: 0.03, drag: 1.5 });
    for (let i = 0; i < 3 * big; i++) this.p.add(1, x, y, z, nx * rand(1, 3) + rand(-1.4, 1.4), ny * 2 + rand(0, 2.6), nz * rand(1, 3) + rand(-1.4, 1.4), rand(0.3, 0.55), rand(0.016, 0.036), 0.01, 0.2, 0.2, 0.21, 1, { grav: 13, spin: 9, add: 0 });
    this.p.add(2, x + nx * 0.08, y + ny * 0.08, z + nz * 0.08, nx * 0.9, ny * 0.9 + 0.2, nz * 0.9, 0.5, 0.09, 0.4, 0.3, 0.3, 0.31, 0.3, { drag: 3, spin: rand(-1, 1), add: 0 }); this.p.add(0, x, y, z, 0, 0, 0, 0.06, 0.17, 0.05, 1, 0.8, 0.5, 0.9);
    this.decals.decal(6, x, y, z, nx, ny, nz, rand(0.06, 0.1), 0, 0, 0, 0.75, 16); this.decals.decal(1, x, y, z, nx, ny, nz, rand(0.018, 0.03), 0, 0, 0, 0.95, 16);
  }
  // Undead bleed dark ichor lit by the witchlight that animates them.
  ichor(x, y, z, dx, dy, dz, n, eye, force = 1) {
    for (let i = 0; i < n; i++) { const v = rand(1.2, 5.6) * force; this.p.add(1, x, y, z, dx * v + rand(-1.7, 1.7), dy * v + rand(-0.4, 2.9), dz * v + rand(-1.7, 1.7), rand(0.28, 0.62), rand(0.02, 0.052), 0.012, 0.035, 0.05, 0.045, 1, { grav: 14, stretch: 0.018, add: 0 }); }
    for (let i = 0; i < n * 0.5; i++) { const v = rand(1, 4.6) * force; this.p.add(0, x, y, z, dx * v + rand(-2, 2), dy * v + rand(-0.4, 3), dz * v + rand(-2, 2), rand(0.16, 0.42), 0.034, 0.01, eye[0], eye[1], eye[2], 1, { grav: 9, stretch: 0.026 }); }
    this.p.add(2, x, y, z, dx * 0.8, dy * 0.8 + 0.2, dz * 0.8, 0.34, 0.1, 0.36, 0.06, 0.075, 0.07, 0.55, { drag: 2, add: 0 });
  }
  splat(x, z, size) { this.decals.decal(4, x, 0, z, 0, 1, 0, size, 0.008, 0.016, 0.014, 0.8, 22); }
  headPop(x, y, z, eye) {
    this.ichor(x, y, z, 0, 0.8, 0, 14, eye, 1.15); this.p.add(0, x, y, z, 0, 0, 0, 0.16, 0.62, 0.2, eye[0], eye[1], eye[2], 0.9, { must: true });
    for (let i = 0; i < 4; i++) this.debris.add(x, y, z, rand(-2.6, 2.6), rand(2, 5), rand(-2.6, 2.6), rand(0.04, 0.09), rand(0.03, 0.06), rand(0.04, 0.08), 0.62, 0.58, 0.46, 3.5);
  }
  wisp(x, y, z, eye) { for (let i = 0; i < 7; i++) this.p.add(0, x + rand(-0.25, 0.25), y + rand(-0.2, 0.3), z + rand(-0.25, 0.25), rand(-0.3, 0.3), rand(0.7, 2.3), rand(-0.3, 0.3), rand(0.5, 1.1), 0.05, 0.01, eye[0], eye[1], eye[2], 0.9, { drag: 1 }); }
  dirt(x, z, n) { for (let i = 0; i < n; i++) this.p.add(1, x + rand(-0.45, 0.45), 0.05, z + rand(-0.6, 0.6), rand(-1.5, 1.5), rand(1.6, 4.6), rand(-1.5, 1.5), rand(0.4, 0.8), rand(0.025, 0.07), 0.02, 0.05, 0.042, 0.034, 1, { grav: 13, spin: 7, add: 0 }); this.p.add(2, x + rand(-0.3, 0.3), 0.2, z + rand(-0.4, 0.4), 0, 0.6, 0, 0.8, 0.25, 0.8, 0.1, 0.09, 0.08, 0.34, { drag: 1, add: 0 }); }
  dust(x, y, z, n) { for (let i = 0; i < n; i++) this.p.add(2, x + rand(-0.15, 0.15), y + 0.05, z + rand(-0.15, 0.15), rand(-1, 1), rand(0.1, 0.5), rand(-1, 1), rand(0.35, 0.6), 0.08, 0.32, 0.22, 0.22, 0.23, 0.22, { drag: 3, add: 0 }); }
  explosion(x, y, z, r, c = [1, 0.5, 0.14]) {
    const o = { must: true }; this.p.add(0, x, y, z, 0, 0, 0, 0.12, r * 0.42, r * 0.3, 1, 0.8, 0.5, 0.9, o); this.p.add(0, x, y, z, 0, 0, 0, 0.26, r * 0.62, r * 0.3, c[0], c[1], c[2], 0.75, o);
    for (let i = 0; i < 16; i++) { const a = rand(TAU), v = rand(3, 11); this.p.add(0, x, y, z, Math.cos(a) * v, rand(1, 8), Math.sin(a) * v, rand(0.25, 0.7), 0.055, 0.012, c[0], c[1], c[2], 1, { grav: 12, stretch: 0.035, drag: 1.2 }); }
    for (let i = 0; i < 8; i++) this.p.add(2, x + rand(-0.4, 0.4), y + rand(-0.2, 0.4), z + rand(-0.4, 0.4), rand(-2, 2), rand(0.6, 2.4), rand(-2, 2), rand(0.6, 1.2), 0.35, r * 0.4, 0.12, 0.1, 0.095, 0.5, { drag: 2, spin: rand(-1, 1), add: 0 });
    this.ring(x, 0, z, r, c, 0.42); this.light(1, x, y + 0.6, z, r * 2.3, c[0], c[1], c[2], 1.7, 9); this.decals.decal(6, x, 0, z, 0, 1, 0, r * 0.45, 0, 0, 0, 0.7, 18);
  }
  shockwave(x, y, z, r, c) { this.ring(x, y, z, r, c, 0.5); this.ring(x, y, z, r * 0.7, c, 0.36); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, v = r * 2.6; this.p.add(0, x + Math.cos(a) * 0.4, y + 0.25, z + Math.sin(a) * 0.4, Math.cos(a) * v, rand(0.3, 1.6), Math.sin(a) * v, 0.34, 0.05, 0.02, c[0], c[1], c[2], 1, { drag: 3, stretch: 0.05 }); } this.light(1, x, y + 0.8, z, r * 2, c[0], c[1], c[2], 1.3, 9); }
  casing(x, y, z, vx, vy, vz, kind) { if (Math.random() > this.casingRate) return; kind === 'shell' ? this.debris.add(x, y, z, vx, vy, vz, 0.03, 0.03, 0.08, 0.7, 0.16, 0.08, 4, 'casing') : this.debris.add(x, y, z, vx, vy, vz, 0.018, 0.018, 0.046, 0.95, 0.62, 0.2, 3, 'casing'); }
  urn(x, z, relic) { for (let i = 0; i < 11; i++) { const a = rand(TAU), v = rand(0.8, 3.2), c = relic ? [0.3, 0.25, 0.42] : [0.42, 0.24, 0.15]; this.debris.add(x + Math.cos(a) * 0.15, rand(0.1, 0.6), z + Math.sin(a) * 0.15, Math.cos(a) * v, rand(0.8, 3.6), Math.sin(a) * v, rand(0.06, 0.16), rand(0.02, 0.035), rand(0.06, 0.14), c[0], c[1], c[2], rand(2.5, 4)); } this.dust(x, 0.2, z, 4); }
}
