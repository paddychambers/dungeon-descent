// What the player's gold has bought this run, and what it does. Prices and
// numbers live in js/config/shop.js; the screen is in js/ui/screens.js.
import { GOLD, SWORD, POWERS, RELIC_PRICES } from '../config/shop.js';
import { PERKS } from '../config/perks.js';
import { MELEE } from '../config/weapons.js';

export class Shop {
  constructor(G) { this.G = G; this.gold = 0; this.levels = {}; this.reset(); }
  reset() { this.gold = this.earned = this.spent = 0; this.sword = 1; this.winds = 0; for (const k in POWERS) this.levels[k] = 0; this.apply(); }

  earn(n) { this.gold += n; this.earned += n; this.G.events.emit('gold', n); }
  now(id) { return POWERS[id].now(this.levels[id]); }
  // The sword as it is at a level: everything up to there, added together.
  blade(level) { return Object.assign({}, MELEE.sword, ...SWORD.slice(0, level), { level }); }
  apply() { const { player, guns } = this.G; if (guns) guns.meleeDef = this.blade(this.sword); if (player) player.maxHp = this.now('vitality'); }

  get color() { return this.G.guns.meleeDef.color; }

  // Everything on sale: { id, kind, name, level, max, price (null when there is no more), from, to, says }
  swordOffer() { const next = SWORD[this.sword]; return { id: 'sword', kind: 'sword', name: SWORD[this.sword - 1].name, level: this.sword, max: SWORD.length, price: next ? next.price : null, says: next ? next.gives : 'As sharp as steel can be', next: next && next.name }; }
  powerOffers() {
    return Object.entries(POWERS).map(([id, p]) => { const n = this.levels[id]; if (p.once) return { id, kind: 'power', name: p.name, level: n, max: 1, price: n ? null : p.prices[Math.min(this.winds, p.prices.length - 1)], says: n ? p.held : p.says }; const more = n < p.prices.length; return { id, kind: 'power', name: p.name, level: n, max: p.prices.length, price: more ? p.prices[n] : null, label: p.label, from: p.text(p.now(n)), to: more ? p.text(p.now(n + 1)) : '' }; });
  }
  relicOffers() { const K = this.G.perks; return [...K.owned].map(id => { const n = K.level(id), up = PERKS[id].up[n - 1]; return { id, kind: 'relic', name: PERKS[id].name, color: PERKS[id].color, level: n, max: PERKS[id].up.length + 1, price: up ? RELIC_PRICES[n - 1] : null, says: up ? up.says : 'At full strength' }; }); }
  offer(id) { return id === 'sword' ? this.swordOffer() : [...this.powerOffers(), ...this.relicOffers()].find(o => o.id === id); }

  buy(id) {
    const o = this.offer(id); if (!o || o.price === null || o.price > this.gold) return false; const { G } = this; this.gold -= o.price; this.spent += o.price;
    if (o.kind === 'sword') this.sword++; else if (o.kind === 'relic') G.perks.strengthen(id); else { this.levels[id]++; if (id === 'wind') this.winds++; }
    this.apply(); if (id === 'vitality') G.player.hp = G.player.maxHp; G.events.emit('bought', id, o); return true;
  }

  // A killing blow. True if Second Wind turned it aside.
  rise() {
    if (!this.levels.wind) return false; this.levels.wind = 0; const { G } = this, p = G.player; p.hp = p.maxHp * 0.5; p.lastHurt = G.time + 1.6; G.scale = 0.15; G.hitstop(0.12);
    G.fx.shockwave(p.x, p.y, p.z, 7, [1, 0.72, 0.3]); G.audio.play('shock', { gain: 1, priority: true }); G.audio.play('best', { ui: true, gain: 0.5, vary: 0 }); G.cam.shake(0.6); G.perks.area(p.x, p.y, p.z, 7, 80, 0.5, 13); G.events.emit('rise'); return true;
  }
}
