// All sounds are generated here at start-up as raw samples: nothing to download
// and nothing borrowed. Each recipe returns a Float32Array at rate SR.

export const SR = 32000;
const PI2 = Math.PI * 2;
const buf = sec => new Float32Array(Math.ceil(sec * SR));
const nz = () => Math.random() * 2 - 1;

function each(sec, fn) { const b = buf(sec); for (let i = 0; i < b.length; i++) b[i] = fn(i / SR, i); return b; }
function norm(b, peak = 0.95) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  const k = peak / m, fade = Math.min(b.length, 200);
  for (let i = 0; i < b.length; i++) b[i] *= k * (i > b.length - fade ? (b.length - i) / fade : 1);
  return b;
}
function mix(...parts) {   // [samples, gain, delaySeconds]
  let len = 0; for (const [b, , d = 0] of parts) len = Math.max(len, b.length + Math.floor(d * SR));
  const o = new Float32Array(len);
  for (const [b, g, d = 0] of parts) { const s = Math.floor(d * SR); for (let i = 0; i < b.length; i++) o[i + s] += b[i] * g; }
  return o;
}
function lowpass(b, f) {   // f: number or function of time
  let y = 0, y2 = 0; const fn = typeof f === 'function';
  let a = fn ? 0 : 1 - Math.exp(-PI2 * f / SR);
  for (let i = 0; i < b.length; i++) { if (fn && (i & 15) === 0) a = 1 - Math.exp(-PI2 * f(i / SR) / SR); y += (b[i] - y) * a; y2 += (y - y2) * a; b[i] = y2; }
  return b;
}
function highpass(b, f) {
  const a = 1 - Math.exp(-PI2 * f / SR); let y = 0;
  for (let i = 0; i < b.length; i++) { y += (b[i] - y) * a; b[i] -= y; }
  return b;
}
function bandpass(src, f, q) {
  const o = new Float32Array(src.length); const fn = typeof f === 'function';
  let b0, a1, a2; const set = fr => { const w = PI2 * fr / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al; b0 = al / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - al) / a0; };
  if (!fn) set(f);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < src.length; i++) {
    if (fn && (i & 31) === 0) set(f(i / SR));
    const x = src[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y;
  }
  return o;
}
function drive(b, k) { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; }
const burst = (sec, dec) => each(sec, t => nz() * Math.exp(-t * dec));
const drop = (sec, f0, f1, k, dec) => { let ph = 0; return each(sec, t => { ph += PI2 * (f1 + (f0 - f1) * Math.exp(-t * k)) / SR; return Math.sin(ph) * Math.exp(-t * dec); }); };
const ping = (sec, f, dec) => each(sec, t => Math.sin(PI2 * f * t) * Math.exp(-t * dec));
const click = (f, q = 6, dec = 220) => bandpass(burst(0.05, dec), f, q);

function gun({ body, crack, tail, len, low, hard, slap }) {
  const thump = drop(len, body, low, 38, 14);
  const cr = highpass(lowpass(burst(0.09, crack), 9000), 900);
  const boom = lowpass(burst(len, tail), t => 5200 * Math.exp(-t * 16) + 260);
  const s = drive(mix([thump, 1.25], [cr, 1.5], [boom, 2.4]), hard);
  // Slap-back echoes off the stone.
  const echo = lowpass(Float32Array.from(boom), 1500);
  return norm(mix([s, 1], [echo, 0.5 * slap, 0.075], [echo, 0.32 * slap, 0.148], [echo, 0.18 * slap, 0.242]));
}

function voice(sec, pitch, formants, breath, shape) {
  let ph = 0, jit = 0;
  const src = each(sec, t => {
    jit += (nz() - jit) * 0.01;
    ph += pitch(t) * (1 + jit * 1.6) / SR; ph -= Math.floor(ph);
    const saw = ph * 2 - 1, pulse = ph < 0.3 ? 1 : -0.4;
    return (saw * 0.6 + pulse * 0.5 + nz() * breath) * shape(t / sec);
  });
  const parts = formants.map(([f, q, g]) => [bandpass(src, typeof f === 'function' ? f : f, q), g]);
  return norm(drive(mix(...parts), 2.4), 0.9);
}
const hump = u => Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.7);

export const RECIPES = {
  pistol: () => gun({ body: 230, low: 62, crack: 95, tail: 26, len: 0.32, hard: 2.6, slap: 0.8 }),
  shotgun: () => gun({ body: 175, low: 38, crack: 52, tail: 11.5, len: 0.62, hard: 3.6, slap: 1.1 }),
  smg: () => gun({ body: 260, low: 78, crack: 130, tail: 36, len: 0.2, hard: 2.3, slap: 0.5 }),

  hit: () => norm(mix([drop(0.07, 420, 130, 60, 55), 1], [lowpass(burst(0.05, 90), 2600), 1.2])),
  // Headshots must be unmistakable: a hard crack, then a bright two-note ring.
  headshot: () => norm(mix(
    [highpass(burst(0.03, 210), 2400), 1.5], [drop(0.12, 900, 90, 55, 32), 1],
    [ping(0.42, 1975, 13), 0.62, 0.004], [ping(0.36, 2960, 17), 0.42, 0.004], [ping(0.2, 5230, 30), 0.18, 0.004],
    [lowpass(burst(0.12, 34), 1500), 1.1, 0.012])),
  kill: () => norm(mix([drop(0.24, 190, 46, 26, 15), 1.3], [lowpass(burst(0.2, 22), 900), 1.6], [click(1700, 3, 120), 0.8, 0.02])),
  gore: () => norm(lowpass(each(0.3, t => nz() * Math.exp(-t * 13) * (0.5 + 0.5 * Math.sin(PI2 * (23 + 40 * t) * t))), t => 2600 * Math.exp(-t * 9) + 300)),
  stone: () => norm(mix([highpass(burst(0.09, 70), 1800), 1], [click(3400, 5, 90), 1.4], [lowpass(burst(0.12, 40), 700), 0.9])),
  ricochet: () => { let ph = 0; return norm(each(0.34, t => { ph += PI2 * (3900 - 6200 * t + 260 * Math.sin(t * 95)) / SR; return Math.sin(ph) * Math.exp(-t * 11) * 0.7 + nz() * Math.exp(-t * 120); })); },

  magOut: () => norm(mix([click(1500, 4, 140), 1], [click(2600, 6, 200), 0.7, 0.03], [lowpass(burst(0.07, 60), 1200), 0.5, 0.03])),
  magIn: () => norm(mix([click(900, 3, 110), 1.3], [drop(0.07, 260, 110, 60, 55), 0.8], [click(2900, 7, 190), 0.9, 0.028])),
  rack: () => norm(mix([click(2100, 4, 90), 1], [highpass(lowpass(burst(0.09, 30), 5200), 1400), 0.5, 0.01], [click(1300, 4, 110), 1.4, 0.09], [click(3100, 7, 170), 0.8, 0.095])),
  shellIn: () => norm(mix([click(1150, 4, 130), 1.2], [click(2500, 7, 180), 0.6, 0.022], [drop(0.05, 300, 150, 60, 70), 0.6])),
  pump: () => norm(mix([highpass(lowpass(burst(0.1, 26), 4200), 700), 0.7], [click(780, 3, 80), 1.5, 0.05], [highpass(lowpass(burst(0.1, 30), 4600), 800), 0.7, 0.14], [click(1050, 3, 90), 1.7, 0.2])),
  dry: () => norm(mix([click(2400, 8, 170), 1], [click(1200, 5, 150), 0.6, 0.012]), 0.6),
  casing: () => norm(mix([ping(0.12, 4100, 38), 1], [ping(0.1, 5900, 46), 0.6], [ping(0.09, 4300, 50), 0.5, 0.07]), 0.5),
  swap: () => norm(mix([highpass(lowpass(burst(0.12, 24), 3200), 500), 0.8], [click(1700, 5, 130), 1, 0.07]), 0.7),

  swing: () => norm(bandpass(each(0.26, t => nz() * Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.24)), 2)), t => 520 + 2300 * Math.sin(Math.PI * Math.min(1, t / 0.24)), 1.6), 0.8),
  slice: () => norm(mix([highpass(burst(0.07, 60), 2600), 1], [ping(0.3, 2350, 18), 0.24], [ping(0.26, 3710, 22), 0.16], [lowpass(burst(0.2, 20), 1100), 1.6, 0.01], [drop(0.14, 260, 60, 30, 22), 1])),

  step1: () => norm(mix([lowpass(burst(0.09, 48), 620), 1.6], [highpass(burst(0.04, 110), 2200), 0.12]), 0.7),
  step2: () => norm(mix([lowpass(burst(0.1, 42), 480), 1.6], [highpass(burst(0.05, 90), 1800), 0.12]), 0.7),
  drag: () => norm(lowpass(highpass(each(0.3, t => nz() * Math.sin(Math.PI * Math.min(1, t / 0.29)) * (0.6 + 0.4 * Math.random())), 300), 1100), 0.6),
  land: () => norm(mix([drop(0.16, 130, 48, 30, 24), 1.2], [lowpass(burst(0.13, 32), 800), 1.3])),
  jump: () => norm(lowpass(burst(0.12, 26), 900), 0.6),

  groan1: () => voice(1.5, t => 74 + 13 * Math.sin(t * 3.1) - 9 * t, [[430, 5, 1], [820, 7, 0.7], [2300, 8, 0.18]], 0.5, hump),
  groan2: () => voice(1.2, t => 96 - 26 * t + 7 * Math.sin(t * 7), [[t => 620 - 210 * t, 5, 1], [1080, 7, 0.6], [2500, 8, 0.2]], 0.65, hump),
  groan3: () => voice(1.8, t => 62 + 9 * Math.sin(t * 2.2 + 1), [[330, 5, 1], [t => 700 + 130 * Math.sin(t * 3), 7, 0.8], [2100, 9, 0.14]], 0.4, hump),
  growl: () => voice(0.55, t => 108 + 60 * t, [[560, 4, 1], [1250, 5, 0.9], [2700, 7, 0.4]], 1.0, u => Math.min(1, u * 6) * (1 - u * 0.6)),
  screech1: () => voice(0.95, t => 330 + 210 * Math.sin(Math.min(1, t * 2.4) * 2.6) - 120 * t, [[1050, 4, 1], [1850, 5, 1], [3200, 6, 0.7]], 1.5, hump),
  screech2: () => voice(0.75, t => 420 - 190 * t + 26 * Math.sin(t * 60), [[900, 4, 1], [2150, 5, 1], [3500, 6, 0.6]], 1.7, hump),
  die1: () => voice(0.8, t => 130 - 85 * t, [[520, 4, 1], [950, 6, 0.7], [2300, 7, 0.3]], 1.0, u => Math.min(1, u * 9) * (1 - u)),
  die2: () => voice(0.6, t => 210 - 190 * t, [[700, 4, 1], [1400, 6, 0.7], [2600, 7, 0.3]], 1.3, u => Math.min(1, u * 9) * (1 - u)),
  claw: () => norm(mix([highpass(burst(0.08, 50), 1500), 0.8], [lowpass(burst(0.2, 22), 700), 1.6], [drop(0.2, 150, 50, 28, 18), 1.4])),
  hurt: () => voice(0.36, t => 175 - 130 * t, [[640, 4, 1], [1150, 6, 0.8], [2500, 7, 0.25]], 0.5, u => Math.min(1, u * 12) * (1 - u)),
  death: () => norm(mix([voice(1.1, t => 160 - 95 * t, [[560, 4, 1], [1000, 6, 0.7]], 0.6, u => Math.min(1, u * 9) * (1 - u)), 0.7], [drop(2.6, 92, 30, 3, 1.5), 1.2, 0.1], [lowpass(burst(2.2, 2.2), 380), 1.2, 0.1])),
  heart: () => norm(mix([drop(0.16, 78, 42, 22, 22), 1], [drop(0.18, 68, 38, 22, 20), 0.75, 0.19])),
  dirt: () => norm(lowpass(each(0.9, t => (Math.random() < 0.16 ? nz() * 2.2 : nz() * 0.35) * Math.sin(Math.PI * Math.min(1, t / 0.88))), 1300)),
  wood: () => norm(mix([click(620, 3, 60), 1.6], [lowpass(burst(0.2, 26), 1500), 1], [click(950, 4, 80), 1, 0.05], [click(480, 3, 60), 1, 0.11])),
  smash: () => norm(mix([highpass(burst(0.12, 40), 1700), 1], [ping(0.18, 2270, 28), 0.3], [ping(0.2, 3190, 30), 0.25, 0.02], [ping(0.16, 2790, 32), 0.2, 0.07], [lowpass(burst(0.18, 26), 900), 1.3], [highpass(burst(0.1, 40), 2200), 0.5, 0.09])),

  explosion: () => norm(drive(mix([drop(1.2, 120, 28, 9, 4), 1.4], [lowpass(burst(1.3, 4.2), t => 3600 * Math.exp(-t * 7) + 160), 3.2], [highpass(burst(0.06, 70), 1200), 1]), 2.4)),
  shock: () => norm(mix([drop(0.7, 260, 34, 11, 6), 1.4], [bandpass(burst(0.6, 7), t => 2600 * Math.exp(-t * 6) + 180, 1.2), 2.4])),
  zap: () => norm(highpass(each(0.34, t => { const g = Math.random() < 0.5 * Math.exp(-t * 6) + 0.06 ? 1 : 0.12; return (Math.sign(Math.sin(PI2 * (120 + 900 * Math.random()) * t)) * 0.6 + nz()) * g * Math.exp(-t * 9); }), 700)),

  coin: () => norm(mix([ping(0.3, 1318, 14), 0.8], [ping(0.42, 1976, 11), 0.8, 0.07], [ping(0.2, 3951, 24), 0.24, 0.07], [click(2600, 5, 150), 0.6]), 0.7),
  anvil: () => norm(mix([ping(1.1, 1870, 5.5), 0.7], [ping(0.8, 2790, 8), 0.45], [ping(0.5, 4410, 12), 0.25], [click(900, 3, 60), 1.4], [drop(0.12, 240, 80, 40, 30), 0.9])),
  deny: () => norm(lowpass(each(0.26, t => (Math.sign(Math.sin(PI2 * (t < 0.12 ? 150 : 112) * t)) * 0.7) * Math.exp(-((t % 0.12) * 14))), 1100), 0.6),
  tap: () => norm(mix([click(1500, 5, 170), 1], [ping(0.06, 760, 60), 0.6]), 0.5),
  gate: () => { let g = 0; return norm(mix([lowpass(each(2.4, t => { if (Math.random() < 0.004) g = 1; g *= 0.996; return nz() * (0.35 + g) * Math.min(1, t * 8) * Math.min(1, (2.4 - t) * 5); }), 520), 2.2],
    ...[0.05, 0.42, 0.8, 1.17, 1.55, 1.93].map(d => [mix([click(1250, 5, 60), 1], [ping(0.25, 610, 16), 0.35], [ping(0.2, 987, 20), 0.2]), 0.55, d]), [drop(0.5, 95, 34, 14, 8), 2, 2.2])); },
  chestOpen: () => norm(mix([voice(0.55, t => 190 + 240 * t, [[900, 9, 1], [1700, 10, 0.6]], 0.2, hump), 0.4], [click(700, 3, 60), 1.2, 0.02], [lowpass(burst(0.3, 14), 600), 1.2])),
  chime: () => norm(mix([ping(0.5, 880, 8), 0.8], [ping(0.4, 1760, 11), 0.3], [ping(0.3, 2637, 16), 0.16]), 0.6),
  chestWin: () => norm(mix(...[0, 3, 7, 10, 15].map((n, i) => [mix([ping(1.3, 523 * 2 ** (n / 12), 3.6), 0.6], [ping(1, 1046 * 2 ** (n / 12), 5), 0.25]), 0.6, i * 0.055]))),
  relic: () => norm(mix(...[0, 7, 12, 14, 19, 26].map((n, i) => [each(2.2, t => Math.sin(PI2 * 293.7 * 2 ** (n / 12) * t + 1.5 * Math.sin(PI2 * 5 * t)) * Math.min(1, t * 9) * Math.exp(-t * 1.7)), 0.4, i * 0.075]), [drop(1.2, 90, 40, 6, 3), 1])),
  relicHum: () => { const L = 2.4; return norm(each(L, t => { const e = 0.5 - 0.5 * Math.cos(PI2 * t / L); return (Math.sin(PI2 * 587.5 * t) * 0.5 + Math.sin(PI2 * 880 * t) * 0.32 + Math.sin(PI2 * 1175 * t) * 0.2) * e; }), 0.6); },

  bell: () => norm(mix(...[[0.5, 0.9, 0.55], [1, 1, 0.8], [1.19, 0.7, 1.1], [1.5, 0.42, 1.4], [2, 0.6, 1.5], [2.74, 0.3, 2.4], [3.76, 0.18, 3.6], [5.4, 0.1, 5]].map(([r, g, d]) => [ping(4.2, 138.6 * r, d), g]), [lowpass(burst(0.12, 40), 2200), 0.9])),
  roundEnd: () => norm(mix(...[0, 3, 7, 12, 15].map((n, i) => [each(3.2, t => { const f = 146.8 * 2 ** (n / 12); return (Math.sin(PI2 * f * t) + 0.5 * Math.sin(PI2 * f * 1.004 * t) + 0.25 * Math.sin(PI2 * f * 2 * t)) * Math.min(1, t * 1.6) * Math.exp(-t * 0.9); }), 0.3, i * 0.1]))),
  best: () => norm(mix(...[0, 4, 7, 12, 16, 19, 24].map((n, i) => [mix([ping(1.6, 392 * 2 ** (n / 12), 2.6), 0.6], [ping(1, 784 * 2 ** (n / 12), 5), 0.22]), 0.5, i * 0.085]))),

  // Seamless loops: the tail is cross-faded into the head.
  wind: () => {
    const L = 9, F = 2, b = buf(L + F); let br = 0;
    for (let i = 0; i < b.length; i++) { br += (nz() - br) * 0.03; const t = i / SR; b[i] = br * (0.62 + 0.38 * Math.sin(PI2 * t / 4.5 + 0.8 * Math.sin(PI2 * t / 9))) + 0.045 * Math.sin(PI2 * 55 * t) + 0.03 * Math.sin(PI2 * 82.6 * t); }
    lowpass(b, 620);
    const o = buf(L), n = F * SR; for (let i = 0; i < o.length; i++) { const k = i < n ? i / n : 1; o[i] = b[i] * Math.sqrt(k) + (i < n ? b[i + o.length] * Math.sqrt(1 - k) : 0); }
    let m = 1e-6; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= 0.9 / m;
    return o;
  },
};

// Impulse response for the shared dungeon echo.
export function impulse(sec = 1.5) {
  const l = buf(sec), r = buf(sec);
  for (const b of [l, r]) {
    for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = nz() * Math.exp(-t * 4.6) * (t < 0.012 ? 0 : 1); }
    for (const d of [0.021, 0.037, 0.058, 0.083]) b[Math.floor((d + Math.random() * 0.006) * SR)] += 2.4 * Math.exp(-d * 9);
    lowpass(b, 2600);
  }
  return [l, r];
}
