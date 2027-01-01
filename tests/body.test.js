// The player's body in motion: feet don't slide or jump (a foot striking the
// ground at full swing changes speed by about 27 cm a frame; faults were 40 to 90), cloth stays out of the
// legs, and everything is at rest again after a new run starts.
const { serve, open, check, finish } = require('./lib');
(async () => {
  const s = await serve(), t = await open(s.url), { page } = t;
  const r = await page.evaluate(() => {
    G.renderer.render = () => {}; G.manual = true; G.godMode = true; G.save.seen.tutorial = true; const I = G.input, P = G.player, J = P.joints, D = P.drape, out = {}, step = () => G.tick(1 / 60);
    const fresh = () => { I.poll = () => { I.move.x = I.move.y = 0; }; G.start('horde'); G.mode.update = () => {}; P.x = 20; P.z = 20; G.cam.yaw = 0.5; G.cam.pitch = -0.05; for (let i = 0; i < 60; i++) step(); };
    const depth = () => { let n = 0; const c = D.cloths[0], p = c.p; for (let i = c.cols * 2; i < c.n; i++) for (const [a, b, r] of [[9, 10, 0.088], [12, 13, 0.088], [10, 11, 0.066], [13, 14, 0.066]]) { const ax = J[a * 3], ay = J[a * 3 + 1], az = J[a * 3 + 2], bx = J[b * 3] - ax, by = J[b * 3 + 1] - ay, bz = J[b * 3 + 2] - az, x = p[i * 3] - ax, y = p[i * 3 + 1] - ay, z = p[i * 3 + 2] - az, k = Math.max(0, Math.min(1, (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz))); if (r - Math.hypot(x - bx * k, y - by * k, z - bz * k) > 0.02) n++; } return n; };
    const run = (name, n, each) => { fresh(); const a = new Float32Array(45), b = new Float32Array(45); let slide = 0, jerk = 0, deep = 0, which = '', ok = true; const px = [0, 0, 0, 0, 1, 1];
      for (let f = 0; f < n; f++) { each(f); step(); for (const [k, j] of [[0, 11], [2, 14]]) { const h = J[j * 3 + 1] - P.y, y = px[4 + k / 2]; px[4 + k / 2] = h; if (f && h < 0.0905 && y < 0.0905) slide += Math.hypot(J[j * 3] - px[k], J[j * 3 + 2] - px[k + 1]); px[k] = J[j * 3]; px[k + 1] = J[j * 3 + 2]; }
        for (let i = 3; i < 45; i++) { const v = J[i] - J[i % 3]; if (f > 1) { const e = Math.abs(v - 2 * a[i] + b[i]); if (e > jerk) { jerk = e; which = (i / 3 | 0) + ' at ' + f; } } b[i] = a[i]; a[i] = v; } deep = Math.max(deep, depth()); ok = ok && D.cloths.every(c => c.p.every(Number.isFinite)) && P.body.skin.every(Number.isFinite); }
      out[name] = { slide: +(slide * 100).toFixed(1), jerk: +(jerk * 100).toFixed(1), which, deep, ok }; };
    const go = (x, y) => { I.poll = () => { I.move.x = x; I.move.y = y; }; };
    run('turn', 200, f => { if (f < 180) G.cam.yaw += 0.015; }); run('flick', 70, f => { if (f < 10) G.cam.yaw += Math.PI / 10; }); run('sprint', 90, f => { if (!f) go(0, 1); }); run('zigzag', 150, f => { if (f % 30 === 0) go(f % 60 ? -1 : 1, 0); }); run('stop', 90, f => { if (!f) go(1, 0); if (f === 40) go(0, 0); }); run('jump', 90, f => { if (f === 2) P.buffer = 0.1; }); run('sword', 80, f => { if (f === 2) G.guns.startMelee(); }); run('reload', 120, f => { if (f === 2) { G.guns.slot.mag = 1; G.guns.reload(); } });
    G.godMode = false; P.lastHurt = -9; P.hurt(999, { x: P.x - 1, z: P.z, type: { name: 'Shambler' } }); for (let i = 0; i < 120; i++) step(); const low = Math.min(...D.cloths.flatMap(c => Array.from(c.p).filter((_, i) => i % 3 === 1))); out.fallen = +low.toFixed(3); out.gun = +(G.guns.model.group.position.y - P.y).toFixed(2); G.godMode = true; fresh(); const c = D.cloths[0]; out.back = Math.max(...Array.from({ length: c.n }, (_, i) => Math.hypot(c.p[i * 3] - P.x, c.p[i * 3 + 2] - P.z)));
    const t0 = performance.now(); for (let i = 0; i < 1000; i++) P.animate(1 / 60); out.ms = +((performance.now() - t0) / 1000).toFixed(3); return out;
  });
  const all = ['turn', 'flick', 'sprint', 'zigzag', 'stop', 'jump', 'sword', 'reload'].map(n => [n, r[n]]), say = k => all.map(([n, v]) => `${n} ${v[k]}`).join(', ');
  check('numbers stay finite', all.every(([, v]) => v.ok)); check('feet never slide while turning on the spot (cm)', r.turn.slide < 1 && r.flick.slide < 1, say('slide')); check('no joint jumps in a single frame (cm)', all.every(([, v]) => v.jerk < 32), all.map(([n, v]) => `${n} ${v.jerk} (joint ${v.which})`).join(', '));
  check('the coat stays outside the legs (points of 189 more than 2 cm inside)', all.every(([, v]) => v.deep <= 4), say('deep')); check('cloth and gun come to rest on the floor after a fall', r.fallen > -0.02 && r.gun < 0.2, [r.fallen, r.gun]); check('a new run starts with the coat on', r.back < 0.6, r.back); check('the whole body costs under 1 ms a frame', r.ms < 1, r.ms);
  finish(t.errors); await t.browser.close(); await s.stop();
})();
