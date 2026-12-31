// Every weapon in the game, as data. Add a weapon by adding an entry here and a
// matching model builder in js/engine/models.js.
//
// Units: metres, seconds, degrees. `rpm` is shots per minute.

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Candlewick', kind: 'gun', className: 'Pistol',
    damage: 34, headMult: 2.5, pellets: 1, pierce: 0,
    rpm: 340, auto: true,
    mag: 12, spare: 108,
    range: 60, falloffStart: 18, falloffEnd: 45, falloffMin: 0.6,
    spread: 0.35, bloomPerShot: 0.55, bloomMax: 2.6, bloomRecover: 9,
    autoRange: 34,
    knock: 1.7, stagger: 26,
    reload: { type: 'mag', time: 1.1 },
    recoil: { pitch: 1.5, yaw: 0.5, back: 0.075, twist: 0.32, shake: 0.13, fov: 0.7 },
    flash: { size: 0.62, light: 5.5, color: [1.0, 0.72, 0.34] },
    tracer: { width: 0.028, color: [1.0, 0.8, 0.45] },
    sound: 'pistol', casing: 'brass',
  },
  shotgun: {
    id: 'shotgun', name: 'Tollkeeper', kind: 'gun', className: 'Shotgun',
    damage: 23, headMult: 1.8, pellets: 9, pierce: 1,
    rpm: 74, auto: true,
    mag: 6, spare: 42,
    range: 34, falloffStart: 7, falloffEnd: 20, falloffMin: 0.25,
    spread: 3.7, bloomPerShot: 0, bloomMax: 0, bloomRecover: 10,
    autoRange: 11,
    knock: 2.3, stagger: 20,
    reload: { type: 'shell', start: 0.24, per: 0.36, end: 0.3 },
    recoil: { pitch: 5.2, yaw: 1.3, back: 0.2, twist: 0.55, shake: 0.44, fov: 2.6 },
    flash: { size: 1.25, light: 10, color: [1.0, 0.6, 0.24] },
    tracer: { width: 0.02, color: [1.0, 0.68, 0.32] },
    sound: 'shotgun', casing: 'shell', pump: true,
  },
  smg: {
    id: 'smg', name: 'Rattlebone', kind: 'gun', className: 'SMG',
    damage: 23, headMult: 2.0, pellets: 1, pierce: 0,
    rpm: 800, auto: true,
    mag: 36, spare: 216,
    range: 50, falloffStart: 14, falloffEnd: 34, falloffMin: 0.5,
    spread: 0.6, bloomPerShot: 0.28, bloomMax: 2.4, bloomRecover: 8,
    autoRange: 26,
    knock: 0.9, stagger: 12,
    reload: { type: 'mag', time: 1.55 },
    recoil: { pitch: 0.72, yaw: 0.62, back: 0.05, twist: 0.12, shake: 0.1, fov: 0.45 },
    flash: { size: 0.55, light: 4.5, color: [1.0, 0.7, 0.36] },
    tracer: { width: 0.024, color: [1.0, 0.78, 0.42] },
    sound: 'smg', casing: 'brass',
  },
};

export const MELEE = {
  sword: {
    id: 'sword', name: "Warden's Edge", kind: 'melee', className: 'Sword',
    damage: 130, headMult: 1, range: 2.7, arc: 125, maxTargets: 5,
    swingTime: 0.4, hitAt: 0.09, cooldown: 0.46,
    knock: 5.2, stagger: 90, lunge: 6.5, lungeRange: 4.2,
    // Melee keeps pace with rising enemy health: this share of max health is
    // added on top of the flat damage.
    percentHealth: 0.22,
    shake: 0.26, hitstop: 0.055,
  },
};

// Rarity only comes from the Mystery Chest tonight. `color` is a CSS colour.
export const RARITY = {
  common:    { id: 'common',    name: '',          mult: 1.0,  color: '#d9d2bf', glow: 0 },
  rare:      { id: 'rare',      name: 'Hallowed',  mult: 1.35, color: '#6fb7ff', glow: 0.6 },
  epic:      { id: 'epic',      name: 'Forsaken',  mult: 1.8,  color: '#c58bff', glow: 0.9 },
  legendary: { id: 'legendary', name: 'Undying',   mult: 2.6,  color: '#ffb547', glow: 1.3 },
};

export const START_LOADOUT = { guns: ['pistol'], melee: 'sword', gunSlots: 2 };
