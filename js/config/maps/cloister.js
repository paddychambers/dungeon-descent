// The Sunken Cloister. Each character is a 2 x 2 metre cell.
//   #  wall         .  floor        P  pillar
//   T  tomb (low, can be jumped onto)
//   G  grave: undead claw out of it
//   W  window: undead climb in through it
//   D  main gate    d  back passage (the winch opens both, making a loop)
//   S  player start
// x runs right, z runs down. North is up.

export const CLOISTER = {
  id: 'cloister', name: 'The Sunken Cloister', cell: 2,
  rows: [
    '####W#####W######W####W####',
    '#.............#...........#',
    '#.............#...........#',
    '#..P...P...P..#..P..T..P..#',
    '#....G...G....D...........#',
    'W.............D..G.....G..W',
    '#..P.......P..#.....#.....#',
    '#.............#..T..#..T..#',
    '#..T.......T..#.....#.....#',
    'W..P.......P..#..G.....G..W',
    '#....G...G....d...........#',
    '#..P...P...P..#..P..T..P..#',
    '#........S....#...........#',
    '#.............#...........#',
    '####W#####W######W####W####',
  ],
  // Regions by column. `open` regions have sky, others a ceiling.
  regions: [
    { id: 'nave',  x0: 0,  x1: 14, open: true,  wall: [6.2, 8.6] },
    { id: 'crypt', x0: 15, x1: 26, open: false, wall: [5, 5], ceiling: 5 },
  ],
  start: { yaw: 0 },
  focus: [7, 7],                 // the menu camera circles this cell
  // Stone beams joining the ring of pillars: [x0, z0, x1, z1] in cells.
  beams: [
    [3, 3, 7, 3], [7, 3, 11, 3], [3, 3, 3, 6], [11, 3, 11, 6],
    [3, 9, 3, 11], [3, 11, 7, 11], [11, 9, 11, 11],
  ],
  // face: which way the object looks out from the wall it is mounted on.
  doors: [{ id: 'gate', cells: [[14, 4], [14, 5]], also: [[14, 10]], prompts: [[13.2, 4.5], [13.2, 10]], label: 'Raise the crypt gates' }],
  racks: [
    { weapon: 'shotgun', cell: [14, 7], face: 'w' },
    { weapon: 'smg', cell: [20, 7], face: 'w' },
  ],
  crates: [{ cell: [0, 7], face: 'e' }],
  chest: { cell: [25, 7], face: 'w' },
  // Torches: position in cells (fractions allowed), height in metres, warmth.
  torches: [
    { at: [3, 6], off: [0.62, 0], y: 2.3 }, { at: [11, 6], off: [-0.62, 0], y: 2.3 },
    { at: [3, 9], off: [0.62, 0], y: 2.3 }, { at: [11, 9], off: [-0.62, 0], y: 2.3 },
    { at: [7, 0], off: [0, 1.12], y: 2.6 }, { at: [7, 14], off: [0, -1.12], y: 2.6 },
    { at: [14, 3], off: [-1.12, 0], y: 2.5 }, { at: [14, 6], off: [-1.12, 0], y: 2.5 },
    { at: [14, 6], off: [1.12, 0], y: 2.5 }, { at: [14, 9], off: [1.12, 0], y: 2.5 },
    { at: [20, 6], off: [0, -1.12], y: 2.5 }, { at: [20, 8], off: [0, 1.12], y: 2.5 },
    { at: [26, 7], off: [-1.12, -1.3], y: 2.5 }, { at: [26, 7], off: [-1.12, 1.3], y: 2.5 },
    { at: [20, 0], off: [0, 1.12], y: 2.6 }, { at: [20, 14], off: [0, -1.12], y: 2.6 },
  ],
  // Urn hiding places. Every run shuffles which of them hold relics.
  urns: {
    nave: [[1, 1], [6, 1], [13, 1], [1, 4], [1, 12.6], [13, 13], [5, 13], [9.4, 13], [13, 8], [1, 9.8], [4, 7], [10, 7.3]],
    crypt: [[15, 1], [25, 1], [19, 1], [15, 13], [25, 13], [21, 13], [19, 8.4], [21, 6], [15, 7], [25, 11], [23, 1]],
  },
};
