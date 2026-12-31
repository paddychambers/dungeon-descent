// Installs one version, publishes a changed one, and checks that the phone
// offers the update, applies it on tap and keeps the save.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { ROOT, serve, open, check, finish } = require('./lib');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-update-')); for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'fonts', 'icons', 'js', 'lib', 'tools']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  const stamp = () => execFileSync('node', [path.join(dir, 'tools/precache.mjs')]); stamp();
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true })); const s = await serve(dir), t = await open(s.url, { sw: true }), { page } = t;
  await page.waitForFunction(() => G.offline === 'ready', null, { timeout: 15000 }); await page.evaluate(() => { G.save.stats.runs = 7; G.persist(); });
  const v = path.join(dir, 'js/config/version.js'), css = path.join(dir, 'css/style.css'); fs.writeFileSync(v, fs.readFileSync(v, 'utf8').replace(/'\d+\.\d+\.\d+'/, "'9.9.9'")); fs.appendFileSync(css, '\nbody { --updated: 1; }\n'); stamp();
  await page.reload(); await t.ready(); await page.waitForFunction(() => G.offline === 'update', null, { timeout: 15000 }).catch(() => {}); check('offers the update', await page.evaluate(() => G.offline === 'update'), await page.textContent('#offline'));
  const look = () => page.evaluate(async () => [(await import('./js/config/version.js')).VERSION, getComputedStyle(document.body).getPropertyValue('--updated').trim()]); check('old version keeps running until then', (await look())[0] !== '9.9.9');
  await Promise.all([page.waitForNavigation({ timeout: 15000 }), page.tap('[data-do=update]')]); await t.ready(); const now = await look(); check('new version runs after one tap', now[0] === '9.9.9' && now[1] === '1', now); check('save survives the update', await page.evaluate(() => G.save.stats.runs === 7));
  await page.waitForTimeout(300); check('old files are removed', await page.evaluate(async () => (await caches.keys()).length === 1));
  finish(t.errors); await t.browser.close(); await s.stop();
})();
