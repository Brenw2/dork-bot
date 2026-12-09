// Budget and look check of the 3D VR bots (#99 step 2, SPEC.md sections 3 and 5) on b-lab: headless Chromium, software GL.
// Serves dist-vr (run `npm run vr:build` first); no sign-in: __vr.demo() seats a bot at every desk.
// Prints triangles, draw calls and frame cost with 0 bots and with 7, and saves one shot per pose. The frame times are
// SwiftShader (CPU) numbers: they show what the bots ADD, not the Frame's frame rate. Exit 1 when over budget.
// Usage: node scripts/vr-bots-check.mjs [outdir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const out = process.argv[2] ?? 'artifacts/vr-bots';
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
const must = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__vr?.office, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  // average rAF interval over ~2 s
  const frames = () => page.evaluate(() => new Promise((ok) => {
    const t = [];
    const step = (n) => { t.push(n); t.length < 40 ? requestAnimationFrame(step) : ok((t[t.length - 1] - t[0]) / (t.length - 1)); };
    requestAnimationFrame(step);
  }));
  const info0 = await page.evaluate(() => window.__vr.renderInfo());
  const ms0 = await frames();
  const ids = await page.evaluate(() => window.__vr.demo());
  await page.waitForTimeout(500);
  const info7 = await page.evaluate(() => window.__vr.renderInfo());
  const ms7 = await frames();
  const pose = await page.evaluate(() => window.__vr.poseCostMs(500));
  const tris = await page.evaluate(() => [...window.__vr.bots.values()].map((b) => [b.id, b.look.character, b.look.variant, b.body.tris]));
  console.log('bots:', ids.join(', '));
  console.log('bot triangles:', JSON.stringify(tris));
  console.log('rendered, 0 bots:', JSON.stringify(info0), `${ms0.toFixed(1)} ms/frame`);
  console.log('rendered, 7 bots:', JSON.stringify(info7), `${ms7.toFixed(1)} ms/frame`);
  console.log(`bots add: ${info7.calls - info0.calls} draw calls, ${info7.triangles - info0.triangles} triangles, ${(ms7 - ms0).toFixed(1)} ms/frame (software GL), pose work ${pose.toFixed(3)} ms/frame (JS)`);
  must(info7.calls - info0.calls <= ids.length * 2, 'bots should cost about one draw call each');
  must(tris.every((r) => r[3] <= 1600), 'a bot is over 1,600 triangles');
  must(info7.triangles <= 60000, `whole view ${info7.triangles} triangles (budget 60,000)`);
  must(pose < 1, `pose work ${pose} ms/frame (over 1 ms)`);
  const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
  // one shot per pose at the Design desk's neighbour (Jim), at its pad, plus the room views
  await page.evaluate(() => window.__vr.teleportTo('desk:design'));
  const set = (id, patch) => page.evaluate(([i, p]) => Object.assign(window.__vr.bots.get(i), p), [id, patch]);
  await page.evaluate(() => window.__vr.look(1.57, -0.15));
  const states = [
    ['working', { work: [{ id: 'w', status: 'working', title: 'Fix the layout', outcome: '' }], error: null, talking: false, thinking: false }],
    ['idle', { work: [], error: null, talking: false, thinking: false }],
    ['talking', { work: [], error: null, talking: true, thinking: false }],
    ['needs-you', { work: [], error: 'Needs you', talking: false, thinking: false }],
  ];
  for (const [name, patch] of states) {
    for (const id of ids) await set(id, patch);
    await page.waitForTimeout(900);
    await shot(`pose-${name}`);
  }
  for (const id of ids) await set(id, states[0][1]);
  for (const [pad, name, y] of [['desk:chief', 'chief', null], ['entrance', 'entrance', null], ['desk:mobile', 'mobile', null], ['conference', 'conference', null]]) {
    await page.evaluate((i) => window.__vr.teleportTo(i), pad);
    if (y !== null) await page.evaluate((a) => window.__vr.look(a, -0.1), y);
    await page.waitForTimeout(700);
    await shot(`room-${name}`);
  }
  console.log('errors:', errors.slice(0, 5));
  must(errors.filter((e) => !/Failed to load resource|HTTP|fetch|sign|token|relay/i.test(e)).length === 0, 'page errors');
} finally {
  await browser.close();
  server.close();
}
console.log(fail ? `${fail} checks failed` : `bots check passed, shots in ${out}`);
process.exit(fail ? 1 : 0);
