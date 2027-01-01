// Horde: endless rounds of undead with a breather between each.
import { WAVES } from '../config/waves.js';
import { POINTS, SCORE, COMBO } from '../config/economy.js';
import { RELIC_ROUNDS } from '../config/perks.js';
import { GOLD } from '../config/shop.js';
import { shuffle, rand } from '../core/math.js';

export class Horde {
  constructor(G) { this.G = G; this.id = 'horde'; this.off = []; }

  start() {
    const { G } = this; Object.assign(this, { round: 0, phase: 'breather', t: WAVES.firstDelay, queue: [], spawnT: 0, points: POINTS.start, earned: 0, bonus: 0, kills: 0, headshots: 0, combo: 0, comboT: 0, bestCombo: 0, time: 0, shots: 0, hits: 0, untouched: true, relicN: 0, cause: '', tick: 0, first: true, shopT: 0 });
    this.stop(); const on = (n, f) => this.off.push(G.events.on(n, f));
    on('damage', (e, amount, i) => { if (i.fresh && i.kind !== 'perk') this.gain(POINTS.hit); }); on('shot', s => { this.shots++; if (s.hits) this.hits++; }); on('kill', (e, i) => this.onKill(e, i)); on('hurt', () => { this.untouched = false; }); on('urn', (u, relic) => this.gain(relic ? POINTS.relic : POINTS.urn)); on('relicPoints', n => this.gain(n, 'All relics found'));
    on('death', from => { this.cause = from ? `Slain by a ${from.type.name.toLowerCase()}` : 'Fell in the dark'; });
    G.audio.setWind(0.3);
  }
  stop() { for (const f of this.off) f(); this.off.length = 0; }

  get score() { return Math.round(this.earned + this.bonus + SCORE.perRound * Math.max(0, this.round - 1)); }
  gain(n, label) { this.points += n; this.earned += n; this.G.events.emit('points', n, label); }
  spend(n) { this.points -= n; this.G.events.emit('points', -n); }

  onKill(e, i) {
    const J = e.joints; this.G.coins.drop(J[0], J[1], J[2], Math.round(e.type.gold * (i.sword || i.kind === 'melee' ? GOLD.swordBonus : 1)), i.dx, i.dz);
    this.kills++; let n = e.type.points.kill, label = ''; if (i.head) { this.headshots++; n += POINTS.headshotBonus; this.bonus += SCORE.perHeadshotKill; label = 'Headshot'; } else if (i.kind === 'melee') { n += POINTS.meleeBonus; label = 'Cleaved'; }
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = COMBO.window; this.bestCombo = Math.max(this.bestCombo, this.combo); if (this.combo > 1) this.bonus += SCORE.perComboStep * Math.min(20, this.combo - 1); this.gain(n, label); this.G.events.emit('combo', this.combo);
  }

  beginRound() {
    const { G } = this, r = ++this.round, n = WAVES.total(r), run = Math.round(n * WAVES.runners(r)); this.phase = 'wave'; this.untouched = true; this.queue = shuffle([...Array(run).fill('runner'), ...Array(n - run).fill('shambler')]); this.total = n; this.spawnT = 0.2; this.stats = { hp: WAVES.health(r), damage: WAVES.damage(r), round: r };
    let relic = null; if (RELIC_ROUNDS.includes(r)) { this.relicN++; relic = G.props.hideRelic(this.relicN === 1 ? 'nave' : this.relicN === 2 ? 'crypt' : null); } G.audio.play('bell', { gain: 0.95, priority: true, vary: 0 }); G.audio.setWind(0.16); G.events.emit('round', r, relic);
  }
  endRound() {
    const { G } = this; this.phase = 'breather'; this.t = WAVES.breather; this.shopT = GOLD.shopDelay; G.coins.gather(); G.shop.earn(GOLD.round(this.round)); this.tick = 4; if (this.untouched) this.bonus += SCORE.untouchedRound; this.gain(POINTS.roundClear(this.round)); G.audio.play('roundEnd', { gain: 0.8, priority: true, vary: 0 }); G.audio.setWind(0.42); G.events.emit('roundClear', this.round, this.untouched);
  }

  // Prefers spots near enough to matter but not on top of the player.
  findSpawn() {
    const { G } = this, p = G.player, now = G.time, c = G.cam, list = []; let sum = 0;
    for (const s of G.world.spawns) { if (!G.props.regionOpen(s.region) || s.ready > now) continue; const d = G.world.pathDistance(s.x, s.z); if (d < 4.5 || d === Infinity) continue; let w = d < 8 ? 1.4 : d < 20 ? 2 : d < 30 ? 0.9 : 0.25; const dx = s.x - p.x, dz = s.z - p.z, l = Math.hypot(dx, dz) || 1, front = (dx * -Math.sin(c.yaw) + dz * -Math.cos(c.yaw)) / l; if (this.first) w = front > 0.75 && d < 19 ? 20 : 0.05; else if (front > 0.3) w *= 1.35; list.push([w, s]); sum += w; }
    if (!list.length) return null; let r = Math.random() * sum; for (const [w, s] of list) if ((r -= w) <= 0) return s; return list[0][1];
  }

  update(dt) {
    const { G } = this, E = G.enemies; if (!G.player.alive) return; this.time += dt; if (this.comboT > 0 && (this.comboT -= dt) <= 0) { this.combo = 0; G.events.emit('combo', 0); }
    if (this.phase === 'breather') { if (this.shopT > 0 && (this.shopT -= dt) <= 0) { G.openShop(); return; } this.t -= dt; if (this.round > 0 && this.t < this.tick && this.t > 0) { this.tick--; if (this.t < 3.05) G.audio.play('heart', { gain: 0.5, vary: 0 }); } if (this.t <= 0) this.beginRound(); return; }
    this.spawnT -= dt; if (this.queue.length && this.spawnT <= 0 && E.alive < Math.min(WAVES.maxActive, WAVES.active(this.round))) { const s = this.findSpawn(); if (s) { const e = E.spawn(this.queue.pop(), s, this.stats); s.ready = G.time + (s.kind === 'grave' ? 1.7 : 1.1); this.first = false; if (e) this.spawnT = WAVES.interval(this.round) * rand(0.7, 1.3) * (E.alive < 3 ? 0.45 : 1); } else this.spawnT = 0.25; }
    if (!this.queue.length && E.alive === 0) this.endRound();
  }
  get remaining() { return this.phase === 'wave' ? this.queue.length + this.G.enemies.alive : 0; }

  result() {
    const G = this.G; return { score: this.score, round: this.round, kills: this.kills, headshots: this.headshots, combo: this.bestCombo, time: Math.round(this.time), shots: this.shots, hits: this.hits, loadout: G.guns.slots.map(s => ({ id: s.id, rarity: s.rarity })), melee: G.guns.meleeDef.id, sword: G.shop.sword, perks: [...G.perks.owned], date: Date.now(), cause: this.cause || 'Left the dungeon' };
  }
}
