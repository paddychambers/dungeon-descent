// In-game overlay. Only touches the DOM when a value changes; anything that
// moves every frame uses transforms and opacity.
import { ICONS, PERK_ICONS, COIN } from './icons.js';
import { RARITY } from '../config/weapons.js';
import { clamp01, damp, wrapAngle } from '../core/math.js';

const $ = id => document.getElementById(id);
const FOE = '<svg class="foe" viewBox="0 0 22 12"><path d="M11 0l11 12-11-4L0 12z"/></svg>', HIT = '<svg class="hit" viewBox="0 0 130 34"><path d="M6 30Q65 -8 124 30"/></svg>';

export class HUD {
  constructor(G) {
    this.G = G; this.el = {}; for (const id of ['hud', 'points', 'score-n', 'score-bar', 'health', 'gold', 'gold-i', 'gold-n', 'perks', 'round', 'round-n', 'round-sub', 'combo', 'pause-btn', 'cross', 'marker', 'reload', 'ring', 'gains', 'ammo', 'gun-name', 'mag', 'spare', 'prompt', 'banner', 'perk-card', 'toast', 'stick', 'buttons', 'hint-move', 'hint-aim', 'fps', 'hurt']) this.el[id] = $(id);
    this.ticks = [...this.el.cross.querySelectorAll(':scope > i')]; this.hpB = this.el.health.querySelector('b'); this.hpS = this.el.health.querySelector('s'); this.scoreB = this.el['score-bar'].querySelector('b'); this.comboT = this.el.combo.querySelector('span'); this.comboB = this.el.combo.querySelector('b'); this.knob = this.el.stick.querySelector('i');
    this.el['gold-i'].innerHTML = COIN; this.el.ring.innerHTML = FOE.repeat(6) + HIT.repeat(3); this.foes = [...this.el.ring.querySelectorAll('.foe')]; this.hits = [...this.el.ring.querySelectorAll('.hit')].map(el => ({ el, t: 0, x: 0, z: 0 })); this.hitN = 0;
    for (let i = 0; i < 5; i++) this.el.gains.append(document.createElement('span')); this.gains = [...this.el.gains.children].map(el => ({ el, t: 9 })); this.gainN = 0; this.cache = {}; this.btn = {}; this.anims = {}; this.reset(); this.listen();
  }

  set(key, val, fn) { if (this.cache[key] !== val) { this.cache[key] = val; fn(val); } }

  reset() { this.cache = {}; this.shown = 0; this.mark = { t: 9, kind: 0 }; this.hpLag = 1; this.cp = 0; this.moved = 0; this.turned = 0; this.el.perks.innerHTML = ''; this.el.combo.style.opacity = 0; this.low = 0; for (const g of this.gains) { g.t = 9; g.el.style.opacity = 0; } for (const h of this.hits) h.t = 0; for (const k in this.anims) this.anims[k].cancel(); this.el['hint-move'].classList.remove('show'); this.el['hint-aim'].classList.remove('show'); }

  anim(id, frames, opts) { this.anims[id]?.cancel(); return (this.anims[id] = this.el[id].animate(frames, opts)); }

  listen() {
    const E = this.G.events;
    E.on('damage', (e, a, i) => { const k = e.hp <= 0 ? 2 : i.head ? 1 : 0; if (i.kind === 'perk' && k < 2) return; if (this.mark.t > 0.05 || k >= this.mark.kind) { this.mark.t = 0; this.mark.kind = k; this.mark.head = i.head; } if (!i.fresh && !i.head) return; const A = this.G.audio; if (i.head) A.play('headshot', { ui: true, gain: k === 2 ? 0.75 : 0.5, gap: 0.04, vary: 0.03, priority: true }); else A.play('hit', { ui: true, gain: 0.42, gap: 0.03, vary: 0.09 }); });
    E.on('kill', (e, i) => { const A = this.G.audio; A.play('kill', { ui: true, gain: 0.62, gap: 0.04, vary: 0.07 }); A.play('gore', { x: e.x, z: e.z, gain: 0.5, gap: 0.05, near: 5 }); });
    E.on('hurt', (a, from) => { if (!from) return; const h = this.hits[this.hitN = (this.hitN + 1) % this.hits.length]; h.t = 1; h.x = from.x; h.z = from.z; });
    E.on('points', (n, label) => { if (n >= 50 || label) { const g = this.gains[this.gainN = (this.gainN + 1) % this.gains.length]; g.t = 0; g.el.innerHTML = `+${n}${label ? `<em>${label}</em>` : ''}`; } this.pop = 1; });
    E.on('combo', n => { if (n >= 3) { this.G.audio.play('chime', { ui: true, gain: 0.3, rate: 0.75 * 2 ** (Math.min(n, 22) / 12), vary: 0 }); } });
    E.on('round', (r, relic) => { this.banner(String(r), relic ? `A relic urn hums somewhere in the ${relic.region === 'nave' ? 'cloister' : 'crypt'}` : '', false); });
    E.on('roundClear', (r, clean) => this.banner(`Round ${r} survived`, r <= 2 && this.G.guns.slots.length < 2 ? 'Spend your points. A shotgun hangs beside the crypt gate' : clean ? 'Untouched bonus' : 'Catch your breath', true));
    E.on('perk', p => this.perk(p)); E.on('swing', () => this.learn('sword')); E.on('coin', () => { this.learn('gold'); this.shine = 1; }); E.on('rise', () => this.toast('Second Wind. Back on your feet!', 'var(--gold)')); E.on('gate', () => this.toast('The crypt lies open'));
    E.on('dry', () => this.toast('Out of ammo. Buy more or use your blade')); E.on('cantAfford', () => this.anim('prompt', [{ transform: 'translateX(calc(-50% - 7px))' }, { transform: 'translateX(calc(-50% + 7px))' }, { transform: 'translateX(-50%)' }], { duration: 90, iterations: 2 }));
    E.on('best', () => { this.toast('New best score!', 'var(--witch)'); this.G.audio.play('best', { ui: true, gain: 0.5, vary: 0 }); });
  }

  banner(big, small, calm) { if (this.anims['perk-card']?.playState === 'running') return; const b = this.el.banner; b.classList.toggle('calm', calm); b.children[0].textContent = big; b.children[1].textContent = small; this.anim('banner', [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)', offset: 0.09, easing: 'linear' }, { opacity: 1, transform: 'scale(.97)', offset: 0.78 }, { opacity: 0, transform: 'scale(.9) translateY(-34px)' }], { duration: calm ? 2600 : small ? 3300 : 2300, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
  // One-time tips: shown until the player has done the thing once.
  learn(k) { const s = this.G.save.seen; if (!s[k]) { s[k] = true; this.G.persist(); } }
  toast(text, color = 'var(--relic)') { const t = this.el.toast; t.textContent = text; t.style.color = color; this.anim('toast', [{ opacity: 0, transform: 'translate(-50%, 8px)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.08 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.85 }, { opacity: 0, transform: 'translate(-50%, -6px)' }], { duration: 3000 }); }
  perk(p) { const c = this.el['perk-card']; c.style.color = p.color; c.querySelector('.icon').innerHTML = PERK_ICONS[p.id]; c.querySelector('.name').textContent = p.name; c.querySelector('.desc').textContent = p.desc; this.anims.banner?.cancel(); this.anim('perk-card', [{ opacity: 0, transform: 'translate(-50%, 24px) scale(.9)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.05 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.92 }, { opacity: 0, transform: 'translate(-50%, -16px) scale(.98)' }], { duration: 5200, easing: 'ease-out' }); this.G.audio.play('relic', { ui: true, gain: 0.8, vary: 0 }); const d = document.createElement('div'); d.style.color = p.color; d.innerHTML = PERK_ICONS[p.id]; this.el.perks.append(d); d.animate([{ transform: 'scale(2.4)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'ease-out' }); }

  layout() {
    const I = this.G.input, rects = I.layout(), box = this.el.buttons; box.innerHTML = ''; this.btn = {}; let top = 1e9; for (const r of rects) { const d = document.createElement('div'); d.className = 'act'; d.dataset.id = r.id; Object.assign(d.style, { left: r.x - r.r + 'px', top: r.y - r.r + 'px', width: r.r * 2 + 'px', height: r.r * 2 + 'px' }); d.innerHTML = ICONS[r.id]; box.append(d); this.btn[r.id] = d; if (r.x > I.w * 0.6) top = Math.min(top, r.y - r.r); }
    const cy = I.h * (0.5 - this.G.cam.shift); this.cx = I.w / 2; this.cy = cy; for (const id of ['cross', 'ring', 'gains']) this.el[id].style.transform = `translate(${I.w / 2}px, ${cy}px)`; this.ringR = Math.min(I.w * 0.36, I.h * 0.36, 150); this.el.ammo.style.bottom = Math.min(I.h * 0.55, I.h - top + 14) + 'px'; if (I.w > I.h) this.el.ammo.style.bottom = 'auto';   // the stylesheet puts it by the pause button, clear of both thumbs
    I.extra = [{ id: 'pause', on: true }, { id: 'interact', on: false }]; const p = this.el['pause-btn'].getBoundingClientRect(); Object.assign(I.extra[0], { x0: p.left - 10, x1: p.right + 14, y0: p.top - 14, y1: p.bottom + 12 }); this.promptArea(); this.el.hud.classList.toggle('mouse', I.device === 'mouse');
  }
  promptArea() { const q = this.el.prompt.getBoundingClientRect(), a = this.G.input.extra[1]; if (a && q.width) Object.assign(a, { x0: q.left - 8, x1: q.right + 8, y0: q.top - 8, y1: q.bottom + 8 }); }

  update(dt) {
    const { G, el } = this, m = G.mode, p = G.player, guns = G.guns, s = guns.slot, I = G.input;
    this.shown = Math.abs(m.points - this.shown) < 2 ? m.points : damp(this.shown, m.points, 16, dt); this.set('pts', Math.round(this.shown), v => { el.points.textContent = v; }); this.pop = damp(this.pop || 0, 0, 12, dt); this.set('pop', Math.round(this.pop * 20), v => { el.points.style.transform = `scale(${1 + v * 0.007})`; });
    const best = G.save.best.horde.score, sc = m.score; this.set('score', sc, v => { el['score-n'].textContent = v; const k = best ? clamp01(v / best) : 0; this.scoreB.style.transform = `scaleX(${k})`; el['score-bar'].classList.toggle('beat', best > 0 && v > best); }); if (best > 0 && sc > best && !this.cache.best) { this.cache.best = true; G.events.emit('best'); }
    this.shine = damp(this.shine || 0, 0, 10, dt); this.set('gold', G.shop.gold, v => { el['gold-n'].textContent = v; }); this.set('shine', Math.round(this.shine * 12), v => { el.gold.style.transform = `scale(${1 + v * 0.015})`; }); this.set('mhp', p.maxHp, v => { el.health.style.width = 116 + (v - 100) * 0.2 + 'px'; });
    const hp = p.hp / p.maxHp; this.hpLag = Math.max(hp, damp(this.hpLag, hp, 4, dt)); this.set('hp', Math.round(hp * 100), v => { this.hpB.style.transform = `scaleX(${v / 100})`; el.health.classList.toggle('low', v < 35); }); this.set('hpl', Math.round(this.hpLag * 100), v => { this.hpS.style.transform = `scaleX(${v / 100})`; });
    this.set('rnd', m.round || '', v => { el['round-n'].textContent = v; }); this.set('sub', m.phase === 'wave' ? `${m.remaining} left` : m.round ? `Next round in ${Math.max(1, Math.ceil(m.t))}` : 'They are coming', v => { el['round-sub'].textContent = v; }); this.set('calm', m.phase !== 'wave', v => el.round.classList.toggle('calm', v));
    this.set('cmb', m.combo, v => { el.combo.style.opacity = v > 1 ? 1 : 0; if (v > 1) { this.comboT.textContent = `${v} streak`; this.anim('combo', [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 160 }); } }); if (m.combo > 1) this.comboB.style.transform = `scaleX(${clamp01(m.comboT / 3.2)})`;
    this.set('gun', s.id + s.rarity, () => { const r = RARITY[s.rarity]; el['gun-name'].textContent = (r.name ? r.name + ' ' : '') + s.def.name; el['gun-name'].style.color = r.glow ? r.color : ''; }); this.set('mag', s.mag, v => { el.mag.textContent = v; el.mag.classList.toggle('low', v <= s.def.mag * 0.25); }); this.set('spr', s.spare, v => { el.spare.textContent = v; });
    if (this.btn.swap) this.set('swp', guns.slots.length > 1, v => { this.btn.swap.style.opacity = v ? 1 : 0.35; }); if (this.btn.reload) this.set('rl', s.mag <= s.def.mag * 0.25 && s.spare > 0 && !guns.reloading, v => this.btn.reload.classList.toggle('call', v)); for (const id in this.btn) this.set('d' + id, I.held.has(id), v => this.btn[id].classList.toggle('down', v));

    // Crosshair and hit marker.
    const gap = Math.round((6 + (s.def.pellets > 1 ? 15 : s.def.spread * 6 + guns.bloom * 5) + Math.min(10, p.speed * 1.1) * (s.def.pellets > 1 ? 0.3 : 1) + (p.grounded ? 0 : 6)) * 2) / 2; this.gap = damp(this.gap || gap, gap, 24, dt); this.set('gap', Math.round(this.gap * 2), v => { const g = v / 2 + 4.5, t = this.ticks; t[0].style.transform = `translateX(${-g}px)`; t[1].style.transform = `translateX(${g}px)`; t[2].style.transform = `translateY(${-g}px)`; t[3].style.transform = `translateY(${g}px)`; });
    const rp = guns.reloadProgress; this.set('rp', Math.round(rp * 50), v => { el.reload.style.opacity = v ? 0.9 : 0; el.reload.lastElementChild.style.strokeDasharray = `${v * 2} 100`; });
    this.set('on', guns.onHead ? 2 : guns.on || guns.trigger ? 1 : 0, v => { el.cross.className = v === 2 ? 'head' : v ? 'on' : ''; }); const k = this.mark; k.t += dt; const life = k.kind === 2 ? 0.34 : 0.19, a = clamp01(1 - (k.t - life * 0.4) / (life * 0.6)); if (a > 0 || this.cache.mk) { this.cache.mk = a > 0; el.marker.style.opacity = a; const z = (k.kind === 2 ? 1.3 : k.kind === 1 ? 1.12 : 0.85) * (1 + 0.55 * Math.exp(-k.t * 26)); el.marker.style.transform = `scale(${z.toFixed(3)})`; this.set('mkc', k.kind === 2 ? '#ff4a2e' : k.kind === 1 ? '#ffae3d' : '#fff', v => { el.marker.style.color = v; }); }

    // Threat ring: who is close but off screen, and where that hit came from.
    let n = 0; const yaw = G.cam.yaw, half = Math.atan(Math.tan(G.camera.fov * 0.00873) * G.camera.aspect) * 0.92; for (const e of G.enemies.list) { if (n >= this.foes.length || !e.alive || e.near > 7.5 || e.state === 'rise') continue; const r = wrapAngle(yaw - Math.atan2(-(e.x - p.x), -(e.z - p.z))); if (Math.abs(r) < half) continue; const f = this.foes[n++]; f.style.opacity = clamp01(1.25 - e.near / 7.5); f.style.transform = `rotate(${r.toFixed(3)}rad) translateY(${-this.ringR}px)`; f.classList.toggle('hot', e.state === 'windup' || e.near < 2.6); } for (let i = n; i < this.foes.length; i++) if (this.foes[i].style.opacity !== '0') this.foes[i].style.opacity = '0';
    for (const h of this.hits) { if (h.t <= 0) continue; h.t -= dt * 0.9; h.el.style.opacity = clamp01(h.t * 1.6); h.el.style.transform = `rotate(${wrapAngle(yaw - Math.atan2(-(h.x - p.x), -(h.z - p.z))).toFixed(3)}rad) translateY(${-this.ringR * 0.82}px)`; }
    for (let i = 0; i < this.gains.length; i++) { const g = this.gains[i]; if (g.t > 1.1) continue; g.t += dt; const slot = (this.gainN - i + this.gains.length) % this.gains.length; g.y = damp(g.t < 0.03 ? 46 : g.y, 54 + slot * 21, 16, dt); g.el.style.opacity = clamp01((1.1 - g.t) / 0.3); g.el.style.transform = `translateY(${g.y.toFixed(1)}px) scale(${(1 + 0.4 * Math.exp(-g.t * 20)).toFixed(3)})`; }

    // Prompt.
    const u = G.props.current; if (u) { const b = u.blocked && u.blocked(), c = u.price(), txt = u.text() + '|' + (u.sub ? u.sub() : '') + '|' + (b || (c ? `${c} points` : 'Free')) + (I.device === 'mouse' ? ' (E)' : ''); this.set('ptx', txt, v => { const [t, q, r] = v.split('|'), e = el.prompt.children; e[0].textContent = t; e[1].textContent = q; e[2].textContent = r; el.prompt.children[0].style.color = (u.color && u.color()) || ''; requestAnimationFrame(() => this.promptArea()); }); this.set('poor', !b && c > m.points, v => el.prompt.classList.toggle('poor', v)); } this.set('pon', !!u, v => { el.prompt.style.opacity = v ? 1 : 0; if (I.extra[1]) I.extra[1].on = v; });

    // Joystick.
    const st = I.stick; this.set('stk', st.active, v => { el.stick.style.opacity = v ? 1 : 0; }); if (st.active) { el.stick.style.transform = `translate(${st.x}px, ${st.y}px)`; this.knob.style.transform = `translate(${st.kx - st.x}px, ${st.ky - st.y}px)`; }

    // Hurt vignette with a heartbeat at low health.
    const low = p.alive ? clamp01((0.45 - hp) / 0.35) : 1; this.low = damp(this.low, low, 5, dt); this.beat = (this.beat || 0) - dt; if (p.alive && this.low > 0.25 && this.beat < 0) { this.beat = 0.95 - this.low * 0.32; G.audio.play('heart', { ui: true, gain: 0.35 + this.low * 0.5, vary: 0 }); this.thud = 1; } this.thud = damp(this.thud || 0, 0, 5, dt); this.set('hv', Math.round(Math.min(1, this.low * (0.62 + 0.3 * this.thud) + p.hurtFlash * 0.75) * 40), v => { el.hurt.style.opacity = v / 40; }); G.audio.setMuffle(p.alive ? this.low * 0.55 : 0.8);

    if (!G.save.seen.gold && G.coins.list.length && (this.goldTip || 0) < performance.now()) { this.goldTip = performance.now() + 12e3; this.toast('Run over gold to collect it', 'var(--gold)'); }
    else if (!G.save.seen.sword && I.device === 'touch' && G.settings.doubleTap && G.save.seen.tutorial && p.alive && (this.tipAt || 0) < performance.now() && G.enemies.list.some(e => e.alive && e.near < 4)) { this.tipAt = performance.now() + 15e3; this.toast('Double tap to swing your sword', 'var(--bone)'); }

    // First-run hints fade once each thumb has done its job.
    if (!G.save.seen.tutorial && I.device === 'touch') { this.moved += p.speed * dt; this.turned += Math.abs(wrapAngle(yaw - (this.py || yaw))); this.py = yaw; const a1 = this.moved < 5, a2 = this.turned < 1.4; this.set('h1', a1 && m.time > 0.5, v => el['hint-move'].classList.toggle('show', v)); this.set('h2', a2 && m.time > 0.5, v => el['hint-aim'].classList.toggle('show', v)); if (!a1 && !a2) { G.save.seen.tutorial = true; G.persist(); } }
  }
}
