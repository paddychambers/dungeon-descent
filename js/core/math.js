export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp01((v - a) / (b - a));
export const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - t) * (1 - t);
export const easeOutBack = t => { const c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
// Frame-rate independent approach toward b.
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[(Math.random() * arr.length) | 0];
export const chance = p => Math.random() < p;
export const wrapAngle = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

export function weighted(table) {
  let sum = 0;
  for (const e of table) sum += e.w;
  let r = Math.random() * sum;
  for (const e of table) if ((r -= e.w) <= 0) return e;
  return table[table.length - 1];
}

// Damped spring around zero. Kick it with `v += impulse`.
export class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
  step(dt) {
    // Sub-stepped so stiff springs stay stable at low frame rates.
    const n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  reset() { this.x = 0; this.v = 0; }
}

// Distance from point P to segment AB, returning the parameter along AB too.
export function closestRaySegment(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, out) {
  // Ray direction must be unit length. Finds nearest approach of ray and segment.
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const wx = ox - ax, wy = oy - ay, wz = oz - az;
  const b = dx * ux + dy * uy + dz * uz;
  const c = ux * ux + uy * uy + uz * uz;
  const d = dx * wx + dy * wy + dz * wz;
  const e = ux * wx + uy * wy + uz * wz;
  const den = c - b * b;
  let s = den > 1e-6 ? clamp01((e - b * d) / den) : 0;
  let t = b * s - d;
  if (t < 0) { t = 0; s = c > 1e-6 ? clamp01(e / c) : 0; }
  const px = ox + dx * t - (ax + ux * s), py = oy + dy * t - (ay + uy * s), pz = oz + dz * t - (az + uz * s);
  out.t = t; out.s = s; out.d2 = px * px + py * py + pz * pz;
  return out;
}
