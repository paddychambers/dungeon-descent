// Lists every file the game needs in sw.js and stamps a version from their
// contents, so phones pick up changes. Run after editing: node tools/precache.mjs
// With --check it only reports whether sw.js is up to date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dirs = ['assets', 'css', 'fonts', 'icons', 'js', 'lib'], files = ['index.html', 'manifest.webmanifest'];
const walk = d => { for (const f of readdirSync(join(root, d))) { const p = join(d, f); if (statSync(join(root, p)).isDirectory()) walk(p); else if (!/\.(txt|svg)$/.test(f)) files.push(p); } };
dirs.forEach(walk); files.sort();
const hash = createHash('sha256'); let bytes = 0;
for (const f of files) { const b = readFileSync(join(root, f)); bytes += b.length; hash.update(f).update(b); }
const version = hash.digest('hex').slice(0, 10);
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const next = sw.replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`).replace(/const FILES = \[[\s\S]*?\];/, `const FILES = [\n  './',\n${files.map(f => `  '${relative('.', f)}',`).join('\n')}\n];`);
if (process.argv.includes('--check')) { if (next !== sw) { console.error('sw.js is out of date: run node tools/precache.mjs'); process.exit(1); } console.log('sw.js is up to date'); } else { writeFileSync(join(root, 'sw.js'), next); console.log(`${files.length} files, ${(bytes / 1048576).toFixed(2)} MB, version ${version}`); }
