// Every model in the game, built from code. Units are metres; characters and
// guns face -Z. Guns have their origin at the trigger-hand grip.
import * as THREE from '../../lib/three.min.js';
import { Sculpt } from './sculpt.js';
import { characterMaterial } from './shaders.js';
import { DIM } from './rig.js';

const BONE = [0.62, 0.58, 0.46], DARK = [0.03, 0.03, 0.035], STEEL = [0.3, 0.33, 0.37], STEEL_D = [0.12, 0.13, 0.15], BRASS = [0.62, 0.38, 0.12], WOOD = [0.2, 0.1, 0.05], LEATHER = [0.17, 0.1, 0.06];

// --- undead -----------------------------------------------------------------
// Bodies are painted near-white and tinted per enemy.
export function undeadParts(type) {
  const run = type.id === 'runner', W = [0.92, 0.9, 0.86], RAG = run ? [0.3, 0.2, 0.2] : [0.34, 0.36, 0.4], EYE = type.eye, D = DIM;
  const part = fn => { const s = new Sculpt(7); s.rough = 0.12; fn(s); return s.build(); };
  return {
    pelvis: part(s => { s.box(0, -0.02, 0, 0.27, 0.18, 0.19, RAG, { topW: 0.86 }); s.box(0, -0.2, -0.09, 0.15, 0.24, 0.03, RAG, { topW: 1.3 }); s.box(0.04, -0.22, 0.09, 0.2, 0.3, 0.03, RAG, { topW: 1.1 }); s.box(0, 0.06, 0, 0.29, 0.05, 0.21, LEATHER); }),
    chest: part(s => {
      // Hangs from the neck joint down the spine.
      s.box(0, -0.2, 0, run ? 0.24 : 0.3, 0.42, run ? 0.17 : 0.21, W, { topW: run ? 1.35 : 1.4, topD: 1.12 });
      for (let i = 0; i < 4; i++) s.box(0, -0.12 - i * 0.075, -0.115 + i * 0.006, (run ? 0.27 : 0.31) - i * 0.03, 0.028, 0.05, BONE);
      s.box(0.015, -0.2, -0.118, 0.045, 0.2, 0.05, EYE, { glow: 0.55, topW: 0.4 });
      if (run) for (let i = 0; i < 4; i++) s.box(0, -0.03 - i * 0.1, 0.13, 0.03, 0.05, 0.13, BONE, { topW: 0.4, topD: 0.3, rx: -0.6 });
      else { s.box(-0.17, -0.02, 0, 0.17, 0.09, 0.25, RAG, { rz: 0.2 }); s.box(-0.08, -0.24, -0.13, 0.2, 0.4, 0.025, RAG, { rz: 0.16, topW: 0.7 }); s.box(0.05, -0.25, 0.12, 0.3, 0.44, 0.025, RAG, { topW: 0.9 }); }
    }),
    head: part(s => {
      s.box(0, 0.045, 0.015, 0.19, 0.17, 0.23, W, { topW: 0.76, topD: 0.74 });
      s.box(0, -0.045, -0.02, 0.155, 0.06, 0.17, W, { topW: 1.12 });
      s.box(0, -0.115, -0.03, 0.125, 0.06, 0.15, BONE, { topW: 1.1, rx: run ? 0.36 : 0.14 });
      s.box(0, -0.077, -0.085, 0.1, 0.022, 0.05, DARK);
      for (const q of [-1, 1]) { s.box(q * 0.048, 0.022, -0.096, 0.066, 0.056, 0.035, DARK); s.box(q * 0.048, 0.022, -0.11, 0.036, 0.028, 0.024, EYE, { glow: 1 }); }
      s.box(0, -0.018, -0.115, 0.026, 0.035, 0.02, DARK, { topW: 0.3 });
      if (run) for (let i = -1; i < 3; i++) s.box(i * 0.03 - 0.015, 0.15, 0.03 + Math.abs(i) * 0.02, 0.03, 0.12, 0.05, BONE, { topW: 0.15, topD: 0.3, rx: -0.5, rz: -i * 0.25 });
      else { s.box(0, 0.09, 0.075, 0.23, 0.18, 0.17, RAG, { topW: 0.72, topD: 0.7 }); s.box(0, 0.14, -0.03, 0.2, 0.03, 0.2, RAG, { rx: 0.2 }); }
    }),
    upperArm: part(s => { s.box(0, -D.upper / 2, 0, 0.075, D.upper + 0.03, 0.08, W, { topW: 1.35, topD: 1.3 }); s.box(0, -0.06, 0, 0.12, 0.14, 0.125, RAG, { topW: 0.85 }); }),
    foreArm: part(s => {
      s.box(0, -D.fore * 0.4, 0, 0.055, D.fore * 0.82, 0.06, W, { topW: 1.35, topD: 1.3 }); s.box(0, -D.fore * 0.92, 0, 0.075, 0.09, 0.045, W);
      for (let i = -1; i < 2; i++) s.box(i * 0.026, -D.fore - 0.07, -0.012, 0.018, 0.11, 0.022, run ? BONE : W, { topW: 1.4, rx: 0.3 });
    }),
    thigh: part(s => { s.box(0, -D.thigh / 2, 0, 0.1, D.thigh + 0.03, 0.11, W, { topW: 1.4, topD: 1.35 }); s.box(0, -0.1, 0, 0.155, 0.24, 0.165, RAG, { topW: 1.02 }); }),
    shin: part(s => { s.box(0, -D.shin / 2, 0, 0.07, D.shin, 0.075, W, { topW: 1.35, topD: 1.4 }); s.box(0, -0.02, -0.03, 0.085, 0.08, 0.05, BONE); }),
    foot: part(s => { s.box(0, -0.045, -0.05, 0.085, 0.08, 0.23, run ? W : LEATHER, { topW: 0.8, topD: 0.6, skewZ: 0.04 }); }),
  };
}

// --- the Delver -------------------------------------------------------------
const CLOAK = [0.075, 0.115, 0.135], CLOAK_L = [0.13, 0.19, 0.21], AMBER = [1.0, 0.48, 0.12];
export function playerParts() {
  const part = fn => { const s = new Sculpt(3); s.rough = 0.05; fn(s); return s.build(); }, D = DIM;
  return {
    pelvis: part(s => {
      s.box(0, -0.02, 0, 0.29, 0.19, 0.21, LEATHER, { topW: 0.9 }); s.box(0, 0.07, 0, 0.31, 0.055, 0.225, STEEL_D);
      for (const q of [-1, 1]) { s.box(q * 0.12, -0.24, 0.05, 0.16, 0.42, 0.06, CLOAK, { topW: 0.85, rx: 0.12 * 1, rz: q * 0.1 }); s.box(q * 0.17, -0.03, -0.06, 0.08, 0.12, 0.09, LEATHER); }
      // Lantern on the hip.
      s.box(-0.215, -0.1, 0.05, 0.085, 0.13, 0.085, AMBER, { glow: 1 }); s.box(-0.215, -0.025, 0.05, 0.105, 0.03, 0.105, STEEL_D); s.box(-0.215, -0.175, 0.05, 0.105, 0.03, 0.105, STEEL_D);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(-0.215 + a * 0.044, -0.1, 0.05 + b * 0.044, 0.013, 0.13, 0.013, STEEL_D);
    }),
    chest: part(s => {
      s.box(0, -0.2, 0, 0.3, 0.42, 0.23, CLOAK_L, { topW: 1.42, topD: 1.05 }); s.box(0, -0.16, -0.12, 0.29, 0.28, 0.06, STEEL, { topW: 1.15 });
      s.box(0, -0.02, 0.01, 0.42, 0.12, 0.3, CLOAK, { topW: 0.6, topD: 0.72 });                              // mantle
      s.box(0, -0.25, 0.13, 0.36, 0.4, 0.05, CLOAK, { topW: 1.05, rx: 0.08 });
      s.box(0.02, -0.17, 0.165, 0.07, 0.52, 0.045, LEATHER, { rz: 0.72 });                                    // strap
      for (const q of [-1, 1]) { s.box(q * 0.225, -0.035, 0, 0.16, 0.1, 0.22, STEEL, { topW: 0.66, topD: 0.7, rz: -q * 0.24 }); s.box(q * 0.235, -0.085, 0, 0.17, 0.03, 0.23, BRASS, { rz: -q * 0.24 }); }
    }),
    head: part(s => {
      s.box(0, 0.01, 0.01, 0.17, 0.22, 0.19, DARK);
      s.box(0, 0.03, 0.03, 0.25, 0.24, 0.26, CLOAK_L, { topW: 0.72, topD: 0.7 }); s.box(0, 0.165, 0.07, 0.15, 0.09, 0.17, CLOAK_L, { topW: 0.3, topD: 0.4, skewZ: 0.05 });
      s.box(0, 0.09, -0.1, 0.21, 0.07, 0.07, CLOAK, { topW: 0.8, rx: -0.2 }); s.box(0, -0.12, 0.03, 0.27, 0.09, 0.27, CLOAK, { topW: 0.85 });
      for (const q of [-1, 1]) s.box(q * 0.04, 0.01, -0.092, 0.036, 0.016, 0.02, AMBER, { glow: 1 });
    }),
    upperArm: part(s => { s.box(0, -D.upper / 2, 0, 0.095, D.upper + 0.03, 0.1, CLOAK_L, { topW: 1.25, topD: 1.2 }); }),
    foreArm: part(s => { s.box(0, -D.fore * 0.42, 0, 0.075, D.fore * 0.85, 0.08, LEATHER, { topW: 1.3, topD: 1.25 }); s.box(0, -D.fore * 0.45, 0, 0.1, 0.16, 0.105, STEEL, { topW: 1.12 }); s.box(0, -D.fore * 0.97, 0, 0.075, 0.1, 0.07, STEEL_D); }),
    thigh: part(s => { s.box(0, -D.thigh / 2, 0, 0.125, D.thigh + 0.03, 0.135, CLOAK, { topW: 1.32, topD: 1.3 }); s.box(0, -0.2, -0.05, 0.12, 0.2, 0.07, STEEL_D, { topW: 1.1 }); }),
    shin: part(s => { s.box(0, -D.shin / 2, 0, 0.1, D.shin, 0.105, LEATHER, { topW: 1.15, topD: 1.15 }); s.box(0, -0.03, -0.05, 0.11, 0.11, 0.06, STEEL, { topW: 0.8 }); s.box(0, -0.25, -0.045, 0.095, 0.26, 0.05, STEEL_D, { topW: 1.1 }); }),
    foot: part(s => { s.box(0, -0.04, -0.05, 0.105, 0.1, 0.27, LEATHER, { topW: 0.9, topD: 0.62, skewZ: 0.05 }); s.box(0, -0.08, -0.05, 0.115, 0.025, 0.28, DARK); }),
  };
}

// --- weapons ----------------------------------------------------------------
const GUNS = {
  pistol(s, m) {
    s.box(0, 0.075, -0.09, 0.05, 0.062, 0.29, STEEL_D); s.box(0, 0.108, -0.09, 0.034, 0.016, 0.27, STEEL); s.tube(0, 0.078, -0.23, -0.285, 0.021, 8, BRASS, { r1: 0.027 });
    s.box(0, 0.03, -0.05, 0.036, 0.04, 0.17, BRASS); s.box(0, -0.035, 0.018, 0.044, 0.14, 0.066, WOOD, { rx: 0.2 }); s.box(0, -0.005, -0.055, 0.012, 0.045, 0.055, BRASS);
    s.box(0, 0.122, 0.04, 0.026, 0.04, 0.03, BRASS, { topW: 0.6 }); s.box(0, 0.148, 0.04, 0.014, 0.026, 0.014, [1, 1, 1], { glow: 1, topW: 0.3, topD: 0.3 }); s.box(0, 0.118, -0.21, 0.01, 0.018, 0.02, STEEL);
    for (const q of [-1, 1]) s.box(q * 0.0265, 0.078, -0.07, 0.004, 0.012, 0.16, [1, 1, 1], { glow: 0.5 });
    m.box(0, -0.05, 0.02, 0.03, 0.13, 0.05, STEEL, { rx: 0.2 });
    return { muzzle: [0, 0.078, -0.3], fore: [-0.025, -0.03, 0.0], mag: [0, -0.1, 0.03], eject: [0.03, 0.1, -0.04], slide: [0, 0.11, 0.05], hold: 0.42, stock: 0 };
  },
  shotgun(s, m) {
    for (const q of [-1, 1]) s.tube(q * 0.024, 0.085, -0.1, -0.68, 0.023, 8, STEEL_D); s.tube(0, 0.085, -0.655, -0.71, 0.052, 10, BRASS, { r1: 0.064 });
    s.box(0, 0.075, -0.03, 0.074, 0.1, 0.22, BRASS); s.box(0, 0.13, -0.05, 0.034, 0.02, 0.17, STEEL_D); s.box(0, -0.02, 0.045, 0.046, 0.13, 0.066, WOOD, { rx: 0.5 });
    s.box(0, 0.035, 0.22, 0.056, 0.11, 0.32, WOOD, { topD: 0.95, rx: -0.12 }); s.box(0, 0.017, 0.385, 0.06, 0.15, 0.03, STEEL_D, { rx: -0.12 }); s.box(0, 0.0, -0.03, 0.012, 0.045, 0.06, STEEL);
    for (const q of [-1, 1]) s.box(q * 0.0385, 0.08, -0.03, 0.004, 0.05, 0.13, [1, 1, 1], { glow: 0.5 });
    m.box(0, 0.042, -0.36, 0.074, 0.06, 0.2, WOOD); for (let i = 0; i < 4; i++) m.box(0, 0.042, -0.29 - i * 0.045, 0.08, 0.064, 0.012, LEATHER);
    return { muzzle: [0, 0.085, -0.73], fore: [0, 0.015, -0.36], mag: [0, 0.02, -0.08], eject: [0.045, 0.1, -0.04], slide: [0, 0.03, -0.3], hold: 0.3, stock: 0.36 };
  },
  smg(s, m) {
    s.box(0, 0.07, -0.08, 0.062, 0.085, 0.36, BONE); for (let i = 0; i < 6; i++) s.box(0, 0.074, 0.05 - i * 0.052, 0.076, 0.094, 0.018, [0.44, 0.4, 0.3]);
    s.tube(0, 0.082, -0.25, -0.42, 0.021, 8, STEEL_D); s.tube(0, 0.082, -0.4, -0.45, 0.034, 8, STEEL, { r1: 0.03 }); s.box(0, 0.12, -0.08, 0.026, 0.02, 0.32, STEEL_D);
    s.box(0, -0.035, 0.035, 0.044, 0.13, 0.062, LEATHER, { rx: 0.25 }); s.box(0, -0.01, -0.24, 0.036, 0.11, 0.042, LEATHER, { rx: -0.1 });
    s.box(0, 0.07, 0.2, 0.024, 0.03, 0.22, STEEL_D); s.box(0, 0.04, 0.305, 0.044, 0.12, 0.024, STEEL_D);
    for (const q of [-1, 1]) for (let i = 0; i < 3; i++) s.box(q * 0.0325, 0.074, -0.0 - i * 0.052, 0.004, 0.05, 0.016, [1, 1, 1], { glow: 0.8 });
    m.lathe(0, -0.11, [[-0.105, 0.075], [-0.09, 0.088], [0.0, 0.088], [0.012, 0.07]], 10, STEEL_D); m.box(0, 0.02, -0.11, 0.042, 0.06, 0.07, STEEL);
    return { muzzle: [0, 0.082, -0.47], fore: [0, -0.02, -0.24], mag: [0, -0.06, -0.11], eject: [0.04, 0.1, -0.05], slide: [0.03, 0.1, 0.0], hold: 0.34, stock: 0.3 };
  },
};

export function buildGun(id, rarity) {
  const s = new Sculpt(11), m = new Sculpt(12), a = GUNS[id](s, m), g = new THREE.Group();
  const mat = characterMaterial({ rim: 1.2 });
  const c = new THREE.Color(rarity && rarity.glow ? rarity.color : '#ff9a3c'); c.convertSRGBToLinear?.();
  mat.uniforms.uGlowColor.value.copy(c).multiplyScalar(rarity && rarity.glow ? 0.8 + rarity.glow : 0.6);
  if (rarity && rarity.glow) mat.uniforms.uTint.value.set(1, 1, 1).lerp(c, 0.28).multiplyScalar(1.25);
  const body = new THREE.Mesh(s.build(), mat), mag = new THREE.Mesh(m.build(), mat);
  g.add(body, mag); g.scale.setScalar(1.3);
  for (const k of ['muzzle', 'fore', 'mag', 'eject', 'slide']) a[k] = new THREE.Vector3(...a[k]);
  return { group: g, body, mag, mat, anchors: a, id };
}

export function buildSword() {
  const s = new Sculpt(5), B = [0.5, 0.55, 0.62];
  s.box(0, 0.5, 0, 0.062, 0.78, 0.016, B, { topW: 0.72 }); s.box(0, 0.95, 0, 0.045, 0.12, 0.016, B, { topW: 0.05 }); s.box(0, 0.46, 0, 0.014, 0.62, 0.021, AMBER, { glow: 0.8 });
  s.box(0, 0.1, 0, 0.23, 0.036, 0.04, BRASS); s.box(0.12, 0.115, 0, 0.03, 0.06, 0.036, BRASS); s.box(-0.12, 0.115, 0, 0.03, 0.06, 0.036, BRASS);
  s.box(0, 0.0, 0, 0.034, 0.18, 0.034, LEATHER); s.box(0, -0.105, 0, 0.05, 0.045, 0.05, BRASS);
  const m = new THREE.Mesh(s.build(), characterMaterial({ rim: 1.4 })); m.matrixAutoUpdate = false; return m;
}
export function buildScabbard() {
  const s = new Sculpt(6); s.box(0, 0.45, 0, 0.085, 0.86, 0.045, LEATHER, { topW: 1.1 }); s.box(0, 0.86, 0, 0.105, 0.06, 0.06, BRASS); s.box(0, 0.05, 0, 0.08, 0.08, 0.055, BRASS, { topW: 1.15 });
  const m = new THREE.Mesh(s.build(), characterMaterial()); m.matrixAutoUpdate = false; return m;
}

// --- props --------------------------------------------------------------------
const VIOLET = [0.72, 0.4, 1.0], W2 = [0.42, 0.42, 0.44];
export function buildUrn(relic) {
  const s = new Sculpt(9), C = relic ? [0.24, 0.2, 0.32] : [0.3, 0.17, 0.11];
  s.lathe(0, 0, [[0, 0.11], [0.06, 0.16], [0.28, 0.235], [0.46, 0.2], [0.56, 0.105], [0.62, 0.105], [0.66, 0.15]], 9, C);
  s.lathe(0, 0, [[0.29, 0.242], [0.33, 0.24]], 9, relic ? [0.3, 0.26, 0.4] : [0.44, 0.27, 0.16]); s.lathe(0, 0, [[0.655, 0.12], [0.663, 0.12]], 9, DARK);
  if (relic) for (const [a, y, h, r] of [[0.4, 0.2, 0.2, 0.3], [1.9, 0.33, 0.16, -0.5], [3.3, 0.24, 0.24, 0.2], [4.6, 0.36, 0.14, 0.6], [5.6, 0.2, 0.12, -0.3]]) s.box(Math.sin(a) * 0.215, y, Math.cos(a) * 0.215, 0.018, h, 0.05, VIOLET, { glow: 0.7, ry: a, rz: r });
  return s.build();
}
export function buildGate(w, h) {
  const s = new Sculpt(4), IRON = [0.17, 0.18, 0.2], n = Math.round(w / 0.34);
  for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.05 + (w - 0.1) * i / n; s.box(x, h / 2, 0, 0.07, h, 0.07, IRON); s.box(x, 0.06, 0, 0.07, 0.14, 0.07, IRON, { topW: 1.2, rx: Math.PI }); }
  for (let y = 0.45; y < h; y += 0.62) s.box(0, y, 0, w, 0.08, 0.1, IRON);
  return new THREE.Mesh(s.build(), characterMaterial());
}
export function buildChest() {
  const g = new THREE.Group(), s = new Sculpt(8), l = new Sculpt(8), O = [0.13, 0.07, 0.045], TEAL = [0.3, 1.0, 0.8];
  s.box(0, 0.3, 0, 1.5, 0.6, 0.78, O, { topW: 1.04, topD: 1.04 }); s.box(0, 0.03, 0, 1.6, 0.09, 0.88, STEEL_D); s.box(0, 0.585, 0, 1.6, 0.06, 0.86, BRASS);
  for (const x of [-0.55, 0, 0.55]) s.box(x, 0.3, 0, 0.12, 0.6, 0.83, STEEL_D, { topW: 1.04, topD: 1.04 });
  s.box(0, 0.605, 0, 1.36, 0.02, 0.68, TEAL, { glow: 0.9 }); s.box(0, 0.4, -0.43, 0.2, 0.24, 0.05, BRASS); s.box(0, 0.4, -0.46, 0.05, 0.1, 0.02, TEAL, { glow: 1 });
  l.box(0, 0.12, 0.41, 1.54, 0.24, 0.8, O, { topW: 0.96, topD: 0.62 }); for (const x of [-0.55, 0, 0.55]) l.box(x, 0.125, 0.41, 0.12, 0.26, 0.84, STEEL_D, { topW: 0.96, topD: 0.64 });
  for (const x of [-0.27, 0.27]) l.box(x, 0.1, -0.015, 0.09, 0.12, 0.03, TEAL, { glow: 0.8, rz: x > 0 ? 0.5 : -0.5 });
  const mat = characterMaterial(), body = new THREE.Mesh(s.build(), mat), lid = new THREE.Mesh(l.build(), mat);
  lid.position.set(0, 0.62, 0.41); lid.geometry.translate(0, 0, -0.82); g.add(body, lid);
  return { group: g, lid, mat };
}
export function buildRack() {
  const s = new Sculpt(2); s.box(0, 0, 0, 1.5, 0.8, 0.07, [0.15, 0.085, 0.05]); for (const y of [-0.42, 0.42]) s.box(0, y, 0.0, 1.62, 0.08, 0.12, STEEL_D); for (const x of [-0.74, 0.74]) s.box(x, 0, 0, 0.08, 0.86, 0.11, STEEL_D);
  for (const y of [-0.355, 0.355]) s.box(0, y, -0.045, 1.4, 0.022, 0.012, [0.45, 0.85, 1.0], { glow: 0.9 }); for (const x of [-0.69, 0.69]) s.box(x, 0, -0.045, 0.022, 0.72, 0.012, [0.45, 0.85, 1.0], { glow: 0.9 });
  return new THREE.Mesh(s.build(), characterMaterial());
}
export function buildCrate() {
  const s = new Sculpt(2); s.box(0, 0.42, 0, 1.0, 0.84, 0.6, [0.16, 0.1, 0.06]); for (const y of [0.06, 0.8]) s.box(0, y, 0, 1.08, 0.1, 0.68, STEEL_D); for (const x of [-0.48, 0.48]) s.box(x, 0.42, 0, 0.09, 0.8, 0.67, STEEL_D);
  for (let i = 0; i < 7; i++) s.box(-0.33 + i * 0.11, 0.92, -0.05 + (i % 2) * 0.09, 0.055, 0.2, 0.055, BRASS, { topW: 0.6, topD: 0.6 });
  s.box(0, 0.42, -0.31, 0.34, 0.05, 0.02, AMBER, { glow: 1 }); s.box(0, 0.42, -0.31, 0.05, 0.34, 0.02, AMBER, { glow: 1 });
  return new THREE.Mesh(s.build(), characterMaterial());
}
export { VIOLET, W2 };
