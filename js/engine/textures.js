// Tileable stone textures drawn at start-up. Swapped for full PBR sets in the
// graphics phase; the materials only need a `map`.
import * as THREE from '../../lib/three.min.js';

const N = 256;

// Tileable value noise.
function makeNoise(period) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = Math.random();
  return (u, v) => {
    const x = u * period, y = v * period, xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const w = (a, b) => g[(((b % period) + period) % period) * period + (((a % period) + period) % period)];
    return (w(xi, yi) * (1 - fx) + w(xi + 1, yi) * fx) * (1 - fy) + (w(xi, yi + 1) * (1 - fx) + w(xi + 1, yi + 1) * fx) * fy;
  };
}
function fbm() {
  const a = makeNoise(5), b = makeNoise(13), c = makeNoise(41), d = makeNoise(128);
  return (u, v) => a(u, v) * 0.38 + b(u, v) * 0.27 + c(u, v) * 0.19 + d(u, v) * 0.16;
}

function paint(size, fn) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const cx = cv.getContext('2d'), im = cx.createImageData(size, size), px = im.data, out = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    out[3] = 255; fn((x + 0.5) / size, (y + 0.5) / size, out);
    px[i] = out[0]; px[i + 1] = out[1]; px[i + 2] = out[2]; px[i + 3] = out[3];
  }
  cx.putImageData(im, 0, 0);
  return cv;
}

function toTexture(cv, aniso = 4) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}

// Rows of blocks with chiselled edges. `rows` and `cols` tile across the image.
function blocks({ rows, cols, base, offset, bevel, moss, crack }) {
  const n1 = fbm(), n2 = fbm(), chips = makeNoise(64), tone = [];
  for (let i = 0; i < rows * cols * 2; i++) tone.push(0.8 + Math.random() * 0.36);
  return (u, v, o) => {
    const r = Math.floor(v * rows), fv = v * rows - r;
    const uu = (u * cols + (offset ? (r % 2) * 0.5 : 0) + cols) % cols;
    const c = Math.floor(uu), fu = uu - c;
    const n = n1(u, v), m = n2(u, v);
    const wob = (n - 0.5) * 0.09;
    const ex = Math.min(fu, 1 - fu) * (rows / cols) * (rows > cols ? 1.6 : 1) + wob * 0.6, ey = Math.min(fv, 1 - fv) + wob;
    const e = Math.min(ex, ey);
    let k = tone[r * cols + c] * (0.6 + n * 0.8);
    if (e < bevel) k *= 0.28 + 0.4 * Math.max(0, e / bevel);                       // mortar
    else if (e < bevel * 2.2) k *= (fv < 0.5 ? 1.24 : 0.78);                        // lit top edge, shaded bottom
    if (crack) k *= 0.86 + 0.24 * chips(u, v);                                        // uneven dressing
    k *= 0.9 + Math.random() * 0.2;                                                    // grain
    const mo = moss * Math.max(0, m - 0.55) * 3.4 * (e < bevel * 1.8 ? 2 : 0.7);
    const g = Math.min(1, mo);
    o[0] = Math.min(255, 255 * k * (base[0] * (1 - g) + 0.24 * g));
    o[1] = Math.min(255, 255 * k * (base[1] * (1 - g) + 0.31 * g));
    o[2] = Math.min(255, 255 * k * (base[2] * (1 - g) + 0.22 * g));
  };
}

export function stoneTextures() {
  return {
    wall: toTexture(paint(N * 2, blocks({ rows: 6, cols: 3, base: [0.5, 0.52, 0.55], offset: true, bevel: 0.055, moss: 0.55, crack: true }))),
    floor: toTexture(paint(N * 2, blocks({ rows: 4, cols: 3, base: [0.4, 0.42, 0.45], offset: true, bevel: 0.04, moss: 0.75, crack: true }))),
    trim: toTexture(paint(N, blocks({ rows: 2, cols: 1, base: [0.6, 0.59, 0.57], offset: false, bevel: 0.025, moss: 0.4, crack: true }))),
  };
}

// Sprite atlas for particles: 4 x 2 tiles.
// 0 soft glow, 1 shard, 2 smoke, 3 muzzle star, 4 splat, 5 ring, 6 scorch, 7 blob shadow
export function spriteAtlas() {
  const T = 128, cv = document.createElement('canvas'); cv.width = T * 4; cv.height = T * 2;
  const cx = cv.getContext('2d'); const n = fbm(), nn = fbm();
  const tile = (i, fn) => {
    const im = cx.createImageData(T, T);
    for (let y = 0, p = 0; y < T; y++) for (let x = 0; x < T; x++, p += 4) {
      const u = (x + 0.5) / T * 2 - 1, v = (y + 0.5) / T * 2 - 1;
      const a = Math.max(0, Math.min(1, fn(u, v, Math.hypot(u, v), Math.atan2(v, u))));
      im.data[p] = im.data[p + 1] = im.data[p + 2] = 255; im.data[p + 3] = a * 255;
    }
    cx.putImageData(im, (i % 4) * T, Math.floor(i / 4) * T);
  };
  const s = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  tile(0, (u, v, r) => Math.pow(Math.max(0, 1 - r), 2.2));
  tile(1, (u, v) => 1 - s(0.62, 0.8, Math.abs(u) * 0.9 + Math.abs(v) * 0.7));
  tile(2, (u, v, r) => s(1, 0.1, r) * (0.25 + 1.1 * n(u * 0.5 + 0.5, v * 0.5 + 0.5)) * 0.9);
  tile(3, (u, v, r, a) => { const sp = Math.pow(Math.abs(Math.cos(a * 2.5 + 0.4)), 7) * 0.72 + Math.pow(Math.abs(Math.cos(a * 4 + 1.1)), 16) * 0.32 + 0.2; return s(sp, sp * 0.15, r) + s(0.42, 0, r); });
  tile(4, (u, v, r, a) => { const e = 0.5 + 0.34 * (nn((Math.cos(a) + 1) * 0.5, (Math.sin(a) + 1) * 0.5) - 0.35) * 2; const drop = nn(u * 0.5 + 0.5, v * 0.5 + 0.5) > 0.63 && r < 0.92 ? 1 : 0; return Math.max(s(e + 0.05, e - 0.06, r), drop * 0.8); });
  tile(5, (u, v, r) => s(0.6, 0.86, r) * s(1, 0.92, r));
  tile(6, (u, v, r) => s(0.95, 0.12, r + (n(u * 0.5 + 0.5, v * 0.5 + 0.5) - 0.5) * 0.7));
  tile(7, (u, v, r) => s(1, 0.1, r));
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
