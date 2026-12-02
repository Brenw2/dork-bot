#!/usr/bin/env node
// node src/render.mjs [id ...]  -> ../<id>.png at 1x (the shots are 1600x900 headset views; text is sized in degrees, see README)
// Needs playwright-core (any checkout) and /usr/bin/chromium. src/fonts/ = the theme comps' fonts (not committed).
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.PW_FROM || '/home/b/Work/dork-bot/package.json');
const { chromium } = require('playwright-core');
const SRC = resolve(import.meta.dirname), OUT = resolve(SRC, '..');
const only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium' });
const page = await browser.newPage({ viewport: { width: 2100, height: 1200 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
await page.goto(pathToFileURL(join(SRC, 'index.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
for (const id of await page.$$eval('section.shot', (els) => els.map((e) => e.id))) {
  if (only.length && !only.includes(id)) continue;
  const tmp = id.startsWith('_');
  await page.locator(`[id="${id}"]`).screenshot({ path: tmp ? join(SRC, '.tmp', `${id}.png`) : join(OUT, `${id}.png`) });
  console.log(`${id}.png`);
}
await browser.close();
