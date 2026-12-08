#!/usr/bin/env node
// node src/render.mjs <page.html> [id ...]  -> ../<id>.png
// Needs playwright-core (any checkout, PW_FROM=<package.json>) and /usr/bin/chromium. WebGL runs on SwiftShader, so renders are slow but identical anywhere.
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.PW_FROM || '/home/b/Work/dork-bot/package.json');
const { chromium } = require('playwright-core');
const SRC = resolve(import.meta.dirname), OUT = resolve(SRC, '..');
const [pageFile, ...only] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) || m.text().startsWith('[render]')) console.log(m.text()); });
await page.goto(pathToFileURL(join(SRC, pageFile)).href);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 150000 });
await page.evaluate(() => document.fonts.ready);
for (const id of await page.$$eval('section.shot', (els) => els.map((e) => e.id))) {
  if (only.length && !only.includes(id)) continue;
  await page.locator(`[id="${id}"]`).screenshot({ path: join(OUT, `${id}.png`) });
  console.log(`${id}.png`);
}
await browser.close();
