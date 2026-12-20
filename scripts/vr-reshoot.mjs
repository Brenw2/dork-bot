// Evidence shots for Design's review of #107: all 7 bots seated with __vr.demo(), no sign-in. Serves dist-vr (npm run vr:build first).
// Shots: reception from the door, a pod from the aisle (Dwight + Jim), Oscar/Angela, the chief, the kitchen, the warehouse,
// the desk sign from behind, and needs-you from the front. Usage: node scripts/vr-reshoot.mjs [outdir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const out = process.argv[2] ?? 'artifacts/vr-reshoot';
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
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url);
  await page.waitForFunction(() => window.__vr?.office, null, { timeout: 60000 });
  const ids = await page.evaluate(() => window.__vr.demo());
  console.log('bots:', ids.join(', '));
  console.log('desks:', JSON.stringify(await page.evaluate(() => window.__vr.desks.map((d) => [d.bot, d.x, d.z]))));
  // stand at design-plane (x, z) looking at (tx, tz); eye height comes from the rig's camera
  const view = async (name, [x, z], [tx, tz], pitch = -0.08, y = 0) => {
    await page.evaluate(([x, z, tx, tz, pitch, y]) => {
      const v = window.__vr;
      v.rig.position.set(x, y, -z);
      v.look(Math.atan2(-(tx - x), tz - z), pitch);
    }, [x, z, tx, tz, pitch, y]);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${name}.png` });
  };
  const desk = (id) => page.evaluate((i) => { const d = window.__vr.desks.find((q) => q.bot === i); return [d.x, d.z]; }, id);
  const set = (id, patch) => page.evaluate(([i, p]) => Object.assign(window.__vr.bots.get(i), p), [id, patch]);
  const work = { work: [{ id: 'w', status: 'working', title: 'x', outcome: '' }], error: null, talking: false, thinking: false };
  for (const id of ids) await set(id, work);
  await page.waitForTimeout(900);
  const pam = await page.evaluate(() => { const p = window.__vr.pads.find((q) => q.id === 'desk:assistant'); return [p.x, p.z]; });
  await view('1-reception-pam-from-door', [0, 0.6], pam, -0.05);
  const [dwx, dwz] = await desk('design'), [jx, jz] = await desk('mobile');
  const mx = (dwx + jx) / 2, mz = (dwz + jz) / 2, side = mx > 0 ? -1 : 1;
  await view('2-pod-dwight-jim-from-aisle', [mx + side * 3.2, mz], [mx, mz], -0.12);
  const [ox, oz] = await desk('systems'), [ax, az] = await desk('homelab');
  await view('3-pod-oscar-angela-from-aisle', [(ox + ax) / 2 + (((ox + ax) / 2 > 0) ? -3.2 : 3.2), (oz + az) / 2], [(ox + ax) / 2, (oz + az) / 2], -0.12);
  const chiefPad = await page.evaluate(() => { const p = window.__vr.pads.find((q) => q.id === 'desk:chief'); return [p.x, p.z]; });
  await view('4-chief-michael-from-office-door', chiefPad, await desk('chief'), -0.1);
  await view('5-sign-from-behind-jim', [jx + (jx > 0 ? 0.0 : 0.0), jz + (jz > mz ? 1.6 : -1.6)], [jx, jz], 0.25);
  await page.evaluate(() => window.__vr.teleportTo('break'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/6-kitchen.png` });
  await page.evaluate(() => window.__vr.teleportTo('warehouse'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/7-warehouse-a.png` });
  await page.evaluate(() => window.__vr.look(Math.PI / 2 + 0.9, 0.35));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/7-warehouse-b-ceiling.png` });
  // needs-you from the front: Phyllis (schedules) sits at the pod's near slot facing the empty desk, so stand on that side
  const [sx, sz] = await desk('schedules');
  await set('schedules', { work: [], error: 'Needs you', talking: false, thinking: false });
  await page.waitForTimeout(8000); // the pose eases in per frame and software GL runs few frames: give it time to arrive
  await view('8-needs-you-front-phyllis', [sx - 0.9, sz + 1.7], [sx, sz], -0.05);
  // the spare desk across the pod has a monitor and chair in the way: stand a little higher (rig y) to see over them
  await view('8b-needs-you-front-phyllis-close', [sx - 0.3, sz + 1.5], [sx, sz], -0.3, 0.55);
  await view('8c-needs-you-front-phyllis-high', [sx - 0.1, sz + 1.1], [sx, sz], -0.45, 0.8);
  // pose proof: hide the room (everything that is not a bot body) so nothing sits in front of the arm, then shoot Phyllis from the front and the side
  await page.evaluate(() => {
    const v = window.__vr; let top = v.camera; while (top.parent) top = top.parent;
    top.traverse((o) => { if (o.isMesh && o.name !== 'botMesh') o.visible = false; });
  });
  await view('9-needs-you-pose-only-front', [sx, sz + 1.6], [sx, sz + 0.1], 0.0, 0.1);
  await view('9b-needs-you-pose-only-side', [sx - 1.6, sz + 0.1], [sx, sz + 0.1], 0.0, 0.1);
  console.log('shots in', out);
} finally {
  await browser.close();
  server.close();
}
