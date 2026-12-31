// Touch buttons as data. x / y are CSS pixels from the anchored corner, inside
// the safe area; r is the radius. Players can override x, y and r in Settings.
// Potion and ability buttons will be added here with those features.

export const BUTTONS = {
  jump:   { id: 'jump',   anchor: 'br', x: 52,  y: 62,  r: 35, label: 'Jump' },
  melee:  { id: 'melee',  anchor: 'br', x: 134, y: 46,  r: 31, label: 'Melee' },
  reload: { id: 'reload', anchor: 'br', x: 46,  y: 146, r: 27, label: 'Reload' },
  swap:   { id: 'swap',   anchor: 'br', x: 46,  y: 214, r: 27, label: 'Swap' },
  fire:   { id: 'fire',   anchor: 'br', x: 126, y: 140, r: 41, label: 'Fire', manualOnly: true },
};

export const STICK = { radius: 54, dead: 0.1, zone: 0.46 };

export const KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Space: 'jump', KeyR: 'reload', KeyQ: 'swap', KeyV: 'melee', KeyF: 'melee',
  KeyE: 'interact', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
};
