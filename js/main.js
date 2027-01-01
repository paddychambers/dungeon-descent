import { Game } from './game/game.js';
import { keepUpdated, arriving } from './core/updates.js';

const boot = document.getElementById('boot'), bar = boot.querySelector('.bar b'), msg = document.getElementById('boot-msg');
const G = new Game();
if (new URLSearchParams(location.search).has('debug')) window.G = G;

(async () => {
  try {
    await Promise.all(['600 40px "Grenze Gotisch"', '500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"'].map(f => document.fonts.load(f))).catch(() => {});
    await G.boot(k => { bar.style.transform = `scaleX(${k})`; });
    if (G.offline === 'getting') { msg.textContent = 'Getting the new version…'; await arriving(G, 5000); }
    boot.style.opacity = 0; setTimeout(() => { boot.hidden = true; }, 500);
  } catch (e) {
    console.error(e); bar.parentElement.hidden = true;
    msg.textContent = /webgl/i.test(String(e)) ? 'This browser could not start 3D graphics. Close other tabs, then reload.' : 'The game could not start. Reload to try again.';
  }
})();

keepUpdated(G);
