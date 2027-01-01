// Installs one version, publishes a newer one, and checks that the phone ends up
// on the new one without anyone tapping anything, and never loses a run to it.
//   node tests/update.test.js                    the update is published during a run
//   node tests/update.test.js slow               the game is opened after it was published
//   node tests/update.test.js from a3f80f1       from an old published version (any commit)
//   node tests/update.test.js from a3f80f1 c458ddb   the same, with a skipped version waiting
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, execSync } = require('child_process');
const { ROOT, serve, open, check, finish } = require('./lib');
const [mode, ...commits] = process.argv.slice(2), PARTS = ['index.html', 'manifest.webmanifest', 'sw.js', 'assets', 'css', 'fonts', 'icons', 'js', 'lib', 'tools'];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-update-')); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  const empty = () => { for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { recursive: true, force: true }); }, stamp = () => execFileSync('node', [path.join(dir, 'tools/precache.mjs')]);
  const publish = commit => { empty(); if (commit) execSync(`git -C "${ROOT}" archive ${commit} | tar -x -C "${dir}"`); else { for (const f of PARTS) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true }); stamp(); } };
  const bump = () => { const v = path.join(dir, 'js/config/version.js'); fs.writeFileSync(v, fs.readFileSync(v, 'utf8').replace(/'\d+\.\d+\.\d+'/, "'9.9.9'")); fs.appendFileSync(path.join(dir, 'css/style.css'), '\nbody { --updated: 1; }\n'); stamp(); };
  const want = mode === 'from' ? fs.readFileSync(path.join(ROOT, 'js/config/version.js'), 'utf8').match(/'(.*)'/)[1] : '9.9.9';
  publish(mode === 'from' ? commits[0] : null); const s = await serve(dir), t = await open(s.url, { sw: true }), { page } = t;
  const version = () => page.evaluate(async () => (await import('./js/config/version.js')).VERSION).catch(() => 'loading'), until = async (ms, f) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
  // What is on the screen, not what is stored: the menu prints the version it was built with.
  const shown = () => page.evaluate(() => window.G && G.state === 'menu' && document.getElementById('boot').hidden ? document.getElementById('offline')?.textContent : ''), onNew = async () => (await shown()).includes('Ready to play offline · v' + want);
  await page.waitForFunction(() => G.offline === 'ready', null, { timeout: 15000 }); await page.evaluate(() => { G.save.stats.runs = 7; G.persist(); }); const before = await version();
  if (mode === 'from') {
    if (commits[1]) { publish(commits[1]); await page.reload(); await t.ready(); await until(15000, () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)); await page.reload(); await t.ready(); await page.waitForTimeout(500); check('starting point: refreshing still shows the old game', await version() === before, await version()); }
    publish(); await page.reload(); const t0 = Date.now(), ok = await until(20000, onNew); check(`${before} becomes ${want} by itself`, ok, [await shown(), (Date.now() - t0) + ' ms']);
  } else if (mode === 'slow') {
    bump(); await page.addInitScript(() => { const f = FontFaceSet.prototype.load; FontFaceSet.prototype.load = function (...a) { return new Promise(r => setTimeout(r, 1500)).then(() => f.apply(this, a)); }; window.seen = []; setInterval(() => { const n = document.getElementById('offline'), b = document.getElementById('boot'); if (n && b && b.style.opacity === '0') sessionStorage.seen = (sessionStorage.seen || '') + n.textContent + '|'; }, 50); });
    await page.reload(); check('the new version is the first thing shown', await until(20000, onNew) && !(await page.evaluate(() => sessionStorage.seen)).includes('v' + before), await shown());
  } else {
    await page.evaluate(() => { G.save.seen.tutorial = true; G.start('horde'); G.godMode = true; window.sameRun = true; }); bump(); await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    check('the update downloads during a run', await until(15000, () => page.evaluate(() => G.offline === 'update'))); await page.waitForTimeout(1200); check('the run is not interrupted', await page.evaluate(() => window.sameRun === true && G.state === 'play'), await page.evaluate(() => G.state));
    await page.evaluate(() => { G.pause(); }); await page.waitForTimeout(500); check('nor is a paused run', await page.evaluate(() => window.sameRun === true && G.state === 'paused')); await page.evaluate(() => G.toMenu()); check('it switches by itself at the menu', await until(20000, onNew), await shown());
  }
  check('every file is from the new version', await version() === want && (mode === 'from' || await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--updated').trim()) === '1')); check('save survives the update', await page.evaluate(() => G.save.stats.runs === 7));
  let moved = 0; page.on('framenavigated', () => moved++); await page.waitForTimeout(1500); check('it settles: no more reloads', moved === 0, moved); check('old files are removed', await page.evaluate(async () => (await caches.keys()).length === 1)); check('the address is unchanged', page.url() === s.url + '?debug', page.url().replace(s.url, ''));
  await t.context.setOffline(true); await page.reload(); await t.ready(); check('still opens with no network', await until(8000, onNew), await shown());
  finish(t.errors.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e))); await t.browser.close(); await s.stop();
})();
