// Things you use or break: gates, weapon racks, the ammo crate, the Mystery
// Chest and relic urns. Prices come from config; points belong to the mode.
import * as THREE from '../../lib/three.min.js';
import { PRICES, CHEST, POINTS } from '../config/economy.js';
import { WEAPONS, RARITY } from '../config/weapons.js';
import { PERKS } from '../config/perks.js';
import { buildGate, buildRack, buildCrate, buildChest, buildGun, buildUrn } from '../engine/models.js';
import { characterMaterial, U } from '../engine/shaders.js';
import { Sculpt } from '../engine/sculpt.js';
import { clamp01, damp, easeOutBack, lerp, pick, rand, shuffle, smooth, weighted } from '../core/math.js';

const FACE = { n: [0, -1, 0], s: [0, 1, Math.PI], w: [-1, 0, Math.PI / 2], e: [1, 0, -Math.PI / 2] }, VIOLET = [0.62, 0.36, 1.0], TEAL = [0.25, 1, 0.75], P4 = [0, 0, 0, 0];

export class Props {
  constructor(G) {
    this.G = G; const { world: W, scene } = G, M = W.map; this.uses = []; this.urns = []; this.relics = []; this.hit = { t: 0, u: null };
    const lit = (mat, x, z) => { W.probe(x, z, P4); mat.uniforms.uAmb.value.set(P4[0] + 0.05, P4[1] + 0.05, P4[2] + 0.06); mat.uniforms.uFx.value.z = P4[3] * 0.6; };
    const place = (o, cell, face, out, y) => { const [cx, cz] = W.center(...cell), f = FACE[face]; o.position.set(cx + f[0] * out, y, cz + f[1] * out); o.rotation.y = f[2]; scene.add(o); return { x: o.position.x, z: o.position.z, fx: f[0], fz: f[1] }; };

    // Gates.
    this.gates = M.doors.map(d => {
      const parts = [d.cells, d.also].map(run => { const w = run.length * W.S, x = (run[0][0] + 0.5) * W.S, z = run[0][1] * W.S + w / 2, m = buildGate(w, 3.4); m.position.set(x, 0, z); m.rotation.y = Math.PI / 2; lit(m.material, x - 1.5, z); scene.add(m); return { m, x, z, col: W.addBox(x - 0.3, 0, z - w / 2, x + 0.3, 3.4, z + w / 2, 'gate') }; }); const g = { id: d.id, parts, open: false, k: 0 };
      for (const c of d.prompts) { const [x, z] = W.center(...c); this.uses.push({ kind: 'gate', x, z, r: 2.5, hidden: () => g.open, text: () => d.label, price: () => PRICES.door, use: () => this.openGate(g) }); } return g;
    });

    // Wall racks: buy the gun once, then ammo for it.
    for (const r of M.racks) {
      const def = WEAPONS[r.weapon], board = buildRack(), p = place(board, r.cell, r.face, 1.07, 1.5); lit(board.material, p.x + p.fx, p.z + p.fz); const show = buildGun(r.weapon, RARITY.common); place(show.group, r.cell, r.face, 1.2, 1.44); show.group.rotation.y += Math.PI / 2; show.group.scale.setScalar(1.34); show.mat.uniforms.uAmb.value.copy(board.material.uniforms.uAmb.value).multiplyScalar(1.5);
      const mine = () => G.guns.slots.find(s => s.id === r.weapon);
      this.uses.push({ kind: 'rack', x: p.x + p.fx * 0.9, z: p.z + p.fz * 0.9, r: 2.0, text: () => (mine() ? `${def.name} ammo` : def.name), sub: () => (mine() ? '' : def.className), price: () => (mine() ? PRICES.rackAmmo[r.weapon] : PRICES.rack[r.weapon]), blocked: () => { const s = mine(); return s && s.spare >= s.def.spare && s.mag >= s.def.mag ? 'Ammo full' : null; },
        use: () => { const s = mine(); if (s) { G.guns.refill(s); G.audio.play('magIn'); } else G.guns.give(r.weapon, 'common'); } });
    }
    for (const c of M.crates) {
      const m = buildCrate(), p = place(m, c.cell, c.face, 1.36, 0); lit(m.material, p.x + p.fx, p.z + p.fz); W.addBox(p.x - 0.36, 0, p.z - 0.54, p.x + 0.36, 0.95, p.z + 0.54, 'crate');
      const s = () => G.guns.slot; this.uses.push({ kind: 'crate', x: p.x + p.fx * 0.8, z: p.z, r: 2.0, text: () => `${s().def.name} ammo`, price: () => Math.round(PRICES.crate[s().id] * PRICES.crateRarity[s().rarity]), blocked: () => (s().spare >= s().def.spare && s().mag >= s().def.mag ? 'Ammo full' : null), use: () => { G.guns.refill(s()); G.audio.play('magIn'); } });
    }

    // Mystery Chest.
    const ch = buildChest(), p = place(ch.group, M.chest.cell, M.chest.face, 0.2, 0); lit(ch.mat, p.x + p.fx, p.z); W.addBox(p.x - 0.45, 0, p.z - 0.8, p.x + 0.45, 0.72, p.z + 0.8, 'chest'); this.chest = { ...p, ...ch, state: 'closed', t: 0, lid: ch.lid, open: 0, result: null, shown: null, tick: 0 }; this.displays = {}; const C = this.chest;
    this.uses.push({ kind: 'chest', x: p.x + p.fx * 1.0, z: p.z + p.fz * 1.0, r: 2.1, hidden: () => C.state === 'spin' || C.state === 'shut', text: () => (C.state === 'offer' ? `Take ${C.name}` : 'Mystery Chest'), sub: () => (C.state === 'offer' ? C.sub : 'What will it give you?'), color: () => (C.state === 'offer' ? C.color : null), price: () => (C.state === 'offer' ? 0 : PRICES.chest), use: () => (C.state === 'offer' ? this.takeChest() : this.spinChest()) });

    // Urns.
    this.urnGeo = [buildUrn(false), buildUrn(true)]; for (const [region, spots] of Object.entries(M.urns)) for (const c of spots) { const [x, z] = W.center(...c), mat = characterMaterial({ rim: 0.8 }); lit(mat, x, z); mat.uniforms.uTint.value.setScalar(rand(0.85, 1.1)); const m = new THREE.Mesh(this.urnGeo[0], mat); m.position.set(x, 0, z); m.rotation.y = rand(6); scene.add(m); this.urns.push({ x, z, region, m, up: true, relic: false, grow: 1 }); }
    const s = new Sculpt(2); s.lathe(0, 0, [[-0.17, 0.0001], [0, 0.12], [0.17, 0.0001]], 6, [1, 1, 1], { glow: 1 }); this.orbGeo = s.build(); W.refreshNav();
  }

  reset() {
    const { G } = this; for (const g of this.gates) { g.open = false; g.k = 0; for (const p of g.parts) { p.col.on = true; p.m.position.y = 0; } } G.world.refreshNav(); const C = this.chest; C.state = 'closed'; C.t = 0; C.open = 0; this.showInChest(null); for (const u of this.urns) this.raise(u, false, true); for (const r of this.relics) G.scene.remove(r.m); this.relics.length = 0;
  }
  regionOpen(id) { return id === 'nave' || this.gates[0].open; }

  openGate(g) { const { G } = this; g.open = true; for (const p of g.parts) p.col.on = false; G.world.refreshNav(); G.audio.play('gate', { x: g.parts[0].x, z: g.parts[0].z, near: 10, priority: true }); G.cam.shake(0.35); G.events.emit('gate', g); }

  // --- chest --------------------------------------------------------------------
  display(id, rarity) { const k = id + rarity; let d = this.displays[k]; if (!d) { d = this.displays[k] = buildGun(id, RARITY[rarity]); d.group.visible = false; d.group.scale.setScalar(1.7); this.G.scene.add(d.group); d.mat.uniforms.uAmb.value.set(0.75, 0.75, 0.75); } return d; }
  showInChest(d) { const C = this.chest; if (C.shown) C.shown.group.visible = false; C.shown = d; if (d) d.group.visible = true; }
  spinChest() { const C = this.chest, { G } = this; C.state = 'spin'; C.t = 0; C.tick = 0; C.beat = 0; let r = weighted(CHEST.table); if (r.type === 'perk' && !G.perks.missing().length) r = CHEST.table[7]; C.result = r; if (r.type === 'perk') { C.perk = PERKS[pick(G.perks.missing())]; C.name = C.perk.name; C.sub = 'Perk'; C.color = C.perk.color; } else { const R = RARITY[r.rarity]; C.name = (R.name ? R.name + ' ' : '') + WEAPONS[r.weapon].name; C.sub = `${r.rarity[0].toUpperCase() + r.rarity.slice(1)} ${WEAPONS[r.weapon].className}${R.mult > 1 ? ` · ${Math.round((R.mult - 1) * 100)}% more damage` : ''}`; C.color = R.color; } G.audio.play('chestOpen', { x: C.x, z: C.z, near: 8 }); }
  takeChest() { const C = this.chest, { G } = this; if (C.result.type === 'perk') G.perks.add(G.perks.has(C.perk.id) ? pick(G.perks.missing()) : C.perk.id); else G.guns.give(C.result.weapon, C.result.rarity); C.state = 'shut'; C.t = 0; this.showInChest(null); }
  updateChest(dt) {
    const C = this.chest, { G } = this; C.t += dt; C.open = damp(C.open, C.state === 'spin' || C.state === 'offer' ? 1 : 0, C.state === 'spin' ? 9 : 5, dt); C.lid.rotation.x = -C.open * 1.75 + (C.state === 'closed' ? 0.012 * Math.sin(G.time * 2.2) ** 8 : 0); const near = Math.hypot(G.player.x - C.x, G.player.z - C.z);
    if (C.state === 'spin') { // Gun silhouettes flick past, slowing towards the result.
      if ((C.tick -= dt) < 0) { const u = clamp01(C.t / CHEST.spinTime); C.tick = lerp(0.07, 0.36, u * u); const ids = Object.keys(WEAPONS); this.showInChest(this.display(ids[C.beat++ % ids.length], 'common')); G.audio.play('chime', { x: C.x, z: C.z, near: 8, gain: 0.5, rate: 0.8 + u * 0.9, vary: 0 }); }
      if (C.t >= CHEST.spinTime) { C.state = 'offer'; C.t = 0; if (C.result.type === 'gun') this.showInChest(this.display(C.result.weapon, C.result.rarity)); else { this.showInChest(null); C.orb = this.orb(C.x, C.z, C.perk.color); } G.audio.play('chestWin', { x: C.x, z: C.z, near: 12, priority: true }); const c = new THREE.Color(C.color); for (let i = 0; i < 24; i++) G.fx.p.add(0, C.x, 0.8, C.z, rand(-1.8, 1.8), rand(2, 5.5), rand(-1.8, 1.8), rand(0.5, 1.1), 0.06, 0.02, c.r, c.g, c.b, 1, { grav: 5, drag: 1 }); } } else if (C.state === 'offer' && C.t > CHEST.holdTime) { C.state = 'shut'; C.t = 0; this.showInChest(null); G.audio.play('deny', { x: C.x, z: C.z, near: 6, gain: 0.5 }); } else if (C.state === 'shut' && C.t > 0.8) { C.state = 'closed'; G.audio.play('wood', { x: C.x, z: C.z, near: 6, gain: 0.6 }); }
    if (C.orb) { if (C.state === 'offer') { C.orb.position.y = 1.45 + 0.06 * Math.sin(G.time * 3); C.orb.rotation.y += dt * 2; } else { G.scene.remove(C.orb); C.orb = null; } }
    if (C.shown) { const g = C.shown.group, rise = C.state === 'spin' ? easeOutBack(clamp01(C.t / 0.5)) : 1; g.position.set(C.x + C.fx * 0.1, 0.65 + 0.8 * rise + 0.05 * Math.sin(G.time * 3), C.z); g.rotation.y = C.state === 'offer' ? G.time * 1.4 : FACE.w[2] + Math.PI / 2; const fade = C.state === 'offer' ? 1 - clamp01((C.t - CHEST.holdTime + 2) / 2) * 0.55 : 1; g.scale.setScalar(1.7 * fade); }
    return C.open > 0.05 && near < 18 ? C.open : 0;
  }

  // --- urns and relics --------------------------------------------------------------
  raise(u, relic, instant) { u.up = true; u.relic = relic; u.grow = instant ? 1 : 0; u.m.visible = true; u.m.geometry = this.urnGeo[relic ? 1 : 0]; u.m.scale.setScalar(instant ? 1 : 0.01); }
  // Hides a new relic, and refills some broken urns so it still has to be found.
  hideRelic(region) {
    const free = shuffle(this.urns.filter(u => !u.relic && (region ? u.region === region : this.regionOpen(u.region)))), p = this.G.player; free.sort((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) > 9 ? 1 : 0) - (Math.hypot(a.x - p.x, a.z - p.z) > 9 ? 1 : 0)); const u = free[0]; if (!u) return null; this.raise(u, true, false);
    for (const q of shuffle(this.urns.filter(q => !q.up)).slice(0, 5)) this.raise(q, false, false); return u;
  }
  orb(x, z, color) { const m = new THREE.Mesh(this.orbGeo, characterMaterial()), c = new THREE.Color(color); m.material.uniforms.uGlowColor.value.copy(c).multiplyScalar(1.4); m.position.set(x, 1, z); this.G.scene.add(m); return m; }
  breakUrn(u, dx = 0, dz = 0) {
    if (!u.up) return; const { G } = this, was = u.relic; u.up = false; u.relic = false; u.m.visible = false; G.fx.urn(u.x, u.z, was); G.audio.play('smash', { x: u.x, z: u.z, near: 5, gain: 0.8 }); G.events.emit('urn', u, was);
    if (was) { const left = G.perks.missing(), id = left.length ? pick(left) : null; this.relics.push({ x: u.x, z: u.z, id, t: 0, m: this.orb(u.x, u.z, id ? PERKS[id].color : '#ffcf6b') }); G.fx.ring(u.x, 0, u.z, 2.6, VIOLET, 0.7); G.audio.play('chestWin', { x: u.x, z: u.z, near: 8 }); }
  }
  rayUrn(ox, oy, oz, dx, dy, dz, max) { const H = this.hit; H.t = max; H.u = null; for (const u of this.urns) { if (!u.up || u.grow < 0.6) continue; const x = u.x - ox, y = 0.33 - oy, z = u.z - oz, t = x * dx + y * dy + z * dz; if (t < 0 || t > H.t) continue; if (x * x + y * y + z * z - t * t < 0.1) { H.t = Math.max(0, t - 0.2); H.u = u; } } return H.u ? H : null; }
  sweepUrns(x, z, r, fx, fz) { for (const u of this.urns) if (u.up && u.grow >= 1) { const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz); if (d < r && (fx === undefined || (dx * fx + dz * fz) / (d || 1) > 0.3)) this.breakUrn(u); } }

  update(dt) {
    const { G } = this, p = G.player; for (const g of this.gates) if (g.open && g.k < 1) { g.k = Math.min(1, g.k + dt / 2.3); for (const q of g.parts) q.m.position.y = 3.25 * smooth(g.k); if (Math.random() < dt * 20) G.fx.dust(g.parts[0].x, 0, g.parts[0].z + rand(-1.6, 1.6), 1); }
    const chest = this.updateChest(dt); let glow = null, gd = 9;
    for (const u of this.urns) { if (!u.up) continue; if (u.grow < 1) { u.grow = Math.min(1, u.grow + dt / 0.7); u.m.scale.setScalar(easeOutBack(u.grow)); } const d = Math.hypot(u.x - p.x, u.z - p.z); if (u.relic) { u.m.material.uniforms.uFx.value.y = 0.6 + 0.5 * Math.sin(G.time * 2.6); if (d < gd) { gd = d; glow = u; } if (d < 14 && (this.humT || 0) < G.time) { this.humT = G.time + 2.3; G.audio.play('relicHum', { x: u.x, z: u.z, gain: 0.5, near: 3, vary: 0 }); } if (d < 12 && Math.random() < dt * 5) G.fx.p.add(0, u.x + rand(-0.2, 0.2), 0.6, u.z + rand(-0.2, 0.2), rand(-0.1, 0.1), rand(0.3, 0.8), rand(-0.1, 0.1), 1.3, 0.035, 0.01, ...VIOLET, 0.9); } if (d < 0.62 && p.y < 0.6 && p.alive) this.breakUrn(u); }
    for (let i = this.relics.length - 1; i >= 0; i--) { const r = this.relics[i], c = r.id ? PERKS[r.id].color : '#ffcf6b'; r.t += dt; r.m.position.y = 0.4 + 0.75 * easeOutBack(clamp01(r.t / 0.5)) + 0.06 * Math.sin(G.time * 3); r.m.rotation.y += dt * 2.4; r.m.scale.setScalar(1.3); const d = Math.hypot(r.x - p.x, r.z - p.z); if (Math.random() < dt * 14) { const k = G.perks.color[r.id] || [1, 0.7, 0.3]; G.fx.p.add(0, r.x + rand(-0.15, 0.15), r.m.position.y, r.z + rand(-0.15, 0.15), 0, rand(0.2, 0.9), 0, 0.8, 0.05, 0.01, ...k, 0.9); } if (d < gd) { gd = d; glow = r; } if (r.t > 0.45 && d < 1.35 && p.alive) { G.scene.remove(r.m); this.relics.splice(i, 1); const left = G.perks.missing(); if (left.length) G.perks.add(r.id && !G.perks.has(r.id) ? r.id : pick(left)); else G.events.emit('relicPoints', POINTS.relic * 2); } }
    // One shared light: the open chest first, otherwise the nearest relic.
    const L = U.uLPos.value[3], K = U.uLCol.value[3]; if (chest) { const C = this.chest; L.set(C.x + C.fx * 0.2, 1.1, C.z, 8); K.set(TEAL[0] * chest * 0.5, TEAL[1] * chest * 0.5, TEAL[2] * chest * 0.5); } else if (glow) { const k = 0.42 + 0.16 * Math.sin(G.time * 2.6); L.set(glow.x, 0.8, glow.z, 3.6); K.set(VIOLET[0] * k, VIOLET[1] * k, VIOLET[2] * k); } else K.set(0, 0, 0);

    // What can be used right now?
    let best = null, bd = 9; if (p.alive) for (const u of this.uses) { if (u.hidden && u.hidden()) continue; const d = Math.hypot(u.x - p.x, u.z - p.z); if (d < u.r && d < bd) { bd = d; best = u; } } this.current = best;
  }

  use() {
    const u = this.current, { G } = this; if (!u) return; if (u.blocked && u.blocked()) { G.audio.play('deny', { ui: true, gain: 0.6 }); return; } const cost = u.price(); if (cost > G.mode.points) { G.audio.play('deny', { ui: true, gain: 0.8 }); G.events.emit('cantAfford'); return; } if (cost) { G.mode.spend(cost); G.audio.play('coin', { ui: true, gain: 0.8 }); } u.use();
  }
}
