import { Game } from './game/game.js';

const boot = document.getElementById('boot'), bar = boot.querySelector('.bar b'), msg = document.getElementById('boot-msg');
const G = new Game();
if (new URLSearchParams(location.search).has('debug')) window.G = G;

(async () => {
  try {
    await Promise.all(['600 40px "Grenze Gotisch"', '500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"'].map(f => document.fonts.load(f))).catch(() => {});
    await G.boot(k => { bar.style.transform = `scaleX(${k})`; });
    boot.style.opacity = 0; setTimeout(() => { boot.hidden = true; }, 500);
  } catch (e) {
    console.error(e); bar.parentElement.hidden = true;
    msg.textContent = /webgl/i.test(String(e)) ? 'This browser could not start 3D graphics. Close other tabs, then reload.' : 'The game could not start. Reload to try again.';
  }
})();

// Offline support. The worker stores every file on the first visit.
(async () => {
  const tell = s => { G.offline = s; if (G.screens) G.screens.showOffline(s); else setTimeout(() => tell(s), 200); };
  if (!('serviceWorker' in navigator)) { tell('none'); return; }
  try {
    const had = !!navigator.serviceWorker.controller; const reg = await navigator.serviceWorker.register('sw.js'); navigator.storage?.persist?.().catch(() => {});
    const waiting = w => { tell('update'); G.applyUpdate = () => w.postMessage('activate'); };
    if (reg.waiting && had) waiting(reg.waiting); else if (reg.active) tell('ready');
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) waiting(w); else if (w.state === 'activated' && !had) tell('ready'); else if (w.state === 'redundant' && !reg.active) tell('none'); }); });
    let once = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
  } catch { tell(navigator.serviceWorker.controller ? 'ready' : 'none'); }
})();
