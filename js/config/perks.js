// Findable perks. Behaviour lives in js/game/perks.js under the same id; every
// number that affects balance lives here. `up` is what the shop can strengthen: each
// step is added to the ones before it.

export const PERKS = {
  thunderclap: {
    id: 'thunderclap', name: 'Thunderclap', color: '#8fd3ff',
    desc: 'Reloading unleashes a shockwave. The emptier the magazine, the bigger the blast.',
    radius: [2.6, 6.2], damage: [20, 90], percentHealth: [0.05, 0.5], knock: 9, minEmpty: 0.15, cooldown: 1.2,
    up: [{ says: 'A wider, harder shockwave', radius: [3.2, 7.6], damage: [35, 150], percentHealth: [0.1, 0.75] }, { says: 'Half the wait, and a blast that fills the room', radius: [4, 9], damage: [60, 240], percentHealth: [0.15, 1], cooldown: 0.6 }],
  },
  stormchain: {
    id: 'stormchain', name: 'Storm Chain', color: '#7ef0ff',
    desc: 'Every fifth hit calls lightning that leaps between nearby undead.',
    everyHits: 5, jumps: 4, range: 6.5, damageMult: 1.1, flat: 30, percentHealth: 0.12,
    up: [{ says: 'Every fourth hit, leaping to 6 undead', everyHits: 4, jumps: 6 }, { says: 'Every third hit, leaping to 9 undead', everyHits: 3, jumps: 9, range: 8 }],
  },
  restless: {
    id: 'restless', name: 'Restless Lead', color: '#ffd36b',
    desc: 'Shots that strike stone ricochet into the nearest undead.',
    bounces: 2, range: 13, damageMult: 0.85,
    up: [{ says: 'Bounces 3 times at full strength', bounces: 3, damageMult: 1 }, { says: 'Bounces 4 times and hits 40% harder', bounces: 4, damageMult: 1.4, range: 16 }],
  },
  lastrites: {
    id: 'lastrites', name: 'Last Rites', color: '#ff8a4c',
    desc: 'The last round in every magazine explodes.',
    radius: 4.2, damageMult: 3.2, flat: 90, percentHealth: 0.45, knock: 10,
    up: [{ says: 'A bigger explosion', radius: 5.2, flat: 140, percentHealth: 0.65 }, { says: 'An explosion half as wide again', radius: 6.3, flat: 220, percentHealth: 0.95 }],
  },
  deathwish: {
    id: 'deathwish', name: 'Deathwish', color: '#ff5a5a',
    desc: 'Below half health you deal far more damage and move faster.',
    below: 0.5, damageMult: 1.9, speedMult: 1.14,
    up: [{ says: 'Starts at 65% health', below: 0.65, damageMult: 2.1 }, { says: 'Starts at 80% health, for 2.5 times the damage', below: 0.8, damageMult: 2.5, speedMult: 1.18 }],
  },
};

// A new relic urn manifests, in a random hiding place, at the start of these rounds.
export const RELIC_ROUNDS = [1, 2, 4, 6, 8];
