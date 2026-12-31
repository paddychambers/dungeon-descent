// How rounds get harder. Everything is a function of the round number `r`.

export const WAVES = {
  breather: 10,            // seconds between rounds
  firstDelay: 1.6,         // seconds before the first grave bursts
  maxActive: 40,           // hard cap on living enemies; the rest queue

  total: r => Math.min(260, Math.floor(6 + 1.9 * r + 0.19 * r * r)),
  active: r => Math.min(40, 9 + Math.floor(r * 2.6)),
  interval: r => Math.max(0.22, 1.5 * Math.pow(0.9, r - 1)),
  health: r => (r <= 10 ? 80 + 22 * (r - 1) : 278 * Math.pow(1.085, r - 10)),
  damage: r => Math.min(1.7, 1 + 0.025 * (r - 1)),

  // Share of each round that are runners. Rounds pulse between tension and
  // relief: every fourth round leans hard on runners, the next one eases off.
  runners: r => {
    if (r < 3) return 0;
    const base = Math.min(0.72, 0.1 + 0.055 * (r - 3));
    if (r % 4 === 0) return Math.min(0.9, base + 0.22);
    if (r % 4 === 1) return base * 0.6;
    return base;
  },
};
