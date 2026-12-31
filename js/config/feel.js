// Tuning for movement, camera, aiming and impact. This is the file to edit when
// something does not feel right.

export const PLAYER = {
  health: 100, radius: 0.34, height: 1.8,
  walk: 4.5, sprint: 6.15, backpedal: 0.82, firingSlow: 0.92,
  accel: 15, airAccel: 4.5, stop: 18,
  sprintAt: 0.9,                 // stick travel needed to sprint
  gravity: 23, jump: 7.7, coyote: 0.1, jumpBuffer: 0.13, step: 0.34,
  regenDelay: 4.2, regenRate: 26,
  hurtGrace: 0.42,               // seconds of mercy after each hit
  maxAttackers: 5,               // enemies allowed to swing at once
};

export const CAMERA = {
  fov: 80, fovLandscape: 62, sprintFov: 6,
  dist: 2.75, right: 0.6, up: 0.28, pivot: 1.52,
  lensShift: 0.075,              // raises the crosshair above the thumbs
  pitchMin: -1.05, pitchMax: 0.95,
  pullIn: 26, pushOut: 6,
};

export const LOOK = {
  touch: 0.0047,                 // radians per CSS pixel at slow speed
  touchPitch: 0.72,              // vertical is calmer than horizontal
  accelFrom: 140, accelTo: 1500, accelMax: 2.0,
  mouse: 0.0022,
};

export const ASSIST = {
  off:    { friction: 0,    magnet: 0,   bullet: 0,   autoPad: 0.05 },
  low:    { friction: 0.28, magnet: 1.1, bullet: 0.7, autoPad: 0.09 },
  medium: { friction: 0.45, magnet: 2.4, bullet: 1.5, autoPad: 0.13 },
  high:   { friction: 0.58, magnet: 4.2, bullet: 2.6, autoPad: 0.2 },
};
export const ASSIST_CONE = 7.5;  // degrees within which the magnet works
export const ASSIST_RANGE = 24;

export const FEEL = {
  recoilStiffness: 210, recoilDamping: 21,   // camera kick spring
  gunStiffness: 340, gunDamping: 23,         // gun kick spring
  shakeDecay: 2.6, shakeMax: 0.05,
  killHitstop: 0.0, headKillHitstop: 0.035, multiKillHitstop: 0.05,
  autoFireLinger: 0.07,
};

export const QUALITY = {
  low:    { dpr: 1.25, particles: 260, decals: 30, casings: 10, antialias: false, sky: false },
  medium: { dpr: 1.75, particles: 520, decals: 60, casings: 22, antialias: true,  sky: true },
  high:   { dpr: 2.0,  particles: 800, decals: 90, casings: 34, antialias: true,  sky: true },
};
