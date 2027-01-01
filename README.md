# Dungeon Descent

A 3D action game for iPhone Safari that also plays offline. Plain HTML, CSS and
JavaScript with Three.js. No build step, no external requests, about 1.3 MB.

This is version 0.1.1: **Horde mode with simple graphics**.

## Put it on an iPhone

1. Open the game's web address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. While still online, open it **from the new icon** and wait for the menu to say
   **Ready to play offline**. The icon keeps its own storage, separate from Safari.
4. Before a flight, switch on Airplane Mode and open it once to be sure.

Opened from the icon, the game fills the screen with no address bar or tabs. It
plays upright or sideways, and each way up keeps its own button layout.

Low Power Mode limits Safari to 30 frames a second. Turn it off for smooth play.

## Run it on a computer

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Opening `index.html` as a file won't work,
because browsers block modules and offline storage there.

| Action | Keys |
| --- | --- |
| Move | WASD or arrows |
| Aim and fire | Mouse (click the game first) |
| Jump, reload, melee, swap | Space, R, V, Q |
| Use or buy | E |
| Pause | Esc |

Add `?debug` to the address to get the running game as `G` in the console.

## After changing any file

```
node tools/precache.mjs
```

This lists every file for offline play and stamps a new version. Without it,
phones keep the old game. Players see "A new version is ready" on the menu.

## Where things are

| Path | What it holds |
| --- | --- |
| `js/config/` | Balance data: weapons, enemies, waves, prices, perks, controls, feel, maps |
| `js/core/` | Input, saving, sound, quality scaling, maths |
| `js/engine/` | World building, shaders, character rig, models, effects |
| `js/game/` | Player, camera, guns, enemies, perks, doors and chests, main loop |
| `js/modes/` | One file per game mode. Descent plugs in here |
| `js/ui/` | In-game display, menus, icons |
| `lib/`, `fonts/` | Three.js and the two fonts, with their licences |

Saves carry a version number. If the format changes, add a step to `MIGRATIONS`
in `js/core/save.js` so that old saves still load.

## Tests

They need Node and Playwright. Each one runs on its own.

```
node tests/response.test.js      # input delay, counted in frames
node tests/touch.test.js         # real multi-touch; add "wide" for sideways
node tests/rotate.test.js        # turning the phone mid-fight
node tests/offline.test.js       # installs, stops the server, then plays
node tests/update.test.js        # a new version reaches an installed copy; add "slow"
node tests/soak.test.js 0.7 900  # a bot plays 900 seconds; add "god" to go deep
```

## Built so far

One map, shamblers and runners, endless rounds, pistol, shotgun, SMG, sword,
points, wall weapons and ammo, one door, the mystery chest, five hidden perks,
kill streaks, top 20 scores, movable buttons, offline play.

## Not built yet

The rest of Horde (more undead, bosses, barricades, traps, shrines, forge,
timed drops, music), loadouts and permanent progression, Descent mode, the
remaining weapons and perks, mid-run saves, save codes, and the graphics pass.
