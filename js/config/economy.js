// Points and prices for Horde mode.

export const POINTS = {
  start: 500,
  hit: 10,
  headshotBonus: 50,
  meleeBonus: 70,
  urn: 10,
  relic: 250,
  roundClear: r => 50 + 25 * r,
};

export const PRICES = {
  door: 750,
  rack: { shotgun: 800, smg: 1200 },
  rackAmmo: { shotgun: 400, smg: 600 },
  // The ammo crate refills whatever you are holding.
  crate: { pistol: 150, shotgun: 450, smg: 650 },
  crateRarity: { common: 1, rare: 1.5, epic: 2, legendary: 3 },
  chest: 950,
};

// What the Mystery Chest can hold. `w` is the relative weight.
export const CHEST = {
  spinTime: 2.7,
  holdTime: 9,
  table: [
    { w: 22, type: 'gun', weapon: 'shotgun', rarity: 'common' },
    { w: 22, type: 'gun', weapon: 'smg', rarity: 'common' },
    { w: 14, type: 'gun', weapon: 'shotgun', rarity: 'rare' },
    { w: 14, type: 'gun', weapon: 'smg', rarity: 'rare' },
    { w: 8, type: 'gun', weapon: 'pistol', rarity: 'epic' },
    { w: 6, type: 'gun', weapon: 'shotgun', rarity: 'epic' },
    { w: 6, type: 'gun', weapon: 'smg', rarity: 'epic' },
    { w: 2, type: 'gun', weapon: 'shotgun', rarity: 'legendary' },
    { w: 2, type: 'gun', weapon: 'smg', rarity: 'legendary' },
    { w: 2, type: 'gun', weapon: 'pistol', rarity: 'legendary' },
    { w: 5, type: 'perk' },
  ],
};

// Final score = points earned (never reduced by spending) plus these.
export const SCORE = {
  perRound: 500,
  perHeadshotKill: 25,
  perComboStep: 15,        // added for each kill beyond the first in a streak
  untouchedRound: 400,     // clearing a round without being hit
};

export const COMBO = { window: 3.2 };
