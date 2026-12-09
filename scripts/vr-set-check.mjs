// Budget and look check of the VR office set (#99 step 1, SPEC.md section 5) on b-lab: headless Chromium, software GL.
// Serves dist-vr itself (run `npm run vr:build` first); no sign-in needed, the set is built before any bot loads.
// Usage: node scripts/vr-set-check.mjs [outdir]    Exit 1 when the static room is over Design's budget.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const out = process.argv[2] ?? 'artifacts/vr-set';
fs.mkdirSync(out, { recursive: true });
const dist = path.resolve('dist-vr');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(dist, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!f.startsWith(dist) || !fs.existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const exe = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fail = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__vr?.office, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => window.__vr.office.stats);
  console.log('before merge:', JSON.stringify(s.before));
  console.log('after merge: ', JSON.stringify(s.after));
  console.log('rendered frame:', JSON.stringify(await page.evaluate(() => window.__vr.renderInfo())));
  // Design's budget, SPEC.md section 5: at most 60,000 triangles up to 12 bots, at most 150 draw calls for the static room.
  const must = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
  must(s.after.tris <= 60000, `static room is ${s.after.tris} triangles (budget 60,000)`);
  must(s.after.drawCalls <= 150, `static room is ${s.after.drawCalls} draw calls (budget 150)`);
  must(s.after.drawCalls < s.before.drawCalls, 'the static merge did nothing');
  const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
  await shot('01-entrance');
  for (const [id, name] of [['desk:design', '02-design-desk'], ['conference', '03-conference'], ['break', '04-kitchen'], ['desk:chief', '05-chief-office'], ['warehouse', '06-warehouse']]) {
    await page.evaluate((i) => window.__vr.teleportTo(i), id);
    await page.waitForTimeout(700);
    await shot(name);
  }
  await page.evaluate(() => window.__vr.teleportTo('entrance'));
  await page.evaluate(() => window.__vr.look(0.9, -0.1));
  await page.waitForTimeout(500);
  await shot('07-look-left');
  console.log('errors:', errors.slice(0, 5));
  must(errors.filter((e) => !/Failed to load resource|HTTP|fetch|sign|token|relay/i.test(e)).length === 0, 'page errors');
} finally {
  await browser.close();
  server.close();
}
console.log(fail ? `${fail} budget checks failed` : `set check passed, shots in ${out}`);
process.exit(fail ? 1 : 0);
