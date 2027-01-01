// Gold, and everything it buys between rounds. All of it lasts for one run.

export const GOLD = {
  coin: 2,                       // what one coin is worth
  swordBonus: 1.5,               // a sword kill drops this much more
  life: 20, blink: 4,            // seconds before a coin fades, and how long it warns
  round: r => 10 + 5 * r,        // for clearing a round
  max: 90,                       // most coins on the floor at once
  shopDelay: 2.4,                // seconds after a round before the shop opens
};

// The sword, level by level. Each entry is added to the ones before it, so a
// level only lists what changes. One swing cuts each undead once, by blade or by
// wave, so even the last level needs two swings or a fire's time to fell a healthy one. `color` is the light in the blade.
export const SWORD = [
  { name: "Warden's Edge", color: [0.5, 0.7, 1.0], glow: 0 },
  { price: 40, name: 'Honed Edge', gives: 'Hits 45% harder', damage: 190, percentHealth: 0.3, glow: 0.3 },
  { price: 90, name: 'Long Edge', gives: 'Reaches further and swings wider', range: 3.25, arc: 155, maxTargets: 8, blade: 1.25, glow: 0.45 },
  { price: 160, name: 'Ember Edge', gives: 'Sets the undead on fire', burn: { time: 3, damage: 24, percentHealth: 0.05 }, color: [1.0, 0.34, 0.06], glow: 1.0 },
  { price: 260, name: 'Quick Ember', gives: 'Swings 45% faster', swingTime: 0.28, hitAt: 0.065, cooldown: 0.31, glow: 1.3 },
  { price: 400, name: 'Witchfire', gives: 'Every swing throws a wave of fire', wave: { range: 10, speed: 17, width: 1.7, share: 0.6 }, color: [0.12, 1.0, 0.68], glow: 1.5 },
  { price: 550, name: 'Witchfire', gives: 'Hits 25% harder', damage: 240, percentHealth: 0.38, glow: 1.6 },
  { price: 720, name: 'Witchfire', gives: 'Fire burns twice as hot', burn: { time: 3, damage: 48, percentHealth: 0.1 }, glow: 1.7 },
  { price: 900, name: 'Witchfire', gives: 'Waves fly further and hit harder', wave: { range: 16, speed: 21, width: 2.1, share: 1 }, glow: 1.8 },
  { price: 1100, name: 'First Light', gives: 'Hits 50% harder, with a blade of gold light', damage: 360, percentHealth: 0.55, color: [1.0, 0.72, 0.28], glow: 2.4 },
];

// Powers. `now(n)` is what level n gives; `text` shows it, with the next level
// beside it. Every one is capped, so no run can break the game.
export const POWERS = {
  vitality: { name: 'Vitality', label: 'Health', prices: [45, 80, 140, 220], now: n => 100 + 25 * n, text: v => `${v}` },
  lead: { name: 'Heavy Lead', label: 'Gun damage', prices: [60, 110, 180, 280, 400], now: n => 1 + 0.15 * n, text: v => `${Math.round(v * 100)}%` },
  hands: { name: 'Quick Hands', label: 'Reload speed', prices: [50, 90, 150], now: n => 1 + 0.25 * n, text: v => `${Math.round(v * 100)}%` },
  boots: { name: 'Swift Boots', label: 'Move speed', prices: [50, 90, 150], now: n => 1 + 0.06 * n, text: v => `${Math.round(v * 100)}%` },
  magnet: { name: 'Coin Magnet', label: 'Gold reach', prices: [35, 70, 120], now: n => [2.2, 4, 6, 9][n], text: v => `${v} m` },
  // Held one at a time; each one bought in a run costs more.
  wind: { name: 'Second Wind', once: true, prices: [120, 200, 300, 420, 560, 720], now: n => n, says: 'Get back up after a killing blow', held: 'Ready. You will get back up once' },
};

// Strengthening a relic power you have found. What changes is in perks.js.
export const RELIC_PRICES = [90, 180];
