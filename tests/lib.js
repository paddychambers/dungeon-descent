// Shared test helpers. Needs Node and Playwright; nothing here ships to players.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPES = { '.webp': 'image/webp', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function serve(root = ROOT) {
  return new Promise(done => { const s = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); } }); }); s.listen(0, () => done({ url: `http://localhost:${s.address().port}/`, stop: () => { s.closeAllConnections(); return new Promise(k => s.close(k)); } })); });
}
async function open(url, o = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: o.w || 393, height: o.h || 852 }, deviceScaleFactor: o.dpr || 1, hasTouch: true, isMobile: true, serviceWorkers: o.sw ? 'allow' : 'block' });
  const page = await context.newPage(), errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.stack));
  const ready = () => page.waitForFunction(() => window.G && G.state === 'menu', null, { timeout: 30000 }); await page.goto(url + '?debug'); await ready(); return { browser, context, page, errors, ready };
}
let failed = 0; const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${extra !== '' ? '  ' + JSON.stringify(extra) : ''}`); };
const finish = errors => { check('no page errors', !errors.length, errors.slice(0, 3)); process.exitCode = failed ? 1 : 0; };
module.exports = { ROOT, serve, open, check, finish };
