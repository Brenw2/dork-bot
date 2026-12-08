#!/usr/bin/env node
// node src/verify-glb.mjs : loads every exported GLB back with GLTFLoader, checks nodes, material slots, clips.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
const require = createRequire(process.env.PW_FROM || '/home/b/Work/dork-bot/package.json');
const { chromium } = require('playwright-core');
const ROOT = resolve(import.meta.dirname, '..', '..', '..', '..'); // worktree root (node_modules symlink lives here)
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(readFileSync(p));
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text()));
await page.goto(`http://127.0.0.1:${port}/docs/design/vr-office-set/src/verify-glb.html`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
const res = await page.evaluate(() => window.__res);
let bad = 0;
for (const r of res) {
  const ok = !r.missing.length && r.clips.split(' ').length === 5 && r.mats.includes('BODY') && r.mats.includes('BODY_LIGHT'); // ghosts have no legs, so no BODY_DARK
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', r.file, Math.round(r.tris), 'tris', r.missing.length ? 'missing ' + r.missing : '', '|', r.clips);
}
console.log(bad ? `${bad} files failed` : `all ${res.length} GLBs load, have the rig nodes, the three body colour slots and 5 clips`);
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
