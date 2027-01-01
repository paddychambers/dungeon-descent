// Versioned localStorage save. Add a step to MIGRATIONS whenever the shape
// changes, so saves made by older versions keep loading.

const KEY = 'dungeon-descent';
export const SAVE_VERSION = 1;
export const TOP = 20;

const defaults = () => ({
  version: SAVE_VERSION,
  settings: {
    sensitivity: 1, assist: 'medium', manualFire: false, doubleTap: true, invertY: false,
    volume: 0.9, muted: false, playInSilentMode: true,
    quality: 'medium', autoQuality: true, shake: 1, shakeOn: true, damageNumbers: true, showFps: false,
    layout: {},              // per-button overrides from the layout editor
    layoutWide: {},          // the same, for when the phone is sideways
  },
  scores: { horde: [], descent: [] },
  best: { horde: { score: 0, round: 0, combo: 0 } },
  stats: { runs: 0, kills: 0, headshots: 0, time: 0, shots: 0, hits: 0 },
  discovered: { perks: [] },
  seen: { tutorial: false, sword: false, gold: false },
});

const MIGRATIONS = {
  // 1: save => ({ ...save, version: 2, newThing: ... }),
};

function mergeDefaults(base, data) {
  if (Array.isArray(base) || base === null || typeof base !== 'object') return data === undefined ? base : data;
  const out = { ...base };
  if (data && typeof data === 'object') for (const k of Object.keys(data)) out[k] = k in base ? mergeDefaults(base[k], data[k]) : data[k];
  return out;
}

export function loadSave() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { /* unreadable: start fresh */ }
  if (!data || typeof data !== 'object') return defaults();
  while (data.version < SAVE_VERSION && MIGRATIONS[data.version]) data = MIGRATIONS[data.version](data);
  return mergeDefaults(defaults(), data);
}

export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; }
}

// Adds a finished run. Returns { rank (1-based or 0), isBest, previousBest }.
export function recordRun(save, mode, entry) {
  const list = save.scores[mode] || (save.scores[mode] = []);
  const best = save.best[mode] || (save.best[mode] = { score: 0, round: 0, combo: 0 });
  const previousBest = { ...best };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const rank = list.indexOf(entry) + 1;
  if (list.length > TOP) list.length = TOP;
  best.score = Math.max(best.score, entry.score);
  best.round = Math.max(best.round, entry.round);
  best.combo = Math.max(best.combo, entry.combo);
  const s = save.stats;
  s.runs++; s.kills += entry.kills; s.headshots += entry.headshots; s.time += entry.time;
  s.shots += entry.shots; s.hits += entry.hits;
  writeSave(save);
  return { rank: rank <= TOP ? rank : 0, isBest: entry.score > previousBest.score && entry.score > 0, previousBest };
}
