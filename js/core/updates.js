// Offline copies and updates. sw.js stores the whole game on the device; this
// notices newer versions and switches to them by itself: while the game is still
// loading, or at the main menu, never during a run.
const CHECK_EVERY = 60e3;

export async function keepUpdated(G) {
  const sw = navigator.serviceWorker;
  // States can change before the menu exists; only the newest one is ever shown.
  const show = () => { if (G.screens) G.screens.showOffline(G.offline); else setTimeout(show, 200); }, tell = s => { G.offline = s; show(); };
  if (!sw) { tell('none'); return; }
  // `had`: this page came from a stored copy. `stale`: a newer copy took over while it was open.
  let had = !!sw.controller, next = null, stale = false, last = 0;
  const settle = G.settleUpdate = () => {
    if (!(G.state === 'boot' || (G.state === 'menu' && G.screens.name === 'main'))) return;
    if (stale) { stale = false; location.reload(); } else if (next) { next.postMessage('activate'); next = null; }
  };
  sw.addEventListener('controllerchange', () => { if (had) { stale = true; settle(); } had = true; });
  try {
    const reg = await sw.register('sw.js'); navigator.storage?.persist?.().catch(() => {});
    const ready = w => { next = w; tell('update'); settle(); };
    const track = w => {
      if (!w) return; if (had) tell('getting');
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && had) ready(w);
        else if (w.state === 'activated' && !stale) tell('ready');
        else if (w.state === 'redundant') tell(reg.active ? 'ready' : 'none');
      });
    };
    if (reg.active) tell('ready'); track(reg.installing); reg.addEventListener('updatefound', () => track(reg.installing)); if (reg.waiting && had) ready(reg.waiting);
    // Home Screen apps resume without reloading, so look again whenever the game comes back.
    const look = () => { if (navigator.onLine === false || Date.now() - last < CHECK_EVERY) return; last = Date.now(); reg.update().then(() => { if (reg.waiting && had && !next) ready(reg.waiting); }).catch(() => {}); };
    if (reg.active) look(); else last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  } catch { tell(sw.controller ? 'ready' : 'none'); }
}

// If a new version is already on its way when the game has loaded, give it a moment
// to arrive, so that the first thing on screen is the new one.
export const arriving = async (G, ms) => { for (const end = performance.now() + ms; G.offline === 'getting' || G.offline === 'update';) { if (performance.now() > end) return; await new Promise(r => setTimeout(r, 50)); } };
