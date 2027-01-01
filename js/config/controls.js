// Touch buttons as data. x / y are CSS pixels from the anchored corner, inside
// the safe area; r is the radius. `wide` replaces them when the phone is sideways.
// Players can override x, y and r in Settings, separately for each way up.
// Potion and ability buttons will be added here with those features.

export const BUTTONS = {
  jump:   { id: 'jump',   anchor: 'br', x: 52,  y: 62,  r: 35, label: 'Jump' },
  melee:  { id: 'melee',  anchor: 'br', x: 134, y: 46,  r: 31, label: 'Melee' },
  reload: { id: 'reload', anchor: 'br', x: 46,  y: 146, r: 27, label: 'Reload' },
  swap:   { id: 'swap',   anchor: 'br', x: 46,  y: 214, r: 27, label: 'Swap', wide: { x: 118, y: 124 } },
  fire:   { id: 'fire',   anchor: 'br', x: 126, y: 140, r: 41, label: 'Fire', manualOnly: true, wide: { x: 212, y: 104 } },
};

// Where a button sits now: defaults, then the sideways version, then the player's own.
export const placed = (b, settings, wide) => ({ ...b, ...(wide ? b.wide : null), ...((wide ? settings.layoutWide : settings.layout)[b.id] || {}) });

export const STICK = { radius: 54, dead: 0.1, zone: 0.46 };

// Two quick taps anywhere off the buttons swing the sword: `hold` is the longest a
// tap may last, `gap` the longest pause between two, in milliseconds; `drift` is
// how far a tap may slide and `near` how far apart the two may land, in pixels.
export const TAP = { hold: 220, gap: 280, drift: 16, near: 80 };

export const KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Space: 'jump', KeyR: 'reload', KeyQ: 'swap', KeyV: 'melee', KeyF: 'melee',
  KeyE: 'interact', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
};
