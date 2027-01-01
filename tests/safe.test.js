// Nowhere is out of reach: stands the player on every kind of spot they can get
// to, raised or not, lets a small horde come, and checks that they are hit.
const { serve, open, check, finish } = require('./lib');
(async () => {
  const s = await serve(), t = await open(s.url), { page } = t;
  const r = await page.evaluate(() => {
    G.manual = true; G.renderer.render = () => {}; G.save.seen.tutorial = true; G.input.poll = () => {}; G.start('horde'); const W = G.world, P = G.player, E = G.enemies; for (const g of G.props.gates) { g.open = true; for (const p of g.parts) p.col.on = false; } W.refreshNav(); G.mode.update = () => {}; G.guns.update = () => {};
    const spots = [], tops = W.colliders.filter(c => c.on && c.y1 > 0.3 && c.y1 < 2.5), jump = 7.7 ** 2 / 46;
    const add = (name, x, z, feet) => { const y = W.ground(x, z, 0.34, feet, 0.34), p = { x, z }; W.collide(p, 0.34, y, 1.8, 0.34); if (Math.hypot(p.x - x, p.z - z) < 0.02) spots.push({ name, x, z, y }); };
    for (const c of tops) { const x0 = c.box ? c.x0 : c.x - c.r, x1 = c.box ? c.x1 : c.x + c.r, z0 = c.box ? c.z0 : c.z - c.r, z1 = c.box ? c.z1 : c.z + c.r; for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) add(c.tag || c.kind || c.name || 'raised', x0 + (x1 - x0) * u, z0 + (z1 - z0) * v, c.y1); }
    for (let x = 2.4; x < W.w; x += 1.7) for (let z = 2.4; z < W.d; z += 1.7) if (W.walkable(x, z) || W.ground(x, z, 0.34, 0, 0.34) === 0) add('floor', x, z, 0);
    const bad = []; let n = 0;
    for (const q of spots) {
      if (q.name === 'floor' && n++ % 3) continue; E.reset(); G.time += 5; P.reset({ x: q.x, z: q.z, yaw: 0 }); P.y = q.y; let hit = 0; const off = G.events.on('hurt', () => { hit++; }); W.updateFlow(P.x, P.z);
      const near = W.spawns.map(sp => [W.pathDistance(sp.x, sp.z), sp]).filter(a => a[0] > 2 && a[0] < 60).sort((a, b) => a[0] - b[0]).slice(0, 5); for (const [, sp] of near) { const e = E.spawn('runner', { ...sp, kind: 'grave' }, { hp: 1e6, round: 8, damage: 0.01 }); e.state = 'chase'; e.y = 0; e.rise = 1; }
      for (let i = 0; i < 60 * 14 && !hit; i++) { P.x = q.x; P.z = q.z; P.vx = P.vz = P.px = P.pz = 0; G.time += 1 / 60; P.move(1 / 60); P.x = q.x; P.z = q.z; G.cam.update(1 / 60); E.update(1 / 60); } off(); if (!hit) bad.push(`${q.name} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}, ${q.y.toFixed(2)} high, nearest ${Math.min(...E.list.map(e => e.near)).toFixed(2)}`);
    }
    return { spots: spots.length, raised: spots.filter(q => q.y > 0.3).length, tried: spots.filter(q => q.name !== 'floor').length + Math.ceil(n / 3), jump, bad };
  });
  check('tried raised spots and floor', r.raised > 20 && r.tried > 60, [r.raised, r.tried]); check('the horde can reach the player everywhere', r.bad.length === 0, r.bad.slice(0, 14)); if (r.bad.length) console.log(r.bad.length + ' safe spots');
  finish(t.errors); await t.browser.close(); await s.stop();
})();
