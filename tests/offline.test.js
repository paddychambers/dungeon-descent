// Installs the game, then turns the server off completely and plays.
const { serve, open, check, finish } = require('./lib');
(async () => {
  const s = await serve(), t = await open(s.url, { sw: true }), { page } = t;
  await page.waitForFunction(() => G.offline === 'ready', null, { timeout: 15000 }).catch(() => {}); check('reports ready for offline play', await page.evaluate(() => G.offline === 'ready'), await page.textContent('#offline'));
  const cached = await page.evaluate(async () => { const k = await caches.keys(), c = await caches.open(k[0]); return [k.length, (await c.keys()).length]; }); check('files cached', cached[0] === 1 && cached[1] > 40, cached);
  await page.evaluate(() => { G.save.stats.runs = 7; G.persist(); });
  await s.stop(); await t.context.setOffline(true); let missed = []; page.on('requestfailed', r => missed.push(r.url()));
  await page.reload(); await t.ready(); check('loads with no network', true); check('save survived', await page.evaluate(() => G.save.stats.runs === 7)); check('fonts load offline', await page.evaluate(() => document.fonts.check('600 40px "Grenze Gotisch"') && document.fonts.check('700 20px "Barlow Condensed"')));
  await page.tap('[data-do=play]'); await page.waitForTimeout(1500); check('plays with no network', await page.evaluate(() => G.state === 'play' && G.mode.time > 0.3)); check('sound engine running', await page.evaluate(() => !!G.audio.ctx && G.audio.ctx.state === 'running' && Object.keys(G.audio.buffers).length > 40)); check('nothing was requested from the network', !missed.length, missed);
  finish(t.errors); await t.browser.close();
})();
