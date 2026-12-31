// Every game mode registers here. A mode owns its rules, scoring and pacing;
// movement, weapons, enemies, perks and saving are shared.
import { Horde } from './horde.js';

export const MODES = { horde: Horde };
