// Procedural humanoid rig shared by the player and every undead.
// A pose is 15 joint positions. Limbs are solved with two-bone IK, feet follow
// a gait that never slides, and the same joints become a ragdoll on death.
import { clamp, clamp01, lerp, smooth } from '../core/math.js';

export const J = { PELVIS: 0, NECK: 1, HEAD: 2, SHL: 3, ELL: 4, HAL: 5, SHR: 6, ELR: 7, HAR: 8, HIPL: 9, KNL: 10, FTL: 11, HIPR: 12, KNR: 13, FTR: 14 };
export const JOINTS = 15;

export const DIM = { hipW: 0.1, spine: 0.5, shW: 0.21, upper: 0.29, fore: 0.31, thigh: 0.44, shin: 0.45, head: 0.2, ankle: 0.09 };

// Two-bone IK. Writes the middle joint; clamps the end joint into reach.
export function ik(P, a, m, e, la, lb, px, py, pz) {
  a *= 3; m *= 3; e *= 3;
  let dx = P[e] - P[a], dy = P[e + 1] - P[a + 1], dz = P[e + 2] - P[a + 2], d = Math.hypot(dx, dy, dz) || 1e-4;
  dx /= d; dy /= d; dz /= d;
  const max = (la + lb) * 0.999, min = Math.abs(la - lb) + 0.02;
  if (d > max || d < min) { d = clamp(d, min, max); P[e] = P[a] + dx * d; P[e + 1] = P[a + 1] + dy * d; P[e + 2] = P[a + 2] + dz * d; }
  const pr = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - pr * pr)), k = px * dx + py * dy + pz * dz;
  px -= dx * k; py -= dy * k; pz -= dz * k; const l = Math.hypot(px, py, pz) || 1; h && (px /= l, py /= l, pz /= l);
  P[m] = P[a] + dx * pr + px * h; P[m + 1] = P[a + 1] + dy * pr + py * h; P[m + 2] = P[a + 2] + dz * pr + pz * h;
}

// Foot offset for gait phase p: planted (moving back) for `st`, then swinging.
const foot = { f: 0, y: 0 };
export function gait(p, st, stride, lift) {
  p -= Math.floor(p);
  if (p < st) { foot.f = lerp(stride / 2, -stride / 2, p / st); foot.y = 0; } else { const u = (p - st) / (1 - st); foot.f = lerp(-stride / 2, stride / 2, smooth(u)); foot.y = lift * Math.sin(Math.PI * u); }
  return foot;
}

const L = new Float32Array(JOINTS * 3);

// Poses an undead `e` into e.joints (world space). Local axes here: x right,
// y up, z forward; converted to world at the end.
export function poseUndead(e, time) {
  const b = e.type.body, s = e.scale, sp = e.animSpeed, run = clamp01(sp / e.type.speed[1]);
  const T = time + e.seed * 10, ph = e.phase, cyc = ph * Math.PI * 2;
  const cw = Math.cos(e.yaw), sw = Math.sin(e.yaw);
  const wind = e.wind, strike = e.strike, stag = e.stag, reach = e.arms;
  // World-space flinch into local axes.
  const flx = e.flX * cw - e.flZ * sw, flf = -e.flX * sw - e.flZ * cw, hdx = e.hdX * cw - e.hdZ * sw, hdf = -e.hdX * sw - e.hdZ * cw;

  const lean = b.lean * (0.45 + 0.55 * run) - wind * 0.28 + strike * 0.42 - stag * 0.3;
  const sway = b.sway * Math.sin(cyc) * (0.4 + 0.6 * run) + 0.02 * Math.sin(T * 1.3);
  const drop = stag * 0.1 + strike * 0.07 + (1 - run) * 0.01 + b.lean * 0.05;
  const px = sway, py = b.hipH - drop + 0.03 * Math.cos(cyc * 2) * run, pf = -Math.sin(lean) * 0.12;
  L[0] = px; L[1] = py; L[2] = pf;
  const nx = px + sway * 0.7 + flx + 0.03 * Math.sin(T * 0.9), ny = py + DIM.spine * Math.cos(lean) - Math.abs(flf) * 0.25, nf = pf + DIM.spine * Math.sin(lean) + flf;
  L[3] = nx; L[4] = ny; L[5] = nf;
  const tilt = 0.32 * Math.sin(e.seed * 40) + 0.12 * Math.sin(T * 1.7);
  L[6] = nx + Math.sin(tilt) * DIM.head * 0.8 + hdx; L[7] = ny + DIM.head * Math.cos(lean * 0.55) * 0.95; L[8] = nf + DIM.head * Math.sin(lean * 0.7) + 0.05 + hdf;

  const tw = Math.sin(cyc) * 0.22 * run + (e.side > 0 ? 0.5 : -0.5) * (wind - strike) + e.twist, tc = Math.cos(tw), ts = Math.sin(tw), droop = 0.05 * Math.sin(e.seed * 90);
  for (const q of [-1, 1]) {
    const sh = q < 0 ? 9 : 18, ha = sh + 6, hip = q < 0 ? 27 : 36, ft = hip + 6;
    L[sh] = nx + q * DIM.shW * tc; L[sh + 1] = ny - 0.06 + q * droop; L[sh + 2] = nf + q * DIM.shW * ts;
    // Arms: dangle and reach, rear up to attack, then rake down.
    const swing = Math.sin(cyc + (q > 0 ? 0 : Math.PI)), lead = e.side === q ? 1 : 0.55;
    let hx = q * (0.05 + 0.03 * Math.sin(T * 1.1 + q)), hy = -b.armDrop - 0.18 * (1 - reach) + swing * 0.05, hf = lerp(0.16, b.armReach, reach) + swing * 0.13 * run;
    if (b.stride > 1.6) { hy += swing * 0.16; hf += swing * 0.2; hx += q * 0.1; }
    const w = wind * lead, k = strike * lead;
    hx = lerp(hx, q * 0.2, w); hy = lerp(hy, 0.42, w); hf = lerp(hf, -0.04, w);
    hx = lerp(hx, -q * 0.12, k); hy = lerp(hy, -0.22, k); hf = lerp(hf, 0.56, k);
    hx = lerp(hx, q * 0.38, stag); hy = lerp(hy, 0.02, stag); hf = lerp(hf, 0.1, stag);
    if (e.rise < 1) { const u = 1 - e.rise; hx = lerp(hx, q * 0.12, u); hy = lerp(hy, 0.5 + 0.08 * Math.sin(T * 9 + q), u); hf = lerp(hf, 0.16, u); }
    L[ha] = L[sh] + hx; L[ha + 1] = L[sh + 1] + hy; L[ha + 2] = L[sh + 2] + hf;
    ik(L, sh / 3, sh / 3 + 1, ha / 3, DIM.upper, DIM.fore, q * 0.32, -1, -0.25);
    // Legs.
    L[hip] = px + q * DIM.hipW; L[hip + 1] = py - 0.04; L[hip + 2] = pf;
    const g = gait(ph + (q > 0 ? 0.5 : 0), b.stance, e.stride, b.lift * (q < 0 ? 1 - b.limp : 1) * run);
    L[ft] = px * 0.5 + q * (DIM.hipW + 0.02) + e.mvX * g.f; L[ft + 1] = DIM.ankle + g.y; L[ft + 2] = e.mvF * g.f - stag * 0.12 * q + strike * 0.12 * q;
    ik(L, hip / 3, hip / 3 + 1, ft / 3, DIM.thigh, DIM.shin, q * 0.12, 0.1, 1);
  }
  const O = e.joints;
  for (let i = 0; i < JOINTS * 3; i += 3) {
    const x = L[i] * s, f = L[i + 2] * s;
    O[i] = e.x + x * cw - f * sw; O[i + 1] = e.y + L[i + 1] * s; O[i + 2] = e.z - x * sw - f * cw;
  }
}

// Matrix for a part that hangs from A towards B, facing away from `back`.
export function bone(M, o, ax, ay, az, bx, by, bz, zx, zy, zz, rest, s) {
  let yx = ax - bx, yy = ay - by, yz = az - bz; const len = Math.hypot(yx, yy, yz) || 1e-4; yx /= len; yy /= len; yz /= len;
  let xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx; let l = Math.hypot(xx, xy, xz);
  if (l < 1e-3) { xx = 1; xy = 0; xz = 0; l = 1; } xx /= l; xy /= l; xz /= l;
  const cx = xy * yz - xz * yy, cy = xz * yx - xx * yz, cz = xx * yy - xy * yx, sy = rest ? len / rest : s;
  M[o] = xx * s; M[o + 1] = xy * s; M[o + 2] = xz * s; M[o + 3] = 0;
  M[o + 4] = yx * sy; M[o + 5] = yy * sy; M[o + 6] = yz * sy; M[o + 7] = 0;
  M[o + 8] = cx * s; M[o + 9] = cy * s; M[o + 10] = cz * s; M[o + 11] = 0;
  M[o + 12] = ax; M[o + 13] = ay; M[o + 14] = az; M[o + 15] = 1;
}

// --- ragdoll ----------------------------------------------------------------
const LINKS = (() => {
  const { PELVIS: P, NECK: N, HEAD: H, SHL, ELL, HAL, SHR, ELR, HAR, HIPL, KNL, FTL, HIPR, KNR, FTR } = J, D = DIM;
  const tw = Math.hypot(D.shW - D.hipW, D.spine), cr = Math.hypot(D.shW + D.hipW, D.spine);
  return [[P, N, D.spine], [SHL, SHR, D.shW * 2], [HIPL, HIPR, D.hipW * 2], [N, SHL, D.shW], [N, SHR, D.shW], [P, HIPL, D.hipW], [P, HIPR, D.hipW],
    [SHL, HIPL, tw], [SHR, HIPR, tw], [SHL, HIPR, cr], [SHR, HIPL, cr], [H, N, D.head], [H, SHL, 0.29], [H, SHR, 0.29],
    [SHL, ELL, D.upper], [ELL, HAL, D.fore], [SHR, ELR, D.upper], [ELR, HAR, D.fore],
    [HIPL, KNL, D.thigh], [KNL, FTL, D.shin], [HIPR, KNR, D.thigh], [KNR, FTR, D.shin]];
})();
const REPEL = [[J.KNL, J.KNR, 0.16], [J.HAL, J.PELVIS, 0.2], [J.HAR, J.PELVIS, 0.2], [J.FTL, J.PELVIS, 0.42], [J.FTR, J.PELVIS, 0.42]];

export function startRagdoll(e, vx, vy, vz, joint, ix, iy, iz, dt = 1 / 60) {
  const P = e.joints, Q = e.prev;
  for (let i = 0; i < JOINTS; i++) {
    // The struck joint takes the full blow, the rest of the body a share.
    const k = i === joint ? 1 : 0.42 + Math.random() * 0.16, j = i * 3;
    Q[j] = P[j] - (vx + ix * k) * dt; Q[j + 1] = P[j + 1] - (vy + iy * k) * dt; Q[j + 2] = P[j + 2] - (vz + iz * k) * dt;
  }
}

const probe = { x: 0, z: 0 };
export function stepRagdoll(e, world, first) {
  const P = e.joints, Q = e.prev, s = e.scale, g = -19 / 3600;
  for (let j = 0; j < JOINTS * 3; j += 3) {
    const vx = (P[j] - Q[j]) * 0.992, vy = (P[j + 1] - Q[j + 1]) * 0.996, vz = (P[j + 2] - Q[j + 2]) * 0.992;
    Q[j] = P[j]; Q[j + 1] = P[j + 1]; Q[j + 2] = P[j + 2];
    P[j] += vx; P[j + 1] += vy + g; P[j + 2] += vz;
  }
  for (let it = 0; it < 4; it++) {
    for (const [a, b, r] of LINKS) link(P, a * 3, b * 3, r * s, false);
    for (const [a, b, r] of REPEL) link(P, a * 3, b * 3, r * s, true);
    for (let j = 0; j < JOINTS * 3; j += 3) {
      const r = (j === 6 ? 0.12 : j < 9 || (j > 24 && j % 9 === 0) ? 0.11 : 0.06) * s;
      if (P[j + 1] < r) { P[j + 1] = r; Q[j] = lerp(Q[j], P[j], 0.24); Q[j + 2] = lerp(Q[j + 2], P[j + 2], 0.24); }
    }
  }
  if (first) for (const j of [0, 6, 15, 24, 33, 42]) {
    probe.x = P[j]; probe.z = P[j + 2];
    if (world.collide(probe, 0.12, P[j + 1] - 0.08, 0.16, 0.05)) { P[j] = probe.x; P[j + 2] = probe.z; }
  }
}
function link(P, a, b, r, min) {
  const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
  if (min && d > r) return;
  const k = (d - r) / d * 0.5; P[a] += dx * k; P[a + 1] += dy * k; P[a + 2] += dz * k; P[b] -= dx * k; P[b + 1] -= dy * k; P[b + 2] -= dz * k;
}
