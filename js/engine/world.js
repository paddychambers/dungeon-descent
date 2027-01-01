// Turns a character-grid map into geometry, collision, baked light and an enemy
// navigation field. Knows nothing about waves, points or enemies.
import * as THREE from '../../lib/three.min.js';
import { stoneTextures } from './textures.js';
import { worldMaterial, skyMaterial, U } from './shaders.js';
import { clamp, clamp01, lerp, smooth } from '../core/math.js';

const NAV = 0.5;            // navigation cell size in metres
const NAV_R = 0.36;         // clearance kept from walls
const INF = 65535;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

class Builder {
  constructor(uv) { this.p = []; this.n = []; this.uv = []; this.t = []; this.i = []; this.s = uv; this.tint = 1; }
  // Quad from corner o along u and v; normal is u x v.
  quad(ox, oy, oz, ux, uy, uz, vx, vy, vz, seg = 0.5) {
    const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
    if (lu < 1e-4 || lv < 1e-4) return;
    const nu = Math.max(1, Math.round(lu / seg)), nv = Math.max(1, Math.round(lv / seg));
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const base = this.p.length / 3;
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
      const x = ox + ux * a / nu + vx * b / nv, y = oy + uy * a / nu + vy * b / nv, z = oz + uz * a / nu + vz * b / nv;
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(this.tint);
      if (Math.abs(ny) > 0.5) this.uv.push(x * this.s, z * this.s);
      else if (Math.abs(nx) > Math.abs(nz)) this.uv.push(z * this.s, y * this.s);
      else this.uv.push(x * this.s, y * this.s);
    }
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const k = base + b * (nu + 1) + a;
      this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  }
  box(x0, y0, z0, x1, y1, z1, seg = 0.5, bottom = false) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    this.quad(x0, y0, z1, w, 0, 0, 0, h, 0, seg);
    this.quad(x1, y0, z0, -w, 0, 0, 0, h, 0, seg);
    this.quad(x1, y0, z1, 0, 0, -d, 0, h, 0, seg);
    this.quad(x0, y0, z0, 0, 0, d, 0, h, 0, seg);
    this.quad(x0, y1, z1, w, 0, 0, 0, 0, -d, seg);
    if (bottom) this.quad(x0, y0, z0, w, 0, 0, 0, 0, d, seg);
  }
  prism(x, z, r, y0, y1, sides, seg = 0.5, cap = true, r2 = r) {
    for (let k = 0; k < sides; k++) {
      const a = (k + 0.5) / sides * Math.PI * 2, b = (k + 1.5) / sides * Math.PI * 2;
      const ax = x + Math.sin(a) * r, az = z + Math.cos(a) * r, bx = x + Math.sin(b) * r, bz = z + Math.cos(b) * r;
      const tx = x + Math.sin(a) * r2, tz = z + Math.cos(a) * r2;
      this.quad(ax, y0, az, bx - ax, 0, bz - az, tx - ax, y1 - y0, tz - az, seg);
      if (cap) {
        const base = this.p.length / 3;
        const cx = x + Math.sin(b) * r2, cz = z + Math.cos(b) * r2;
        for (const [px, pz] of [[x, z], [tx, tz], [cx, cz]]) { this.p.push(px, y1, pz); this.n.push(0, 1, 0); this.uv.push(px * this.s, pz * this.s); this.t.push(this.tint); }
        this.i.push(base, base + 1, base + 2);
      }
    }
  }
}

export class World {
  constructor(map, scene) {
    this.map = map; this.scene = scene; this.S = map.cell;
    this.rows = map.rows.length; this.cols = map.rows[0].length;
    this.w = this.cols * this.S; this.d = this.rows * this.S;
    this.colliders = [];
    this.spawns = [];          // { kind, x, z, yaw, region, ox, oz }
    this.torches = [];
    this.occ = [];             // blockers used only for light baking
    this.doors = [];
    this.hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, col: null };
    this.group = new THREE.Group(); scene.add(this.group);
    this.build();
    this.initNav();
  }

  cell(cx, cz) { return cz < 0 || cx < 0 || cz >= this.rows || cx >= this.cols ? ' ' : this.map.rows[cz][cx]; }
  solid(cx, cz) { const c = this.cell(cx, cz); return c === '#' || c === 'W' || c === ' '; }
  center(cx, cz) { return [(cx + 0.5) * this.S, (cz + 0.5) * this.S]; }
  regionAt(x) { const c = x / this.S; for (const r of this.map.regions) if (c < r.x1 + 0.5) return r; return this.map.regions[this.map.regions.length - 1]; }

  addBox(x0, y0, z0, x1, y1, z1, tag) { const c = { box: true, x0, y0, z0, x1, y1, z1, on: true, tag }; this.colliders.push(c); return c; }
  addCyl(x, z, r, y0, y1, tag) { const c = { box: false, x, z, r, y0, y1, on: true, tag }; this.colliders.push(c); return c; }

  build() {
    const S = this.S, R = rng(77), tex = stoneTextures();
    const wall = new Builder(0.25), floor = new Builder(0.3), trim = new Builder(0.55);
    const hts = {};
    for (let z = 0; z < this.rows; z++) for (let x = 0; x < this.cols; x++) {
      const nearCrypt = x > 14, [a, b] = nearCrypt ? this.map.regions[1].wall : this.map.regions[0].wall;
      hts[z * 100 + x] = lerp(a, b, R());
    }

    // --- walls: merged colliders per row, faces per cell ---
    const used = new Set();
    for (let z = 0; z < this.rows; z++) for (let x = 0; x < this.cols; x++) {
      if (!this.solid(x, z)) continue;
      const h = hts[z * 100 + x];
      this.occ.push({ box: true, x0: x * S, x1: (x + 1) * S, z0: z * S, z1: (z + 1) * S, y0: 0, y1: h });
      if (!used.has(z * 100 + x)) {
        let x1 = x; while (this.solid(x1 + 1, z) && x1 + 1 < this.cols && !used.has(z * 100 + x1 + 1)) x1++;
        let z1 = z;
        if (x1 === x) while (z1 + 1 < this.rows && this.solid(x, z1 + 1) && !used.has((z1 + 1) * 100 + x)) z1++;
        for (let k = x; k <= x1; k++) for (let m = z; m <= z1; m++) used.add(m * 100 + k);
        this.addBox(x * S, 0, z * S, (x1 + 1) * S, 12, (z1 + 1) * S, 'wall');
      }
      const isW = this.cell(x, z) === 'W';
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
        if (this.solid(nx, nz)) {
          const nh = hts[nz * 100 + nx];
          if (h > nh + 0.05) this.wallFace(wall, x, z, dx, dz, nh, h);
        } else if (isW) this.window(wall, trim, x, z, dx, dz, h);
        else this.wallFace(wall, x, z, dx, dz, 0, h);
      }
    }

    // --- floors, ceilings and everything standing on them ---
    for (let z = 0; z < this.rows; z++) for (let x = 0; x < this.cols; x++) {
      if (this.solid(x, z)) continue;
      const c = this.cell(x, z), [cx, cz] = this.center(x, z), reg = this.regionAt(cx);
      floor.quad(x * S, 0, (z + 1) * S, S, 0, 0, 0, 0, -S, 0.5);
      if (!reg.open) floor.quad(x * S, reg.ceiling, z * S, S, 0, 0, 0, 0, S, 1);
      if (c === 'P') {
        const open = reg.open, h = open ? 5.2 : reg.ceiling;
        trim.prism(cx, cz, 0.5, 0.45, h, 8, 0.5, open);
        trim.box(cx - 0.68, 0, cz - 0.68, cx + 0.68, 0.45, cz + 0.68, 0.45);
        trim.box(cx - 0.66, h - 0.5, cz - 0.66, cx + 0.66, h, cz + 0.66, 0.44, true);
        this.addCyl(cx, cz, 0.6, 0, 9, 'pillar');
        this.occ.push({ box: false, x: cx, z: cz, r: 0.5, y0: 0, y1: h });
      } else if (c === 'T') {
        const L = reg.open ? [0.62, 1.15] : [0.62, 1.15];
        trim.box(cx - L[0], 0, cz - L[1], cx + L[0], 0.66, cz + L[1], 0.4);
        trim.tint = 1.18; trim.box(cx - L[0] - 0.12, 0.66, cz - L[1] - 0.12, cx + L[0] + 0.12, 0.86, cz + L[1] + 0.12, 0.4, true); trim.tint = 1;
        this.addBox(cx - L[0] - 0.1, 0, cz - L[1] - 0.1, cx + L[0] + 0.1, 0.86, cz + L[1] + 0.1, 'tomb');
        this.occ.push({ box: true, x0: cx - L[0], x1: cx + L[0], z0: cz - L[1], z1: cz + L[1], y0: 0, y1: 0.8 });
      } else if (c === 'O') {
        trim.prism(cx, cz, 1.55, 0, 0.8, 12, 0.4, false);
        trim.tint = 1.15; trim.prism(cx, cz, 1.68, 0.8, 0.96, 12, 0.4, true, 1.68); trim.tint = 1;
        this.well = { x: cx, z: cz };
        this.addCyl(cx, cz, 1.62, 0, 0.96, 'well');
        this.occ.push({ box: false, x: cx, z: cz, r: 1.5, y0: 0, y1: 0.8 });
      } else if (c === 'G') {
        floor.tint = 0.34; floor.box(cx - 0.62, 0, cz - 1.05, cx + 0.62, 0.05, cz + 1.05, 0.4); floor.tint = 1;
        for (const [bx, bz, bw, bd] of [[-0.72, 0, 0.12, 1.15], [0.72, 0, 0.12, 1.15], [0, 1.1, 0.72, 0.1]]) trim.box(cx + bx - bw, 0, cz + bz - bd, cx + bx + bw, 0.1, cz + bz + bd, 0.5);
        trim.box(cx - 0.46, 0, cz - 1.4, cx + 0.46, 0.92, cz - 1.22, 0.4); trim.prism(cx, cz - 1.31, 0.3, 0.92, 1.12, 6, 0.3, true, 0.16);
        this.addBox(cx - 0.46, 0, cz - 1.42, cx + 0.46, 1.0, cz - 1.2, 'stone');
        this.spawns.push({ kind: 'grave', x: cx, z: cz, yaw: R() * 6.28, region: reg.id, ready: 0 });
      } else if (c === 'S') this.start = { x: cx, z: cz, yaw: this.map.start.yaw };
      if (c === 'D' || c === 'd') {
        const h = 3.4, top = hts[z * 100 + x];
        wall.quad(x * S, h, (z + 1) * S, 0, 0, -S, 0, top - h, 0); wall.quad((x + 1) * S, h, z * S, 0, 0, S, 0, top - h, 0);
        wall.quad(x * S, h, z * S, S, 0, 0, 0, 0, S);
        this.addBox(x * S, h, z * S, (x + 1) * S, 12, (z + 1) * S, 'wall');
        this.occ.push({ box: true, x0: x * S, x1: (x + 1) * S, z0: z * S, z1: (z + 1) * S, y0: h, y1: top });
      }
    }
    // Crypt ribs.
    for (const r of this.map.regions) if (!r.open) for (let z = 3.5; z < this.rows - 1; z += 4) {
      const zc = z * S; trim.box((r.x0) * S, r.ceiling - 0.5, zc - 0.28, (r.x1) * S, r.ceiling, zc + 0.28, 0.6, true);
    }
    for (const [ax, az, bx, bz] of this.map.beams) {
      const [x0, z0] = this.center(ax, az), [x1, z1] = this.center(bx, bz);
      const o = { box: true, x0: Math.min(x0, x1) - 0.32, x1: Math.max(x0, x1) + 0.32, z0: Math.min(z0, z1) - 0.32, z1: Math.max(z0, z1) + 0.32, y0: 5.2, y1: 5.75 };
      trim.box(o.x0, o.y0, o.z0, o.x1, o.y1, o.z1, 0.6, true); this.occ.push(o);
    }
    // Trim around gates.
    for (const dr of this.map.doors) for (const [run, len] of [[dr.cells, dr.cells.length], [dr.also, dr.also.length]]) {
      const x0 = run[0][0] * S, z0 = run[0][1] * S, z1 = z0 + len * S;
      for (const x of [x0 - 0.12, x0 + S - 0.16]) {
        trim.box(x, 0, z0 - 0.34, x + 0.28, 3.4, z0 + 0.08, 0.5); trim.box(x, 0, z1 - 0.08, x + 0.28, 3.4, z1 + 0.34, 0.5);
        trim.box(x - 0.04, 3.4, z0 - 0.42, x + 0.32, 3.86, z1 + 0.42, 0.5, true);
      }
    }
    // Rubble in the corners and along walls.
    const r2 = rng(5);
    for (let k = 0; k < 46; k++) {
      const cx = 1 + Math.floor(r2() * (this.cols - 2)), cz = 1 + Math.floor(r2() * (this.rows - 2));
      if (this.cell(cx, cz) !== '.') continue;
      const sx = this.solid(cx - 1, cz) ? -1 : this.solid(cx + 1, cz) ? 1 : 0, sz = this.solid(cx, cz - 1) ? -1 : this.solid(cx, cz + 1) ? 1 : 0;
      if (!sx && !sz) continue;
      const [x, z] = this.center(cx, cz);
      for (let j = 0; j < 3; j++) { const s = 0.09 + r2() * 0.2; const px = x + (sx ? sx * (0.92 - s) : (r2() - 0.5) * 1.6), pz = z + (sz ? sz * (0.92 - s) : (r2() - 0.5) * 1.6); trim.prism(px, pz, s, 0, s * (0.7 + r2() * 0.8), 5, 0.5, true, s * 0.6); }
    }

    for (const t of this.map.torches) {
      const [x, z] = this.center(t.at[0], t.at[1]);
      this.torches.push({ x: x + t.off[0], y: t.y, z: z + t.off[1], r: 9.5, nx: Math.sign(t.off[0]) * (Math.abs(t.off[0]) > Math.abs(t.off[1]) ? 1 : 0), nz: Math.sign(t.off[1]) * (Math.abs(t.off[1]) > Math.abs(t.off[0]) ? 1 : 0) });
    }

    this.finish(wall, worldMaterial(tex.wall));
    this.finish(floor, worldMaterial(tex.floor, { gloss: 1.5 }));
    this.finish(trim, worldMaterial(tex.trim));
    this.bakeProbes();

    // Dark water in the well.
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d3a3a }));
    water.position.set(this.well.x, 0.99, this.well.z); this.group.add(water);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(50, 20, 12), skyMaterial());
    this.sky.frustumCulled = false; this.sky.renderOrder = 10;   // drawn last so hidden sky costs nothing
    this.group.add(this.sky);
  }

  wallFace(b, x, z, dx, dz, y0, y1) {
    const S = this.S, h = y1 - y0;
    if (dx === 1) b.quad((x + 1) * S, y0, (z + 1) * S, 0, 0, -S, 0, h, 0);
    if (dx === -1) b.quad(x * S, y0, z * S, 0, 0, S, 0, h, 0);
    if (dz === 1) b.quad(x * S, y0, (z + 1) * S, S, 0, 0, 0, h, 0);
    if (dz === -1) b.quad((x + 1) * S, y0, z * S, -S, 0, 0, 0, h, 0);
  }

  window(wall, trim, x, z, dx, dz, h) {
    const S = this.S, sill = 0.95, top = 2.95, [cx, cz] = this.center(x, z);
    this.wallFace(wall, x, z, dx, dz, 0, sill); this.wallFace(wall, x, z, dx, dz, top, h);
    // Tunnel through the wall, closed by darkness at the far end.
    const x0 = x * S, x1 = x0 + S, z0 = z * S, z1 = z0 + S;
    wall.tint = 0.55;
    wall.quad(x0, sill, z1, S, 0, 0, 0, 0, -S); wall.quad(x0, top, z0, S, 0, 0, 0, 0, S);
    if (dx) { wall.quad(x0, sill, z0, S, 0, 0, 0, top - sill, 0); wall.quad(x1, sill, z1, -S, 0, 0, 0, top - sill, 0); }
    else { wall.quad(x0, sill, z1, 0, 0, -S, 0, top - sill, 0); wall.quad(x1, sill, z0, 0, 0, S, 0, top - sill, 0); }
    wall.tint = 0.02;
    if (dx === 1) wall.quad(x0 + 0.05, sill, z1, 0, 0, -S, 0, top - sill, 0); if (dx === -1) wall.quad(x1 - 0.05, sill, z0, 0, 0, S, 0, top - sill, 0);
    if (dz === 1) wall.quad(x0, sill, z0 + 0.05, S, 0, 0, 0, top - sill, 0); if (dz === -1) wall.quad(x1, sill, z1 - 0.05, -S, 0, 0, 0, top - sill, 0);
    wall.tint = 1;
    // Frame.
    const fx = cx + dx, fz = cz + dz, t = 0.12;
    const bar = (a0, a1, y0, y1) => dx ? trim.box(fx - t, y0, fz + a0, fx + t, y1, fz + a1, 0.5, true) : trim.box(fx + a0, y0, fz - t, fx + a1, y1, fz + t, 0.5, true);
    bar(-1.18, 1.18, sill - 0.2, sill); bar(-1.18, 1.18, top, top + 0.26); bar(-1.18, -0.94, sill, top); bar(0.94, 1.18, sill, top);
    const reg = this.regionAt((x + dx + 0.5) * S);
    this.spawns.push({ kind: 'window', x: cx + dx * 2.0, z: cz + dz * 2.0, ox: cx - dx * 0.55, oz: cz - dz * 0.55, sill, yaw: Math.atan2(-dx, -dz), region: reg.id, ready: 0 });
  }

  // --- light baking -------------------------------------------------------
  blocked(ox, oy, oz, tx, ty, tz) {
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    for (const c of this.occ) if (segHits(c, ox, oy, oz, dx, dy, dz)) return true;
    return false;
  }

  lightAt(x, y, z, nx, ny, nz, amb, torch, direct = true) {
    const reg = this.regionAt(x), sx = x + nx * 0.06, sy = y + ny * 0.06 + 0.02, sz = z + nz * 0.06;
    const sky = reg.open ? 1 : 0;
    let near = 9;
    if (ny > 0.5 && y < 1.2) for (const c of this.occ) {
      if (c.y0 > 1 || c.y1 <= y + 0.1) continue;
      const d = c.box ? Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1)) : Math.max(0, Math.hypot(x - c.x, z - c.z) - c.r);
      if (d < near) near = d;
    }
    const ao = ny > 0.5 ? lerp(0.42, 1, smooth(near / 1.3)) : ny < -0.5 ? 0.55 : lerp(0.5, 1, clamp01(y / 1.2));
    const up = 0.62 + 0.38 * ny;
    amb[0] = (sky ? 0.145 : 0.082) * up * ao; amb[1] = (sky ? 0.2 : 0.112) * up * ao; amb[2] = (sky ? 0.3 : 0.135) * up * ao;
    let moon = 0;
    if (sky) {
      const m = U.uMoonDir.value, c = nx * m.x + ny * m.y + nz * m.z;
      if (c > 0.02 && !this.blocked(sx, sy, sz, sx + m.x * 26, sy + m.y * 26, sz + m.z * 26)) moon = c;
      const mc = U.uMoonCol.value; if (direct) { amb[0] += moon * mc.r * 0.95; amb[1] += moon * mc.g * 0.95; amb[2] += moon * mc.b * 0.95; }
    }
    torch[0] = torch[1] = torch[2] = 0;
    for (const t of this.torches) {
      const dx = t.x - sx, dy = t.y + 0.25 - sy, dz = t.z - sz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > t.r * t.r) continue;
      const d = Math.sqrt(d2), ndl = (dx * nx + dy * ny + dz * nz) / d;
      if (ndl < -0.15) continue;
      if (d > 0.6 && this.blocked(sx, sy, sz, t.x, t.y + 0.25, t.z)) continue;
      const q = 1 - d2 / (t.r * t.r), k = 2.1 * q * q * q / (0.65 + d * 0.32) * (0.22 + 0.78 * Math.max(0, ndl));
      torch[0] += k * 1.0; torch[1] += k * 0.5; torch[2] += k * 0.17;
    }
    return moon;
  }

  finish(b, mat) {
    const n = b.p.length / 3, al = new Float32Array(n * 3), at = new Float32Array(n * 3), A = [0, 0, 0], T = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      this.lightAt(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2], b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2], A, T);
      for (let k = 0; k < 3; k++) { al[i * 3 + k] = A[k] * b.t[i]; at[i * 3 + k] = T[k] * b.t[i]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('aLight', new THREE.BufferAttribute(al, 3)); g.setAttribute('aTorch', new THREE.BufferAttribute(at, 3));
    g.setIndex(b.i);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; this.group.add(m);
    return m;
  }

  // One light sample per square metre, used to light characters and props.
  bakeProbes() {
    const w = Math.ceil(this.w), d = Math.ceil(this.d); this.pw = w; this.pd = d;
    this.probes = new Float32Array(w * d * 4); const A = [0, 0, 0], T = [0, 0, 0];
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      if (this.solid(Math.floor((x + 0.5) / this.S), Math.floor((z + 0.5) / this.S))) continue;
      const moon = this.lightAt(x + 0.5, 1.2, z + 0.5, 0, 1, 0, A, T, false), i = (z * w + x) * 4;
      // Light without a direction: undo most of the angle falloff.
      const s = v => 0.95 * v / (1 + v * 0.55); this.probes[i] = s(A[0] + T[0]); this.probes[i + 1] = s(A[1] + T[1]); this.probes[i + 2] = s(A[2] + T[2]); this.probes[i + 3] = moon > 0 ? 1 : 0.12;
    }
  }
  probe(x, z, out) {
    const px = clamp(x - 0.5, 0, this.pw - 1.001), pz = clamp(z - 0.5, 0, this.pd - 1.001);
    const xi = px | 0, zi = pz | 0, fx = px - xi, fz = pz - zi, P = this.probes, w = this.pw;
    for (let k = 0; k < 4; k++) {
      const a = P[(zi * w + xi) * 4 + k], b = P[(zi * w + xi + 1) * 4 + k], c = P[((zi + 1) * w + xi) * 4 + k], d = P[((zi + 1) * w + xi + 1) * 4 + k];
      out[k] = (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
    }
    return out;
  }

  // The torches seen from a point, as one light: its direction and strength.
  keyLight(x, y, z, dir, col) {
    let sum = 0; dir.set(0, 0, 0); for (const t of this.torches) { const dx = t.x - x, dy = t.y + 0.25 - y, dz = t.z - z, d2 = dx * dx + dy * dy + dz * dz, r = t.r * 1.15; if (d2 > r * r || this.blocked(x, y, z, t.x, t.y + 0.25, t.z)) continue; const d = Math.sqrt(d2) || 1, q = 1 - d2 / (r * r), k = 1.9 * q * q / (0.65 + d * 0.32); sum += k; dir.x += dx / d * k; dir.y += dy / d * k; dir.z += dz / d * k; }
    const l = dir.length(); if (l > 1e-4) dir.divideScalar(l); else dir.set(0, 1, 0); col.set(l, l * 0.5, l * 0.17); return sum;
  }

  // --- collision ----------------------------------------------------------
  // Pushes a vertical cylinder out of anything taller than a step.
  collide(p, r, feet, height, step) {
    let touched = false;
    for (let pass = 0; pass < 2; pass++) for (const c of this.colliders) {
      if (!c.on || c.y1 <= feet + step || c.y0 >= feet + height) continue;
      if (c.box) {
        const qx = clamp(p.x, c.x0, c.x1), qz = clamp(p.z, c.z0, c.z1), dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        touched = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; } else {
          const l = p.x - c.x0, rr = c.x1 - p.x, t = p.z - c.z0, b = c.z1 - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = c.x0 - r; else if (m === rr) p.x = c.x1 + r; else if (m === t) p.z = c.z0 - r; else p.z = c.z1 + r;
        }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z, R = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        touched = true;
        const d = Math.sqrt(d2) || 1e-4, k = (R - d) / d; p.x += dx * k; p.z += dz * k;
      }
    }
    return touched;
  }

  ground(x, z, r, feet, step) {
    let g = 0; const rr = r * 0.6;
    for (const c of this.colliders) {
      if (!c.on || c.y1 > feet + step || c.y1 <= g) continue;
      const inside = c.box ? x > c.x0 - rr && x < c.x1 + rr && z > c.z0 - rr && z < c.z1 + rr : (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + rr) ** 2;
      if (inside) g = c.y1;
    }
    return g;
  }

  // Nearest solid surface along a unit ray. Fills and returns this.hit, or null.
  raycast(ox, oy, oz, dx, dy, dz, max, ignoreLow = 0) {
    const h = this.hit; let best = max; h.col = null;
    for (const c of this.colliders) {
      if (!c.on || c.y1 < ignoreLow) continue;
      const t = c.box ? rayBox(c, ox, oy, oz, dx, dy, dz, best) : rayCyl(c, ox, oy, oz, dx, dy, dz, best);
      if (t >= 0 && t < best) { best = t; h.col = c; h.nx = RN[0]; h.ny = RN[1]; h.nz = RN[2]; }
    }
    if (dy < -1e-5) { const t = -oy / dy; if (t >= 0 && t < best) { best = t; h.col = FLOOR; h.nx = 0; h.ny = 1; h.nz = 0; } }
    if (dy > 1e-5) {
      const t = (5 - oy) / dy;
      if (t >= 0 && t < best && !this.regionAt(ox + dx * t).open) { best = t; h.col = FLOOR; h.nx = 0; h.ny = -1; h.nz = 0; }
    }
    if (!h.col) return null;
    h.t = best; h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
    return h;
  }
  sees(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    for (const c of this.colliders) if (c.on && segHits(c, ax, ay, az, dx, dy, dz)) return false;
    return true;
  }

  // --- navigation ---------------------------------------------------------
  initNav() {
    this.nx = Math.round(this.w / NAV); this.nz = Math.round(this.d / NAV);
    this.walk = new Uint8Array(this.nx * this.nz); this.dist = new Uint16Array(this.nx * this.nz).fill(INF);
    this.buckets = Array.from({ length: 8 }, () => []);
    this.refreshNav();
  }
  refreshNav() {
    for (let z = 0; z < this.nz; z++) for (let x = 0; x < this.nx; x++) {
      const px = (x + 0.5) * NAV, pz = (z + 0.5) * NAV; let ok = 1;
      for (const c of this.colliders) {
        if (!c.on || c.y0 > 1.2 || c.y1 < 0.3) continue;
        if (c.box ? px > c.x0 - NAV_R && px < c.x1 + NAV_R && pz > c.z0 - NAV_R && pz < c.z1 + NAV_R : (px - c.x) ** 2 + (pz - c.z) ** 2 < (c.r + NAV_R) ** 2) { ok = 0; break; }
      }
      this.walk[z * this.nx + x] = ok;
    }
  }
  walkable(x, z) { const a = (x / NAV) | 0, b = (z / NAV) | 0; return a >= 0 && b >= 0 && a < this.nx && b < this.nz && this.walk[b * this.nx + a] === 1; }

  // Distance from every reachable cell to the player.
  updateFlow(px, pz) {
    const { nx, nz, walk, dist, buckets } = this; dist.fill(INF);
    for (const b of buckets) b.length = 0;
    const cx = (px / NAV) | 0, cz = (pz / NAV) | 0;
    let seeded = false;
    for (let rad = 0; rad <= 5 && !seeded; rad++) for (let z = cz - rad; z <= cz + rad; z++) for (let x = cx - rad; x <= cx + rad; x++) {
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue; const i = z * nx + x;
      if (walk[i] && dist[i] === INF) { dist[i] = 0; buckets[0].push(i); seeded = true; }
    }
    let empty = 0;
    for (let d = 0; empty < 8; d++) {
      const q = buckets[d & 7]; if (!q.length) { empty++; continue; } empty = 0;
      for (let k = 0; k < q.length; k++) {
        const i = q[k]; if (dist[i] !== d) continue;
        const x = i % nx, z = (i / nx) | 0;
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oz) continue; const ax = x + ox, az = z + oz; if (ax < 0 || az < 0 || ax >= nx || az >= nz) continue;
          const j = az * nx + ax; if (!walk[j]) continue;
          if (ox && oz && (!walk[z * nx + ax] || !walk[az * nx + x])) continue;
          const nd = d + (ox && oz ? 7 : 5); if (nd < dist[j]) { dist[j] = nd; buckets[nd & 7].push(j); }
        }
      }
      q.length = 0;
    }
  }
  pathDistance(x, z) { const a = clamp((x / NAV) | 0, 0, this.nx - 1), b = clamp((z / NAV) | 0, 0, this.nz - 1), d = this.dist[b * this.nx + a]; return d === INF ? Infinity : d / 5 * NAV; }

  lineWalkable(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.walkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  // Point a few cells further along the path to the player.
  nextPoint(x, z, out) {
    const { nx, nz, dist } = this; let cx = clamp((x / NAV) | 0, 0, nx - 1), cz = clamp((z / NAV) | 0, 0, nz - 1);
    out.x = x; out.z = z; let found = false;
    for (let s = 0; s < 9; s++) {
      let bd = dist[cz * nx + cx], bx = cx, bz = cz;
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        const ax = cx + ox, az = cz + oz; if (ax < 0 || az < 0 || ax >= nx || az >= nz) continue;
        if (ox && oz && bd !== INF && (!this.walk[cz * nx + ax] || !this.walk[az * nx + cx])) continue;
        const v = dist[az * nx + ax]; if (v < bd) { bd = v; bx = ax; bz = az; }
      }
      if (bx === cx && bz === cz) break;
      cx = bx; cz = bz; const px = (cx + 0.5) * NAV, pz = (cz + 0.5) * NAV;
      if (s > 0 && !this.lineWalkable(x, z, px, pz)) break;
      out.x = px; out.z = pz; found = true;
    }
    return found;
  }
}

const FLOOR = { tag: 'floor' };
const RN = [0, 0, 0];

function rayBox(c, ox, oy, oz, dx, dy, dz, max) {
  let t0 = 0, t1 = max, ax = -1, sg = 0;
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  let a = (c.x0 - ox) * ix, b = (c.x1 - ox) * ix; if (a > b) { const s = a; a = b; b = s; } if (a > t0) { t0 = a; ax = 0; sg = dx > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) return -1;
  a = (c.y0 - oy) * iy; b = (c.y1 - oy) * iy; if (a > b) { const s = a; a = b; b = s; } if (a > t0) { t0 = a; ax = 1; sg = dy > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) return -1;
  a = (c.z0 - oz) * iz; b = (c.z1 - oz) * iz; if (a > b) { const s = a; a = b; b = s; } if (a > t0) { t0 = a; ax = 2; sg = dz > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) return -1;
  if (ax < 0) return -1;     // started inside: ignore
  RN[0] = ax === 0 ? sg : 0; RN[1] = ax === 1 ? sg : 0; RN[2] = ax === 2 ? sg : 0;
  return t0;
}
function rayCyl(c, ox, oy, oz, dx, dy, dz, max) {
  const px = ox - c.x, pz = oz - c.z, A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - c.r * c.r;
  let best = -1;
  if (A > 1e-9 && C > 0) {
    const D = B * B - A * C;
    if (D >= 0) { const t = (-B - Math.sqrt(D)) / A; if (t >= 0 && t < max) { const y = oy + dy * t; if (y >= c.y0 && y <= c.y1) { best = t; RN[0] = (px + dx * t) / c.r; RN[1] = 0; RN[2] = (pz + dz * t) / c.r; } } }
  }
  if (dy < -1e-6 && oy > c.y1) { const t = (c.y1 - oy) / dy; if (t < max && (best < 0 || t < best)) { const x = px + dx * t, z = pz + dz * t; if (x * x + z * z <= c.r * c.r) { best = t; RN[0] = 0; RN[1] = 1; RN[2] = 0; } } }
  return best;
}
// Does the segment o + d*[0..1] touch the shape?
function segHits(c, ox, oy, oz, dx, dy, dz) {
  if (c.box) {
    let t0 = 0, t1 = 1, a, b, i;
    i = 1 / (dx || 1e-9); a = (c.x0 - ox) * i; b = (c.x1 - ox) * i; if (a > b) { t0 = Math.max(t0, b); t1 = Math.min(t1, a); } else { t0 = Math.max(t0, a); t1 = Math.min(t1, b); } if (t0 > t1) return false;
    i = 1 / (dz || 1e-9); a = (c.z0 - oz) * i; b = (c.z1 - oz) * i; if (a > b) { t0 = Math.max(t0, b); t1 = Math.min(t1, a); } else { t0 = Math.max(t0, a); t1 = Math.min(t1, b); } if (t0 > t1) return false;
    i = 1 / (dy || 1e-9); a = (c.y0 - oy) * i; b = (c.y1 - oy) * i; if (a > b) { t0 = Math.max(t0, b); t1 = Math.min(t1, a); } else { t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    return t0 <= t1;
  }
  const px = ox - c.x, pz = oz - c.z, A = dx * dx + dz * dz; if (A < 1e-9) return false;
  const B = px * dx + pz * dz, C = px * px + pz * pz - c.r * c.r, D = B * B - A * C; if (D < 0) return false;
  const t = clamp(-B / A, 0, 1); const qx = px + dx * t, qz = pz + dz * t; if (qx * qx + qz * qz > c.r * c.r) return false;
  const y = oy + dy * t; return y >= c.y0 && y <= c.y1;
}
