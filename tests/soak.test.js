// A bot plays whole runs at simulation speed, looking for crashes, leaks and
// players or numbers escaping their bounds. Run several at once:
//   node tests/soak.test.js <skill 0-1> <seconds of game time> [god]
const { serve, open, check, finish } = require('./lib');
(async () => {
  const [,, skill = 0.6, secs = 900, opt] = process.argv, s = await serve(), t = await open(s.url), { page } = t;
  const out = await page.evaluate(async ([skill, secs, opt]) => {
    G.manual = true; G.renderer.render = () => {}; G.save.seen.tutorial = true; if (opt === 'god') G.godMode = true; G.start('horde'); const I = G.input, P = G.player, c = G.cam, log = []; let r = 0, t = 0, ms = 0, n = 0, worst = 0, wp = 0, err = 0, et = 0, maxA = 0, buys = [];
    const loop = [[5,5],[5,18],[12,24],[18,24],[24,18],[24,6],[18,4],[11,4]]; G.events.on('perk', q => buys.push('r'+G.mode.round+':'+q.id)); let bad = 0; const t0 = performance.now();
    const shop = () => { const S = G.shop; for (;;) { const o = [S.swordOffer(), ...S.powerOffers(), ...S.relicOffers()].filter(q => q.price !== null && q.price <= S.gold); if (!o.length) break; const q = o[Math.random() * o.length | 0]; if (!S.buy(q.id)) { bad++; break; } buys.push('r' + G.mode.round + ':' + q.id + q.level); } if (S.gold < 0) bad++; G.closeShop(); };
    while (t < secs && (G.state === 'play' || G.state === 'shop') && performance.now() - t0 < 42000) {
      if (G.state === 'shop') shop();
      const dt = 1/60; t += dt; I.poll = () => { I.fire = false; };
      let b = null, bd = 99, crowd = 0; for (const e of G.enemies.list) if (e.alive && e.state !== 'rise') { if (e.near < 4) crowd++; if (e.near < bd && G.world.sees(P.x, 1.5, P.z, e.x, 1.2, e.z)) { bd = e.near; b = e; } }
      // aim like a thumb: smooth pursuit with a drifting error
      if ((et -= dt) < 0) { et = 0.35; err = (Math.random() - .5) * (1 - skill) * 0.22; }
      if (b) { const J = b.joints, vx = J[3]-c.pos.x, vy = J[4]+(skill>.7?.12:-.15)-c.pos.y, vz = J[5]-c.pos.z; const ty = Math.atan2(-vx,-vz)+err, tp = Math.atan2(vy, Math.hypot(vx,vz)); let dy = ((ty - c.yaw + 9.4248) % 6.2832) - 3.1416; const m = (3+4*skill)*dt; I.lookX = Math.max(-m, Math.min(m, dy)); I.lookY = Math.max(-m, Math.min(m, tp - c.pitch)); }
      // kite round the pillars, visiting urns and buying things
      let gx, gz; const relic = G.props.urns.find(u => u.relic && G.props.regionOpen(u.region)), orb = G.props.relics[0], M = G.mode; if (orb) { gx = orb.x; gz = orb.z; } else if (relic && crowd < 3) { gx = relic.x; gz = relic.z; } else if (G.guns.slots.length < 2 && M.points >= 800) { gx = 27; gz = 15; } else if (!G.props.gates[0].open && M.points >= 750 && G.guns.slots.length > 1) { gx = 26.4; gz = 10; } else if (G.guns.slot.spare < 20 && M.points > 500) { gx = 3.4; gz = 15; } else { const w = loop[wp]; gx = w[0]; gz = w[1]; if (Math.hypot(gx-P.x, gz-P.z) < 1.5) wp = (wp+1)%loop.length; }
      const q = {x:0,z:0}; const D = G.world; if (D.lineWalkable(P.x, P.z, gx, gz)) { q.x = gx; q.z = gz; } else { q.x = gx; q.z = gz; }
      let dx = q.x-P.x, dz = q.z-P.z; const l = Math.hypot(dx,dz)||1; dx/=l; dz/=l; if (b && bd < 3.2 && skill > .4) { dx += (P.x-b.x)/bd*1.3; dz += (P.z-b.z)/bd*1.3; const k = Math.hypot(dx,dz)||1; dx/=k; dz/=k; }
      const s = Math.sin(c.yaw), co = Math.cos(c.yaw); I.move.x = dx*co - dz*s; I.move.y = -dx*s - dz*co; I.stick.active = true; if (Math.random() < dt*.4) I.press('jump'); if (bd < 1.7 && Math.random() < skill*dt*9) I.press('melee');
      const u = G.props.current; if (u && u.price() <= M.points && !(u.blocked && u.blocked()) && (u.kind !== 'rack' || !G.guns.slots.some(s=>s.id==='x')) && !(u.kind==='crate' && G.guns.slot.spare>40)) { if (u.price()) buys.push('r'+M.round+':'+u.kind); G.props.use(); }
      const a = performance.now(); G.tick(dt); const d = performance.now()-a; ms += d; n++; if (d > worst) worst = d; maxA = Math.max(maxA, G.enemies.alive);
      if (M.round !== r) { r = M.round; log.push([r, Math.round(t), Math.round(P.hp), M.kills]); }
      if (![P.x,P.y,P.z,P.hp,c.yaw,c.pitch].every(Number.isFinite)) { bad++; break; } if (n % 600 === 0) await new Promise(r => setTimeout(r));
      if (P.x < 1.5 || P.x > 52.5 || P.z < 1.5 || P.z > 28.5) bad++;
    }
    const e = G.mode.result(); return { t: Math.round(t), state: G.state, score: e.score, round: e.round, kills: e.kills, hs: e.headshots, combo: e.combo, acc: +(e.hits/e.shots).toFixed(2), cause: e.cause, perks: e.perks.length, guns: e.loadout.map(x=>x.id+'/'+x.rarity), avgMs: +(ms/n).toFixed(2), worst: +worst.toFixed(1), maxA, bad, pool: G.enemies.pool.length + G.enemies.list.length, gold: G.shop.earned, sword: G.shop.sword, log: log.map(l=>l.join('/')).join(' '), buys: buys.join(' ') };
  }, [+skill, +secs, opt]);
  console.log(JSON.stringify(out)); check('stayed inside the map with sane numbers', out.bad === 0, out.bad); check('never over 40 active undead', out.maxA <= 40, out.maxA); check('no leaked undead', out.pool <= 80, out.pool); check('got past the opening rounds', out.round >= 3, out.round); check('average logic under 2 ms a frame', out.avgMs < 2, out.avgMs);
  finish(t.errors); await t.browser.close(); await s.stop();
})();
