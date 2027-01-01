// Everything on the player that hangs: coat skirt, scarf, ponytail and lantern.
// Small Verlet simulations in world space; nothing here affects play.
import * as THREE from '../../lib/three.min.js';
import { bone } from './rig.js';
import { clothMaterial } from './skin.js';

const MAX_CAPS = 9;

// A grid of points hung from one bone. `at(u, v, out)` gives each point's resting
// place in that bone's space (x, y, z) and the way it faces (3 to 5).
class Cloth {
  constructor(cols, rows, o, at) {
    Object.assign(this, { cols, rows, pinned: 2, keep: 0.02, calm: 0.9, air: 0.016, gravity: 11, floor: 0.02 }, o); const n = this.n = cols * rows, t = [0, 0, 0, 0, 0, 0]; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.home = new Float32Array(n * 3); this.out = new Float32Array(n * 3); this.fresh = true;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { at(c / (cols - 1), r / (rows - 1), t); const i = (r * cols + c) * 3; for (let k = 0; k < 3; k++) { this.home[i + k] = t[k]; this.out[i + k] = t[k + 3]; } }
    const link = [], H = this.home, join = (a, b, s) => { if (a >= cols * this.pinned || b >= cols * this.pinned) link.push(a, b, Math.hypot(H[a * 3] - H[b * 3], H[a * 3 + 1] - H[b * 3 + 1], H[a * 3 + 2] - H[b * 3 + 2]), s); };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; if (r) join(i - cols, i, 1); if (c) join(i - 1, i, 0.9); if (r && c) join(i - cols - 1, i, 0.35); if (r && c < cols - 1) join(i - cols + 1, i, 0.35); if (r > 1) join(i - cols * 2, i, this.bend || 0.2); if (c > 1) join(i - 2, i, (this.bend || 0.2) * 0.6); }
    // No thread may end up further from its anchor than its own length.
    this.reach = new Float32Array(n); for (let j = cols * this.pinned; j < n; j++) { const a = j * 3, b = (j - cols) * 3; this.reach[j] = this.reach[j - cols] + 1.04 * Math.hypot(H[a] - H[b], H[a + 1] - H[b + 1], H[a + 2] - H[b + 2]); }
    this.link = Float32Array.from(link); this.h = 1 / 60; this.capsWas = new Float32Array(MAX_CAPS * 7); this.capsMid = new Float32Array(MAX_CAPS * 7); this.carry = [0, 0, 0, 0];   // the body's own movement per step, and where it was
  }

  step(M, dt, caps, count, floor, wind) {
    const { p, q, home: H, out: O, cols, n, link } = this, pins = cols * this.pinned, reset = this.fresh || Math.hypot(M[0] * H[0] + M[4] * H[1] + M[8] * H[2] + M[12] - p[0], M[2] * H[0] + M[6] * H[1] + M[10] * H[2] + M[14] - p[2]) > 1.2, was = this.capsWas, mid = this.capsMid;
    // Fast legs get smaller steps, so that none can pass through the cloth between two frames.
    let fast = 0; if (reset) was.set(caps); else for (let c = 0; c < count * 7; c += 7) for (let e = c; e < c + 6; e += 3) fast = Math.max(fast, Math.hypot(caps[e] - was[e] - M[12] + this.carry[2], caps[e + 1] - was[e + 1], caps[e + 2] - was[e + 2] - M[14] + this.carry[3]));
    const steps = this.fresh ? 24 : Math.min(4, Math.max(dt > 1 / 45 ? 2 : 1, Math.ceil(fast / 0.07))), h = this.fresh ? 1 / 60 : Math.max(dt, 1e-4) / steps;
    if (reset) { this.carry[2] = M[12]; this.carry[3] = M[14]; for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) p[i + k] = q[i + k] = M[k] * H[i] + M[4 + k] * H[i + 1] + M[8 + k] * H[i + 2] + M[12 + k]; }
    for (let s = 0; s < steps; s++) {
      const f = 1 / (steps - s), g7 = (s + 1) / steps; for (let c = 0; c < count * 7; c++) mid[c] = was[c] + (caps[c] - was[c]) * g7; const ratio = Math.min(4, h / this.h), calm = this.calm ** (h * 60), air = this.air * h * 60; this.h = h; const C = this.carry; if (this.fresh) { C[0] = C[1] = 0; } else if (s === 0) { C[0] = (M[12] - C[2]) / steps; C[1] = (M[14] - C[3]) / steps; } C[2] = M[12]; C[3] = M[14];
      // Swinging dies down relative to the body; moving air only trails the cloth behind.
      for (let i = 0; i < pins * 3; i += 3) for (let k = 0; k < 3; k++) { const to = M[k] * H[i] + M[4 + k] * H[i + 1] + M[8 + k] * H[i + 2] + M[12 + k]; p[i + k] += (to - p[i + k]) * f; q[i + k] = p[i + k]; }
      for (let j = pins; j < n; j++) {
        const i = j * 3, v = (j / cols | 0) / (this.rows - 1), a = (this.keep * (1 - v * 0.75)) * Math.min(1, h * 60), g = -this.gravity * h * h;
        for (let k = 0; k < 3; k++) { const was = p[i + k], to = M[k] * H[i] + M[4 + k] * H[i + 1] + M[8 + k] * H[i + 2] + M[12 + k]; p[i + k] = was + (k === 1 ? (was - q[i + k]) * ratio * calm : C[k >> 1] * (1 - air) + ((was - q[i + k]) * ratio - C[k >> 1]) * calm) + (to - was) * a + (k === 1 ? g : 0) + wind[k] * (0.4 + Math.sin(j * 1.7 + wind[3])) * h * h; q[i + k] = was; }
      }
      for (let it = 0; it < 5; it++) {
        for (let l = 0; l < link.length; l += 4) { const a = link[l] * 3, b = link[l + 1] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-5, wa = link[l] < pins ? 0 : link[l + 1] < pins ? 1 : 0.5, wb = link[l + 1] < pins ? 0 : 1 - wa, e = (d - link[l + 2]) / d * link[l + 3]; p[a] += x * e * wa; p[a + 1] += y * e * wa; p[a + 2] += z * e * wa; p[b] -= x * e * wb; p[b + 1] -= y * e * wb; p[b + 2] -= z * e * wb; }
        if (it > 0) for (let j = pins; j < n; j++) { const i = j * 3, a = (pins - cols + j % cols) * 3, x = p[i] - p[a], y = p[i + 1] - p[a + 1], z = p[i + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z), r = this.reach[j]; if (d > r) { const e = r / d; p[i] = p[a] + x * e; p[i + 1] = p[a + 1] + y * e; p[i + 2] = p[a + 2] + z * e; } }
        if (it > 1) this.collide(M, mid, count, floor, pins);
      }
    }
    was.set(caps); this.fresh = false;
  }

  // Out of every capsule, leaning towards the side the cloth belongs on, so that a
  // fast leg pushes the cloth ahead of it instead of passing through.
  collide(M, caps, count, floor, pins) {
    const { p, q, out: O, n } = this;
    for (let j = pins; j < n; j++) {
      const i = j * 3, ox = M[0] * O[i] + M[4] * O[i + 1] + M[8] * O[i + 2], oy = M[1] * O[i] + M[5] * O[i + 1] + M[9] * O[i + 2], oz = M[2] * O[i] + M[6] * O[i + 1] + M[10] * O[i + 2];
      for (let c = 0; c < count; c++) {
        const k = c * 7, ax = caps[k], ay = caps[k + 1], az = caps[k + 2], bx = caps[k + 3] - ax, by = caps[k + 4] - ay, bz = caps[k + 5] - az, r = caps[k + 6]; const t = Math.max(0, Math.min(1, ((p[i] - ax) * bx + (p[i + 1] - ay) * by + (p[i + 2] - az) * bz) / (bx * bx + by * by + bz * bz + 1e-6)));
        const x = p[i] - ax - bx * t, y = p[i + 1] - ay - by * t, z = p[i + 2] - az - bz * t, d2 = x * x + y * y + z * z; if (d2 >= r * r) continue;
        // Solve |offset + out * s| = r for the distance to travel.
        const d = Math.sqrt(d2) || 1e-5; let nx = x / d + ox * 1.2, ny = y / d * 0.4 + oy, nz = z / d + oz * 1.2; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const b = x * nx + y * ny + z * nz, m = Math.min(0.21, -b + Math.sqrt(Math.max(0, b * b - d2 + r * r))); p[i] += nx * m; p[i + 1] += ny * m; p[i + 2] += nz * m; q[i] += nx * m * 0.9; q[i + 1] += ny * m * 0.9; q[i + 2] += nz * m * 0.9;   // moved, not thrown
      }
      if (p[i + 1] < floor) { p[i + 1] = floor; q[i] += (p[i] - q[i]) * 0.5; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.5; }
    }
  }

  // Positions and smooth normals into the shared mesh, from vertex `o`.
  write(P, N, o) {
    const { p, cols, rows } = this; P.set(p, o * 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, a = (c ? i - 1 : i) * 3, b = (c < cols - 1 ? i + 1 : i) * 3, u = (r ? i - cols : i) * 3, d = (r < rows - 1 ? i + cols : i) * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[u] - p[d], y2 = p[u + 1] - p[d + 1], z2 = p[u + 2] - p[d + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2, l = Math.hypot(x, y, z) || 1, k = (o + i) * 3; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; }
  }
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), m1 = new THREE.Matrix4(), from = [0, 0, 0], to = [0, 0, 0], back = [0, 0, 0];

export class Drape {
  constructor(body, data) {
    this.body = body; this.caps = new Float32Array(MAX_CAPS * 7); this.count = 0; this.wind = [0, 0, 0, 0];
    // Coat: hangs from under the belt, open at the front, flaring into folds.
    const coat = new Cloth(27, 9, { keep: 0.035, bend: 0.12 }, (u, v, t) => { const a = (u - 0.5) * 2 * 2.50, y = -0.004 - v * 0.43, flare = 0.010 + 0.075 * v + 0.022 * v * Math.sin(a * 7.5), rx = 0.162 + flare, rz = 0.119 + flare * 1.05, s = Math.sin(a), c = Math.cos(a), l = Math.hypot(s / rx, c / rz); t[0] = rx * s; t[1] = y; t[2] = rz * c + 0.004; t[3] = s / rx / l; t[4] = 0; t[5] = c / rz / l; });
    // Scarf: a tail gathered at the nape on the left, widening to a frayed end.
    const scarf = new Cloth(6, 17, { keep: 0.004, calm: 0.955, air: 0.02, gravity: 7.5, bend: 0.1 }, (u, v, t) => { const w = 0.030 + 0.050 * Math.min(1, v * 2.2); t[0] = -0.055 + (u - 0.5) * 2 * w - v * 0.05; t[1] = 0.010 - v * 0.74; t[2] = 0.122 + 0.10 * Math.min(1, v * 6) + Math.sin(u * 9) * 0.006 * (1 - v); t[3] = 0; t[4] = 0; t[5] = 1; });
    this.cloths = [coat, scarf]; const n = coat.n + scarf.n, uv = new Float32Array(n * 2), kind = new Float32Array(n), idx = []; let o = 0;
    for (const [w, c] of this.cloths.entries()) { for (let r = 0; r < c.rows; r++) for (let k = 0; k < c.cols; k++) { const i = o + r * c.cols + k; uv[i * 2] = k / (c.cols - 1); uv[i * 2 + 1] = r / (c.rows - 1); kind[i] = w; if (r && k) idx.push(i - c.cols - 1, i - 1, i, i - c.cols - 1, i, i - c.cols); } o += c.n; }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aWhich', new THREE.BufferAttribute(kind, 1)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, clothMaterial(body.mat.uniforms)); this.mesh.frustumCulled = false; body.group.add(this.mesh);

    // Ponytail: four points, the first fixed to the head.
    this.hair = data.hair.map(a => new THREE.Vector3(...a)); this.hairWas = this.hair.map(a => a.clone()); const inv = body.inv[data.bones.indexOf('head')]; this.hairHome = this.hair.map(a => a.clone().applyMatrix4(inv)); this.hairLen = this.hair.map((a, i) => i ? a.distanceTo(this.hair[i - 1]) : 0);
    this.lamp = new THREE.Vector3(); this.lampWas = new THREE.Vector3(); this.hook = new THREE.Vector3(); this.fresh = true;
  }

  reset() { this.fresh = true; for (const c of this.cloths) c.fresh = true; }
  cap(ax, ay, az, bx, by, bz, r) { const c = this.caps, i = this.count++ * 7; c[i] = ax; c[i + 1] = ay; c[i + 2] = az; c[i + 3] = bx; c[i + 4] = by; c[i + 5] = bz; c[i + 6] = r; }

  step(dt, P, floor, time) {
    if (dt < 1e-4 && !this.fresh) return;
    const { body } = this, M = body.M, C = M.chest, H = M.pelvis; if (this.fresh) for (const c of this.cloths) c.fresh = true; this.count = 0; const w = this.wind; w[0] = Math.sin(time * 1.3) * 0.5; w[1] = 0; w[2] = Math.cos(time * 0.9) * 0.5; w[3] = time * 2.6;
    const limb = (a, b, r) => this.cap(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], r);
    limb(9, 10, 0.100); limb(12, 13, 0.100); limb(10, 11, 0.076); limb(13, 14, 0.076); const at = (m, x, y, z) => v1.set(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    at(H, -0.05, -0.09, 0.035); v2.copy(v1); at(H, 0.05, -0.09, 0.035); this.cap(v2.x, v2.y, v2.z, v1.x, v1.y, v1.z, 0.122); this.cloths[0].step(H, dt, this.caps, this.count, floor + 0.02, w);
    // Chest, hips and scabbard, which the scarf lies over.
    this.count = 0; at(C, 0, -0.06, 0.0); v2.copy(v1); at(H, 0, 0.02, 0.0); this.cap(v2.x, v2.y, v2.z, v1.x, v1.y, v1.z, 0.158); at(C, -0.10, -0.08, 0.01); v2.copy(v1); at(C, 0.10, -0.08, 0.01); this.cap(v2.x, v2.y, v2.z, v1.x, v1.y, v1.z, 0.145); const s = M.scab; at(s, 0, 0.05, 0); v2.copy(v1); at(s, 0, 0.88, 0); this.cap(v2.x, v2.y, v2.z, v1.x, v1.y, v1.z, 0.056); at(H, -0.125, -0.05, 0.13); v2.copy(v1); at(H, -0.06, -0.05, 0.14); this.cap(v2.x, v2.y, v2.z, v1.x, v1.y, v1.z, 0.05); this.cloths[1].step(C, dt, this.caps, this.count, floor + 0.02, w);
    const p = this.geo.attributes.position, n = this.geo.attributes.normal; this.cloths[0].write(p.array, n.array, 0); this.cloths[1].write(p.array, n.array, this.cloths[0].n); p.needsUpdate = n.needsUpdate = true;

    const h = Math.min(dt, 1 / 30), A = this.hair, W = this.hairWas; m1.fromArray(M.head); back[0] = M.head[8]; back[1] = M.head[9]; back[2] = M.head[10];
    for (let i = 0; i < 4; i++) { v1.copy(this.hairHome[i]).applyMatrix4(m1); if (this.fresh || !i || A[i].distanceToSquared(v1) > 1) { A[i].copy(v1); W[i].copy(v1); continue; } v2.copy(A[i]); const k = (0.16 - i * 0.03) * Math.min(1, h * 60); A[i].x += (A[i].x - W[i].x) * 0.93 + (v1.x - A[i].x) * k; A[i].y += (A[i].y - W[i].y) * 0.93 + (v1.y - A[i].y) * k - 5 * h * h; A[i].z += (A[i].z - W[i].z) * 0.93 + (v1.z - A[i].z) * k; W[i].copy(v2); }
    for (let it = 0; it < 3; it++) for (let i = 1; i < 4; i++) { // Keep its length, and stay outside the neck, scarf and back.
      v1.subVectors(A[i], A[i - 1]); const l = v1.length() || 1e-4; A[i].addScaledVector(v1, (this.hairLen[i] - l) / l); at(C, 0, 0.03, 0.0); v2.subVectors(A[i], v1); const d = v2.length(), r = i === 3 ? 0.150 : 0.138; if (d < r) A[i].addScaledVector(v2, (r - d) / (d || 1e-4)); if (A[i].y < floor + 0.03) A[i].y = floor + 0.03;
    }
    for (let i = 0; i < 3; i++) body.hairBone(i, A[i].toArray(from), A[i + 1].toArray(to), back);

    // Lantern: a pendulum from its hook on the belt.
    const [lx, ly, lz] = body.hook, L = 0.1; at(H, lx, ly, lz); const q = this.lamp, u = this.lampWas; if (this.fresh || q.distanceToSquared(v1) > 1) { q.copy(v1); q.y -= L; u.copy(q); } v2.copy(q); const hx = this.fresh ? 0 : v1.x - this.hook.x, hz = this.fresh ? 0 : v1.z - this.hook.z, f = 0.95; this.hook.copy(v1); q.x += hx * 0.985 + (q.x - u.x - hx) * f; q.y += (q.y - u.y) * f - 9 * h * h; q.z += hz * 0.985 + (q.z - u.z - hz) * f; u.copy(v2);
    // It rests against the hip and never swings through it.
    v2.subVectors(q, v1); const ox = -H[0], oy = -H[1], oz = -H[2], side = v2.x * ox + v2.y * oy + v2.z * oz; if (side < 0.004) { const b = 0.004 - side; v2.x += ox * b; v2.y += oy * b; v2.z += oz * b; } if (v2.y > -0.045) v2.y = -0.045; v2.setLength(L); q.copy(v1).add(v2); if (q.y < floor + 0.06) q.y = floor + 0.06; bone(M.lamp, 0, v1.x, v1.y, v1.z, q.x, q.y, q.z, H[8], H[9], H[10], 0, 1);
    this.fresh = false;
  }
}
