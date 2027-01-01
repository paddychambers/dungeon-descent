// Menus, settings, high scores, end of run, and the button layout editor.
import { ICONS, PERK_ICONS, POWER_ICONS, COIN } from './icons.js';
import { BUTTONS, placed } from '../config/controls.js';
import { WEAPONS, RARITY } from '../config/weapons.js';
import { PERKS } from '../config/perks.js';
import { VERSION } from '../config/version.js';
import { clamp } from '../core/math.js';

const fmt = n => Math.round(n).toLocaleString('en-US');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const gunName = g => { const w = WEAPONS[g.id], r = RARITY[g.rarity]; return w ? (r && r.name ? r.name + ' ' : '') + w.name : 'Unknown'; };

// The sword as it looks at a level: longer from level 3, lit in the level's colour.
const swordArt = level => { const t = level > 2 ? 312 : 276; return `<svg viewBox="0 0 320 44" aria-hidden="true"><path class="steel" d="M62 15.500H${t - 26}L${t} 22 ${t - 26} 28.500H62z"/><path class="fuller" d="M66 22H${t - 44}"/><path class="brass" d="M54 4h7c1.500 0 2.500 1 2.500 2.500v31c0 1.500-1 2.500-2.500 2.500h-7c2-5.500 3-11.500 3-18s-1-12.500-3-18zM6 22a7.500 7.500 0 1 1 15 0 7.500 7.500 0 0 1-15 0z"/><path class="grip" d="M20 17.500h36v9H20z"/><path class="wrap" d="M26 17.500l4 9M34 17.500l4 9M42 17.500l4 9M50 17.500l4 9"/></svg>`; };

export class Screens {
  constructor(G) {
    this.G = G; this.el = document.getElementById('screen'); this.editor = document.getElementById('editor'); this.back = null; this.lastEntry = null; this.offline = 'wait';
    this.el.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; G.audio.unlock(); G.audio.play('tap', { ui: true, gain: 0.7 }); this[b.dataset.do]?.(b); });
    this.el.addEventListener('input', e => { const k = e.target.dataset.range; if (!k) return; G.settings[k] = +e.target.value; e.target.closest('.set').querySelector('output').textContent = this.rangeText(k); G.applySettings(); });
    this.el.addEventListener('change', () => G.persist());
  }
  open(html, solid) { this.el.innerHTML = html; this.el.className = 'open' + (solid ? ' solid' : ''); }
  close() { this.el.className = ''; this.el.innerHTML = ''; this.name = ''; }

  // --- main -------------------------------------------------------------------
  main() {
    const G = this.G, b = G.save.best.horde; this.name = 'main'; this.back = 'main'; this.lastEntry = null;
    this.open(`<h1>Dungeon <br>Descent</h1><p class="sub">The dead have found the cloister. Hold it for as long as you can.</p>
      <div class="menu">${b.score ? `<p class="goal">Your best: <b>${fmt(b.score)}</b>, round <b>${b.round}</b></p>` : ''}
      <button class="go" data-do="play">${b.score ? 'Play Horde' : 'Enter the cloister'}</button><div class="pair"><button data-do="scores">High scores</button><button data-do="settings">Settings</button></div>
      <button data-do="how">How to play</button><p class="note" id="offline"></p></div>`); this.showOffline(); G.settleUpdate?.();
  }
  showOffline(state) { if (state) this.offline = state; const n = document.getElementById('offline'); if (!n) return; const m = { wait: ['Saving the game for offline play…', ''], ready: [`Ready to play offline · v${VERSION}`, 'ok'], none: [`Offline play is not available here · v${VERSION}`, ''], getting: ['Getting the new version…', ''], update: ['Switching to the new version…', ''] }[this.offline]; n.className = 'note ' + m[1]; n.textContent = m[0]; }
  play() { this.G.start('horde'); }

  // --- pause ------------------------------------------------------------------
  pause() {
    const G = this.G, m = G.mode, best = G.save.best.horde.score, owned = [...G.perks.owned]; this.name = 'pause'; this.back = 'pause';
    this.open(`<h2>Paused</h2><p class="sub">Round ${m.round || 1}. Score ${fmt(m.score)}.${best > m.score ? ` ${fmt(best - m.score)} more to beat your best.` : ''}</p>${owned.length ? `<div class="perklist">${owned.map(k => `<div style="color:${PERKS[k].color}">${PERK_ICONS[k]}<p><b style="color:${PERKS[k].color}">${PERKS[k].name}${G.perks.level(k) > 1 ? ', level ' + G.perks.level(k) : ''}</b>${PERKS[k].desc}</p></div>`).join('')}</div>` : ''}
      <div class="menu"><button class="go" data-do="resume">Resume</button>${m.phase === 'breather' && m.round > 0 ? '<button data-do="openShop">Open the shop</button>' : ''}<div class="pair"><button data-do="settings">Settings</button><button data-do="muteToggle">${G.settings.muted ? 'Sound on' : 'Mute'}</button></div><button data-do="endRun">End run and save score</button></div>`, true);
  }
  resume() { this.G.resume(); }
  muteToggle(b) { this.G.toggleMute(); b.textContent = this.G.settings.muted ? 'Sound on' : 'Mute'; }
  endRun() { this.G.finish(); }

  openShop() { this.G.resume(); this.G.openShop(); }

  // --- shop ---------------------------------------------------------------------
  shop() {
    const r = this.G.mode.round; this.name = 'shop'; this.back = 'shop'; this.shopAt = performance.now();
    this.open(`<div class="shop"><div class="stall"><div class="head"><h2>Shop</h2><div class="purse">${COIN}<b id="wallet"></b></div></div><p class="note">Round ${r} survived. Upgrades last for this run.</p><div id="blade"></div></div><div class="scroll" id="wares"></div><div class="menu"><button class="go" data-do="leave">Continue to round ${r + 1}</button></div></div>`, true); this.stock(); this.el.firstElementChild.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }
  stock(just) {
    const S = this.G.shop, o = S.swordOffer(), tint = `rgb(${S.color.map(v => Math.round(255 * Math.min(1, v) ** 0.45)).join(' ')})`, steel = `rgb(${S.color.map((v, i) => Math.round(0.45 * 255 * Math.min(1, v) ** 0.45 + 0.55 * [207, 214, 216][i])).join(' ')})`, glow = S.blade(S.sword).glow, pips = (n, max) => `<i class="pips">${'<u class="on"></u>'.repeat(n)}${'<u></u>'.repeat(max - n)}</i>`;
    const price = q => q.price === null ? `<span class="price full">${q.id === 'wind' ? 'Ready' : 'Full'}</span>` : `<span class="price${q.price > S.gold ? ' poor' : ''}">${COIN}${q.price}</span>`;
    const ware = (q, icon) => `<button class="ware${q.id === just ? ' just' : ''}" data-do="buy" data-k="${q.id}"${q.price === null ? ' disabled' : ''}><span class="icon"${q.color ? ` style="color:${q.color}"` : ''}>${icon}</span><span class="what"><b>${q.name}</b>${pips(q.level, q.max)}<small>${q.label ? `${q.label} ${q.from}${q.to ? ` <em>to ${q.to}</em>` : ''}` : q.says}</small></span>${price(q)}</button>`;
    document.getElementById('wallet').textContent = S.gold; const relics = S.relicOffers(), box = document.getElementById('wares'), top = box.scrollTop;
    document.getElementById('blade').innerHTML = `<div class="blade${just === 'sword' ? ' just' : ''}" style="--tint:${tint};--steel:${steel};--glow:${(glow * 5).toFixed(1)}px">${swordArt(S.sword)}<div class="title"><b>${o.name}</b><span>Level ${o.level} of ${o.max}</span></div>${pips(o.level, o.max)}<p>${o.price === null ? o.says : `Next: ${o.next !== o.name ? `<b>${o.next}</b>. ` : ''}${o.says}`}</p>${o.price === null ? '' : `<button class="forge" data-do="buy" data-k="sword">Upgrade sword ${price(o)}</button>`}</div>`;
    box.innerHTML = `<h3>Powers</h3>${S.powerOffers().map(q => ware(q, POWER_ICONS[q.id])).join('')}${relics.length ? `<h3>Relic powers</h3>${relics.map(q => ware(q, PERK_ICONS[q.id])).join('')}` : ''}`; box.scrollTop = top;
  }
  buy(b) {
    const { G } = this, A = G.audio, id = b.dataset.k; if (performance.now() - this.shopAt < 350) return;   // a thumb still fighting can't spend
    if (!G.shop.buy(id)) { A.play('deny', { ui: true, gain: 0.7 }); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 90, iterations: 2 }); return; }
    A.play('coin', { ui: true, gain: 0.5 }); A.play(id === 'sword' ? 'anvil' : 'chime', { ui: true, gain: id === 'sword' ? 0.8 : 0.5, vary: 0, rate: 0.9 + G.shop.sword * 0.03 }); this.stock(id);
  }
  leave() { this.G.closeShop(); }

  // --- end of run ---------------------------------------------------------------
  over(entry, res) {
    const p = res.previousBest, acc = entry.shots ? Math.round(entry.hits / entry.shots * 100) : 0; this.name = 'over'; this.back = 'over'; this.lastEntry = entry; let near; const gap = p.score - entry.score, up = this.G.save.scores.horde[res.rank - 2];
    if (res.isBest) near = p.score ? `You beat your old best by ${fmt(entry.score - p.score)}.` : 'Your first mark on the wall. Now beat it.'; else if (entry.round === p.round - 1 || (entry.round === p.round && gap > 0)) near = `So close: ${fmt(gap)} short of your best.`; else near = `${fmt(gap)} short of your best, set on round ${p.round}.`; if (!res.isBest && res.rank > 1 && up) near += ` That ranks number ${res.rank}.`;
    this.over.args = [entry, res]; this.open(`<h2>${entry.round < 1 ? 'The dark takes you' : `You fell on round ${entry.round}`}</h2><p class="cause">${esc(entry.cause)}</p><div class="final" id="final">0</div>${res.isBest ? '<div class="best">New best!</div>' : ''}
      <div class="stats"><div><b>${entry.kills}</b><span>Kills</span></div><div><b>${entry.headshots}</b><span>Headshots</span></div><div><b>${entry.combo}</b><span>Best streak</span></div><div><b>${clock(entry.time)}</b><span>Time</span></div><div><b>${acc}%</b><span>Accuracy</span></div><div><b>${entry.perks.length} of ${Object.keys(PERKS).length}</b><span>Perks found</span></div></div><p class="near">${near}</p>
      <div class="menu"><button class="go" data-do="play">Run again</button><div class="pair"><button data-do="scores">High scores</button><button data-do="toMain">Main menu</button></div></div>`, true);
    const el = document.getElementById('final'), t0 = performance.now(); const tick = t => { if (!el.isConnected) return; const u = clamp((t - t0) / 700, 0, 1); el.textContent = fmt(entry.score * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); if (res.isBest) this.G.audio.play('best', { ui: true, gain: 0.7, vary: 0 });
  }
  toMain() { this.G.toMenu(); }

  // --- high scores ----------------------------------------------------------------
  scores() {
    const list = this.G.save.scores.horde; this.name = 'scores';
    this.open(`<div class="head"><h2>High scores</h2><button data-do="goBack">Back</button></div><div class="scroll">${list.length ? `<ol class="scores">${list.map((e, i) => `<li class="${e === this.lastEntry ? 'new' : ''}"><span class="r">${i + 1}</span><span class="v">${fmt(e.score)}</span><span class="w">Round ${e.round}</span><span class="d">${e.kills} kills, best streak ${e.combo}, ${clock(e.time)}. ${esc((e.loadout || []).map(gunName).join(' and '))}${e.sword > 1 ? `, sword level ${e.sword}` : ''}. ${esc(e.cause)}, ${new Date(e.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(e.date).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}.</span></li>`).join('')}</ol>` : '<p class="empty">No runs yet. Survive a round or two and your score will be carved here.</p>'}</div>`, true);
  }
  goBack() { this.G.persist(); if (this.back === 'over') this.over(...this.over.args); else this[this.back](); }

  how() {
    this.name = 'how'; const li = (b, t) => `<li><b>${b}</b>${t}</li>`;
    this.open(`<div class="head"><h2>How to play</h2><button data-do="goBack">Back</button></div><div class="scroll"><ul class="how">${li('Move', 'Drag on the left. Push all the way forward to sprint.')}${li('Aim and fire', 'Drag on the right. You fire automatically when an enemy is in your sights. Prefer a trigger? Turn on manual fire in Settings.')}${li('Aim high', 'Headshots do far more damage and earn more points.')}${li('Your sword', 'Double tap anywhere, even while running. It hits everything in front of you and never runs out.')}${li('Keep moving', 'Shamblers are slow, runners are not. Lead the pack in circles around the pillars.')}${li('Collect gold', 'The undead drop it, and sword kills drop more. Run over it before it fades. After each round the shop opens: upgrade your sword and your powers.')}${li('Spend points', 'Points are for the cloister: buy guns and ammo from the walls, raise the crypt gates, and try your luck at the Mystery Chest.')}${li('Find relics', 'Violet urns hum when you are near. Smash one to claim a perk. Five are hidden each run, in different places.')}${li('Heal', 'Avoid damage for a few seconds and your health returns.')}${li('With a keyboard', 'WASD to move, mouse to aim, click to fire, R reload, Q swap, F blade, Space jump, E use, Esc pause, M mute.')}</ul></div>`, true);
  }

  // --- settings ---------------------------------------------------------------------
  rangeText(k) { const v = this.G.settings[k]; return k === 'volume' ? Math.round(v * 100) + '%' : v.toFixed(2); }
  settings() {
    const S = this.G.settings; this.name = 'settings'; const range = (k, l, a, b, st) => `<div class="set"><div class="row"><label for="r-${k}">${l}</label><output>${this.rangeText(k)}</output></div><input id="r-${k}" type="range" data-range="${k}" min="${a}" max="${b}" step="${st}" value="${S[k]}"></div>`; const sw = (k, l, d = '') => `<div class="set"><div class="row"><span class="l">${l}${d ? `<small>${d}</small>` : ''}</span><button class="sw" role="switch" aria-label="${l}" aria-checked="${!!S[k]}" data-do="flip" data-k="${k}"></button></div></div>`; const seg = (k, l, opts, d = '') => `<div class="set"><span class="l">${l}${d ? `<small>${d}</small>` : ''}</span><div class="seg">${opts.map(([v, t]) => `<button data-do="choose" data-k="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join('')}</div></div>`;
    this.open(`<div class="head"><h2>Settings</h2><button data-do="goBack">Done</button></div><div class="scroll">${range('sensitivity', 'Aim sensitivity', 0.3, 2.5, 0.05)}${seg('assist', 'Aim assist', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${sw('doubleTap', 'Double tap for sword', 'Two quick taps anywhere swing your blade, even on the move.')}${sw('manualFire', 'Manual fire', 'Adds a fire button. Off means you fire automatically.')}${sw('invertY', 'Invert vertical aim')}<div class="set"><div class="row"><span class="l">Buttons<small>Drag them where your thumb rests.</small></span><button data-do="edit">Move and resize</button></div></div>
      ${range('volume', 'Volume', 0, 1, 0.05)}${sw('muted', 'Mute')}${sw('playInSilentMode', 'Play sound in silent mode', 'Ignores the silent switch on your iPhone.')}
      ${seg('quality', 'Graphics', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${sw('autoQuality', 'Lower graphics if the game slows down')}${sw('shakeOn', 'Screen shake')}${sw('damageNumbers', 'Damage numbers')}${sw('showFps', 'Show frame rate')}</div>`, true);
  }
  flip(b) { const S = this.G.settings, k = b.dataset.k; S[k] = !S[k]; if (k === 'shakeOn') S.shake = S[k] ? 1 : 0; b.setAttribute('aria-checked', S[k]); this.G.applySettings(); this.G.persist(); }
  choose(b) { const S = this.G.settings; S[b.dataset.k] = b.dataset.v; for (const o of b.parentElement.children) o.setAttribute('aria-pressed', o === b); this.G.applySettings(); this.G.persist(); }

  // Turning the phone while moving buttons keeps the changes and shows the other layout.
  rotated() { if (!this.editor.hidden) { this.keep(); this.edit(); } }

  // --- layout editor -------------------------------------------------------------------
  edit() {
    const G = this.G, I = G.input, ed = this.editor, wide = ed.parentElement.clientWidth > ed.parentElement.clientHeight, key = wide ? 'layoutWide' : 'layout', L = JSON.parse(JSON.stringify(G.settings[key])); this.keep = () => { G.settings[key] = L; G.persist(); }; this.el.className = ''; ed.hidden = false;
    ed.innerHTML = `<div class="bar"><p>Drag a button to move it. Tap one, then use the slider to resize it.</p><input type="range" min="22" max="60" step="1" value="35" aria-label="Button size"><div class="pair"><button data-e="reset">Reset</button><button class="go" data-e="save" style="font-size:22px;padding:17px">Save</button></div></div>`; const slider = ed.querySelector('input'); let sel = null, drag = null; const items = {}, w = ed.clientWidth, h = ed.clientHeight, sf = I.safe;
    const val = id => { const { x, y, r } = placed(BUTTONS[id], { [key]: L }, wide); return { x, y, r }; }; const put = id => { const v = val(id), d = items[id], x = clamp(w - sf.r - v.x, v.r, w - v.r), y = clamp(h - sf.b - v.y, v.r, h - v.r); Object.assign(d.style, { left: x - v.r + 'px', top: y - v.r + 'px', width: v.r * 2 + 'px', height: v.r * 2 + 'px' }); };
    for (const b of Object.values(BUTTONS)) { if (b.manualOnly && !G.settings.manualFire) continue; const d = document.createElement('div'); d.className = 'act'; d.innerHTML = ICONS[b.id] + `<span>${b.label}</span>`; ed.append(d); items[b.id] = d; put(b.id); d.addEventListener('pointerdown', e => { e.preventDefault(); d.setPointerCapture(e.pointerId); for (const o of Object.values(items)) o.classList.remove('sel'); d.classList.add('sel'); sel = b.id; slider.value = val(b.id).r; drag = { id: b.id, x: e.clientX, y: e.clientY, v: val(b.id) }; }); d.addEventListener('pointermove', e => { if (!drag || drag.id !== b.id) return; const v = drag.v; L[b.id] = { r: v.r, x: clamp(v.x - (e.clientX - drag.x), v.r - sf.r, w - v.r), y: clamp(v.y - (e.clientY - drag.y), v.r - sf.b, h * 0.62) }; put(b.id); }); const end = () => { drag = null; }; d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end); }
    slider.oninput = () => { if (!sel) return; L[sel] = { ...val(sel), r: +slider.value }; put(sel); };
    ed.onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; if (b.dataset.e === 'reset') { for (const k in L) delete L[k]; for (const id in items) put(id); return; } this.keep(); G.hud.layout(); ed.hidden = true; ed.innerHTML = ''; ed.onclick = null; this.settings(); };
  }
}
