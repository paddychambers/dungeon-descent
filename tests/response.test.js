// Input delay counted in 60 Hz game frames, so it doesn't depend on how fast
// this computer draws. Every action must show on the very next frame.
const { serve, open, check, finish } = require('./lib');
(async () => {
  const s = await serve(), t = await open(s.url), { page } = t;
  const r = await page.evaluate(() => {
    G.manual = true; G.renderer.render = () => {}; G.save.seen.tutorial = true; G.godMode = true; G.start('horde'); const pad = document.getElementById('pad'), F = 1 / 60, P = G.player, out = {};
    const live = new Map(), ev = (type, id, x, y) => { const T = new Touch({ identifier: id, target: pad, clientX: x, clientY: y }); if (type === 'touchend') live.delete(id); else live.set(id, T); pad.dispatchEvent(new TouchEvent(type, { touches: [...live.values()], targetTouches: [...live.values()], changedTouches: [T], cancelable: true, bubbles: true })); };
    const frames = (ok, max = 60) => { for (let i = 1; i <= max; i++) { G.tick(F); if (ok()) return i; } return 99; }, rest = n => { for (let i = 0; i < n; i++) G.tick(F); }, at = id => { const q = G.input.rects.find(z => z.id === id); return [q.x, q.y]; };
    rest(20); ev('touchstart', 1, 90, 620); ev('touchmove', 1, 90, 540); out.move = frames(() => P.speed > 0.5); out.topSpeed = frames(() => P.speed > 5); ev('touchend', 1, 90, 540); out.stop = frames(() => P.speed < 0.5); rest(20);
    const yaw = G.cam.yaw; ev('touchstart', 2, 300, 460); ev('touchmove', 2, 270, 460); out.aim = frames(() => Math.abs(G.cam.yaw - yaw) > 0.02); ev('touchend', 2, 270, 460); rest(20);
    ev('touchstart', 3, ...at('jump')); out.jump = frames(() => P.vy > 1); ev('touchend', 3, ...at('jump')); rest(90);
    ev('touchstart', 4, ...at('melee')); out.melee = frames(() => !!P.melee); ev('touchend', 4, ...at('melee')); rest(90);
    G.guns.slot.mag = 4; ev('touchstart', 5, ...at('reload')); out.reload = frames(() => G.guns.reloadProgress > 0); ev('touchend', 5, ...at('reload')); rest(120);
    // Auto-fire from the moment the sights cross a target.
    const e = G.enemies.spawn('shambler', { x: P.x, z: P.z - 5, kind: 'grave' }, { hp: 5000, round: 1 }); e.rise = 1; e.y = 0; e.state = 'chase'; e.speed = 0.01; rest(5); const shots = G.mode.shots, face = () => { const J = e.joints, c = G.cam; c.yaw = Math.atan2(-(J[3] - c.pos.x), -(J[5] - c.pos.z)); c.pitch = Math.atan2(J[4] - 0.1 - c.pos.y, Math.hypot(J[3] - c.pos.x, J[5] - c.pos.z)); };
    G.input.device = 'touch'; out.autoFire = frames(() => { face(); return G.mode.shots > shots; }); return out;
  });
  console.log('frames until each action shows:', JSON.stringify(r));
  for (const k of ['move', 'aim', 'jump', 'melee', 'reload']) check(`${k} on the next frame`, r[k] === 1, r[k]);
  check('near full speed within a quarter second', r.topSpeed <= 15, r.topSpeed); check('stops within 0.15 s', r.stop <= 9, r.stop); check('auto-fire within 0.15 s of crossing a target', r.autoFire <= 9, r.autoFire);
  finish(t.errors); await t.browser.close(); await s.stop();
})();
