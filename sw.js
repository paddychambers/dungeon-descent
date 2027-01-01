// Offline support. On install every file below is stored on the device; after
// that the game never needs the network. FILES and VERSION are written by
// `node tools/precache.mjs`: run it after changing any file.
const VERSION = '660a41b194';
const FILES = [
  './',
  'assets/delver-colour.webp',
  'assets/delver-normal.webp',
  'assets/delver-surface.webp',
  'assets/delver.bin',
  'css/style.css',
  'fonts/barlow-condensed-500.woff2',
  'fonts/barlow-condensed-600.woff2',
  'fonts/barlow-condensed-700.woff2',
  'fonts/grenze-gotisch-600.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/config/controls.js',
  'js/config/economy.js',
  'js/config/enemies.js',
  'js/config/feel.js',
  'js/config/maps/cloister.js',
  'js/config/perks.js',
  'js/config/shop.js',
  'js/config/version.js',
  'js/config/waves.js',
  'js/config/weapons.js',
  'js/core/audio.js',
  'js/core/events.js',
  'js/core/input.js',
  'js/core/math.js',
  'js/core/quality.js',
  'js/core/save.js',
  'js/core/synth.js',
  'js/core/updates.js',
  'js/engine/delver.js',
  'js/engine/drape.js',
  'js/engine/fx.js',
  'js/engine/models.js',
  'js/engine/rig.js',
  'js/engine/sculpt.js',
  'js/engine/shaders.js',
  'js/engine/skin.js',
  'js/engine/textures.js',
  'js/engine/world.js',
  'js/game/blade.js',
  'js/game/camera.js',
  'js/game/coins.js',
  'js/game/enemies.js',
  'js/game/game.js',
  'js/game/gunplay.js',
  'js/game/perks.js',
  'js/game/player.js',
  'js/game/props.js',
  'js/game/shop.js',
  'js/main.js',
  'js/modes/horde.js',
  'js/modes/index.js',
  'js/ui/hud.js',
  'js/ui/icons.js',
  'js/ui/screens.js',
  'lib/three.min.js',
  'manifest.webmanifest',
];

const CACHE = 'dungeon-descent-' + VERSION;

// Every version that has run leaves this mark in its own cache. Versions before
// 0.2.1 didn't: their pages wait for a tap that is easy to miss, and refreshing
// never helps, so those are switched and reloaded from here. Later ones switch
// themselves (js/core/updates.js).
const MARK = 'switches-itself';
const old = async () => (await caches.keys()).filter(k => k.startsWith('dungeon-descent-') && k !== CACHE);
const needsPush = async () => { const before = await old(); for (const k of before) if (await (await caches.open(k)).match(MARK)) return false; return before.length > 0; };

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 'reload' skips the browser's own cache, and ?v skips the web host's, so an update is never half old.
    await Promise.all(FILES.map(async f => { const r = await fetch(new Request(f + '?v=' + VERSION, { cache: 'reload' })); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') } })); }));
    if (await needsPush()) self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const push = await needsPush();
    await (await caches.open(CACHE)).put(MARK, new Response(''));
    for (const k of await old()) await caches.delete(k);
    await self.clients.claim();
    // Not awaited: a page can't load until this worker has finished activating.
    if (push) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  })());
});

self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(e.request);
  })());
});
