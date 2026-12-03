// Flat-view smoke check of the VR office on b-lab (headless Chromium, software GL): signs in through the
// relay, seats the bots, teleports to a few pads and saves screenshots. Usage: node scripts/vr-shots.mjs <outdir>
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const out = process.argv[2] ?? 'artifacts/vr';
fs.mkdirSync(out, { recursive: true });
const exe = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://127.0.0.1:8765/');
await page.waitForFunction(() => window.__vr && window.__vr.bots.size > 0, null, { timeout: 60000 }).catch(() => {});
await page.waitForFunction(() => [...window.__vr.bots.values()].every((b) => b.work !== null), null, { timeout: 120000, polling: 1000 }).catch(() => {});
await page.waitForTimeout(2000);
console.log('status:', await page.textContent('#status'));
console.log('origin used:', await page.evaluate(() => location.origin));
console.log(
  'bots:',
  await page.evaluate(() => [...window.__vr.bots.values()].map((b) => `${b.id}:${b.name}:${b.client ? 'ok' : 'noclient'}:${b.error ?? ''}:${b.work ? b.work.length : 'null'}`)),
);
const shot = async (name) => page.screenshot({ path: `${out}/${name}.png` });
await shot('01-entrance');
for (const [id, name, yaw] of [['desk:mobile', '02-mobile-desk', 0], ['conference', '03-conference', 0], ['desk:chief', '04-chief-office', 0]]) {
  await page.evaluate(([i]) => window.__vr.teleportTo(i), [id]);
  await page.waitForTimeout(800);
  await shot(name);
  console.log(id, 'target =', await page.evaluate(() => window.__vr.target()));
}
await page.evaluate(() => window.__vr.teleportTo('entrance'));
await page.evaluate(() => window.__vr.look(0.9, -0.1));
await page.waitForTimeout(500);
await shot('05-look-left');
console.log('errors:', errors.slice(0, 5));
await browser.close();
