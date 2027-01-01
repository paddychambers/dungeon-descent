// Behaviour for findable perks. Numbers live in js/config/perks.js.
import { PERKS } from '../config/perks.js';
import { lerp } from '../core/math.js';

const rgb = hex => [1, 3, 5].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));

export class Perks {
  constructor(G) {
    this.G = G; this.owned = new Set(); this.levels = {}; this.at = { ...PERKS }; this.hits = 0; this.shockAt = -9; this.color = {}; for (const k in PERKS) this.color[k] = rgb(PERKS[k].color); const E = G.events;
    E.on('reload', (slot, empty) => this.has('thunderclap') && this.thunderclap(empty));
    E.on('damage', (e, amount, i) => { if (this.has('stormchain') && i.fresh && i.kind !== 'perk') { this.hits++; if (this.hits % this.at.stormchain.everyHits === 0) this.storm(e, i); } });
    E.on('shot', shot => { if (this.has('lastrites') && shot.last) this.lastRites(shot); });
  }
  reset() { this.owned.clear(); this.levels = {}; this.at = { ...PERKS }; this.hits = 0; this.shockAt = -9; this.G.player.speedMult = 1; }
  has(id) { return this.owned.has(id); }
  // `at` holds each power as strong as it is now.
  level(id) { return this.levels[id] || 1; }
  strengthen(id) { const n = this.levels[id] = this.level(id) + 1; this.at[id] = Object.assign({}, PERKS[id], ...PERKS[id].up.slice(0, n - 1)); }
  missing() { return Object.keys(PERKS).filter(k => !this.owned.has(k)); }
  add(id) { if (this.owned.has(id)) return; this.owned.add(id); this.G.events.emit('perk', PERKS[id]); }

  damageMult() { return this.wish ? this.at.deathwish.damageMult : 1; }
  update() { const p = this.G.player, d = this.at.deathwish; this.wish = this.has('deathwish') && p.alive && p.hp < d.below * p.maxHp; p.speedMult = (this.wish ? d.speedMult : 1) * this.G.shop.now('boots'); }

  area(x, y, z, r, amount, pct, knock, color) {
    const { G } = this, list = []; G.enemies.around(x, z, r, (e, d) => list.push([e, d])); let kills = 0;
    for (const [e, d] of list) { const f = 1 - 0.55 * d / r, dx = (e.x - x) / (d || 1), dz = (e.z - z) / (d || 1); if (G.enemies.damage(e, (amount + pct * e.maxHp) * f * this.damageMult(), { x: e.joints[3], y: e.joints[4], z: e.joints[5], dx, dy: 0.5, dz, head: false, joint: 0, knock: knock * f, stagger: 200, kind: 'perk', fresh: true })) kills++; }
    G.props.sweepUrns(x, z, r * 0.8); if (kills > 1) G.hitstop(0.05); return kills;
  }

  thunderclap(empty) {
    const { G } = this, d = this.at.thunderclap, p = G.player; if (empty < d.minEmpty || G.time - this.shockAt < d.cooldown) return; this.shockAt = G.time; const r = lerp(d.radius[0], d.radius[1], empty);
    G.fx.shockwave(p.x, p.y, p.z, r, this.color.thunderclap); G.audio.play('shock', { gain: 0.6 + 0.4 * empty, priority: true }); G.cam.shake(0.2 + 0.3 * empty); this.area(p.x, p.y, p.z, r, lerp(d.damage[0], d.damage[1], empty), lerp(d.percentHealth[0], d.percentHealth[1], empty), d.knock);
  }

  storm(from, i) {
    const { G } = this, d = this.at.stormchain, seen = new Set([from]), base = (i.weapon ? G.guns.damageOf(i.weapon) : 40) * d.damageMult + d.flat; let a = from; G.audio.play('zap', { x: from.x, z: from.z, gain: 0.8, near: 6 });
    for (let k = 0; k < d.jumps; k++) { let best = null, bd = d.range; G.enemies.around(a.x, a.z, d.range, (e, q) => { if (!seen.has(e) && q < bd) { bd = q; best = e; } }); if (!best) break; seen.add(best); const A = a.joints, B = best.joints; G.fx.bolt(A[3], A[4] - 0.1, A[5], B[3], B[4] - 0.1, B[5]); G.enemies.damage(best, (base + d.percentHealth * best.maxHp) * this.damageMult(), { x: B[3], y: B[4], z: B[5], dx: 0, dy: 0.3, dz: 0, head: false, joint: 1, knock: 1, stagger: 60, kind: 'perk', fresh: true }); a = best; }
  }

  onStone(h, dx, dy, dz, shot, mult) {
    if (!this.has('restless')) return; const { G } = this, d = this.at.restless; const n = shot.bounceDepth || 0; if (n >= d.bounces || (shot.def.pellets > 1 && Math.random() < 0.5)) return; const x = h.x + h.nx * 0.05, y = Math.max(0.1, h.y + h.ny * 0.05), z = h.z + h.nz * 0.05; let best = null, bd = d.range;
    G.enemies.around(x, z, d.range, (e, q) => { if (q < bd && e.state !== 'vault') { const P = e.joints; if ((P[3] - x) * h.nx + (P[4] - y) * h.ny + (P[5] - z) * h.nz > 0.05 && G.world.sees(x, y, z, P[3], P[4] - 0.15, P[5])) { bd = q; best = e; } } }); if (!best) return;
    const P = best.joints; let vx = P[3] - x, vy = P[4] - 0.12 - y, vz = P[5] - z; const l = Math.hypot(vx, vy, vz); G.audio.play('ricochet', { x, z, gain: 0.4, gap: 0.05, near: 6, vary: 0.16 }); shot.bounceDepth = n + 1; G.guns.trace(x, y, z, vx / l, vy / l, vz / l, shot, false, mult * d.damageMult); shot.bounceDepth = n;
  }

  lastRites(shot) {
    const { G } = this, d = this.at.lastrites, e = shot.end; if (!e) return; G.fx.explosion(e.x, Math.max(0.3, e.y), e.z, d.radius); G.audio.play('explosion', { x: e.x, z: e.z, gain: 1, near: 8, priority: true }); const D = Math.hypot(e.x - G.player.x, e.z - G.player.z); G.cam.shake(0.65 / (1 + D * 0.12)); this.area(e.x, e.y, e.z, d.radius, shot.damage * d.damageMult + d.flat, d.percentHealth, d.knock);
  }
}
