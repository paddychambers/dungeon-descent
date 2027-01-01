# Dungeon Descent

A 3D action game for iPhone Safari that also plays offline. Plain HTML, CSS and
JavaScript with Three.js. No build step, no external requests, about 4 MB.

This is version 0.2.1: **Horde mode with simple graphics**, and a realistic player.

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
phones keep the old game. Also raise the number in `js/config/version.js`, which
the menu shows. Phones that are online switch to the new version by themselves,
while loading or at the main menu, never during a run (`js/core/updates.js`).

## Where things are

| Path | What it holds |
| --- | --- |
| `js/config/` | Balance data: weapons, enemies, waves, prices, perks, controls, feel, maps |
| `js/core/` | Input, saving, sound, quality scaling, maths |
| `js/engine/` | World building, shaders, character rig, models, effects |
| `js/game/` | Player, camera, guns, enemies, perks, doors and chests, main loop |
| `js/modes/` | One file per game mode. Descent plugs in here |
| `js/ui/` | In-game display, menus, icons |
| `assets/` | The player's model and textures, built by `tools/delver/` |
| `lib/`, `fonts/` | Three.js and the two fonts, with their licences |

## Changing how the player looks

The player is sculpted in code: `tools/delver/body.py` describes each layer (skin,
jacket, armour, boots and so on) and `build.py` turns them into one skinned mesh
with baked textures. All of it is original. It needs Python, and takes under a minute:

```
python3 -m venv .venv
.venv/bin/pip install numpy scipy scikit-image pillow xatlas fast-simplification
.venv/bin/python tools/delver/build.py && node tools/precache.mjs
```

In the game, `js/engine/delver.js` bends the mesh, `skin.js` shades it, and
`drape.js` moves the coat, scarf, hair and lantern.

Saves carry a version number. If the format changes, add a step to `MIGRATIONS`
in `js/core/save.js` so that old saves still load.

## Tests

They need Node and Playwright. Each one runs on its own.

```
node tests/response.test.js      # input delay, counted in frames
node tests/touch.test.js         # real multi-touch; add "wide" for sideways
node tests/rotate.test.js        # turning the phone mid-fight
node tests/body.test.js          # no sliding feet, sudden jumps or clipping cloth
node tests/offline.test.js       # installs, stops the server, then plays
node tests/update.test.js        # a new version reaches an installed copy by itself; add "slow",
                                 # or "from a3f80f1" to start at an old published version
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
