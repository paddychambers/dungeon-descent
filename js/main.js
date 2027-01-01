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
  // Messages can arrive before the menu exists; only the newest one is ever shown.
  const show = () => { if (G.screens) G.screens.showOffline(G.offline); else setTimeout(show, 200); }, tell = s => { G.offline = s; show(); };
  if (!('serviceWorker' in navigator)) { tell('none'); return; }
  try {
    const had = !!navigator.serviceWorker.controller; let wanted = false, last = 0;
    const reg = await navigator.serviceWorker.register('sw.js'); navigator.storage?.persist?.().catch(() => {});
    const waiting = w => { tell('update'); G.applyUpdate = () => { wanted = true; w.postMessage('activate'); }; };
    const track = w => w?.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) waiting(w);
      else if (w.state === 'activated' && !wanted) tell('ready');
      else if (w.state === 'redundant' && !reg.active) tell('none');
    });
    if (reg.waiting && had) waiting(reg.waiting); else if (reg.active) tell('ready');
    if (reg.installing) track(reg.installing); reg.addEventListener('updatefound', () => track(reg.installing));
    // The page only reloads when the player asked for the update.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (wanted) { wanted = false; location.reload(); } });
    // Home Screen apps resume without reloading, so look for updates then too.
    const look = () => { if (navigator.onLine === false || Date.now() - last < 6e5) return; last = Date.now(); reg.update().then(() => { if (reg.waiting && navigator.serviceWorker.controller) waiting(reg.waiting); }).catch(() => {}); };
    if (reg.active) look(); else last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  } catch { tell(navigator.serviceWorker.controller ? 'ready' : 'none'); }
})();
