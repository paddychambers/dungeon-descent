// Enemy types as data. `body` drives the procedural animation rig, so a new
// humanoid needs no new animation code.

export const ENEMIES = {
  shambler: {
    id: 'shambler', name: 'Shambler',
    hpMult: 1.0, speed: [1.35, 2.3], speedPerRound: 0.055, speedMax: 3.1,
    radius: 0.34, height: 1.8, scale: 1.0,
    damage: 24, reach: 1.45, windup: 0.5, recover: 0.75, turn: 5,
    staggerAt: 48, staggerTime: 0.42, mass: 1.0,
    points: { kill: 60 }, gold: 4,
    color: [0.36, 0.39, 0.31], eye: [0.03, 0.82, 0.5],
    body: { lean: 0.22, armReach: 0.42, armDrop: 0.16, sway: 0.09, limp: 0.55, stance: 0.62, stride: 0.95, lift: 0.1, hipH: 0.88 },
    voice: 'groan', step: 'drag',
  },
  runner: {
    id: 'runner', name: 'Runner',
    hpMult: 0.68, speed: [4.3, 5.0], speedPerRound: 0.05, speedMax: 5.75,
    radius: 0.3, height: 1.7, scale: 0.95,
    damage: 18, reach: 1.4, windup: 0.32, recover: 0.55, turn: 8,
    staggerAt: 34, staggerTime: 0.36, mass: 0.75,
    points: { kill: 70 }, gold: 6,
    color: [0.4, 0.27, 0.23], eye: [1.0, 0.09, 0.02],
    body: { lean: 0.62, armReach: 0.3, armDrop: 0.22, sway: 0.05, limp: 0.0, stance: 0.42, stride: 2.3, lift: 0.26, hipH: 0.84 },
    voice: 'screech', step: 'light',
  },
};
