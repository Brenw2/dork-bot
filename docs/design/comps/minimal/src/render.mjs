#!/usr/bin/env node
// Renders the minimal comps (issue #111, second pass) from index.html.
//   node docs/design/comps/minimal/src/render.mjs   -> ../<id>.png (iPhone @2x, Duo and sheet @1x) + ../anim/bot-states.gif (needs ffmpeg)
// Needs playwright-core (devDependency) and Chromium (CHROMIUM_PATH or /usr/bin/chromium).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const SRC = resolve(import.meta.dirname), OUT = resolve(SRC, '..');
const exe = process.env.CHROMIUM_PATH ?? ['/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe });
for (const scale of [2, 1]) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: scale });
  await page.goto(pathToFileURL(join(SRC, 'index.html')).href);
  const ids = await page.$$eval('section.frame', (e) => e.map((x) => ({ id: x.id, iphone: x.classList.contains('iphone') })));
  for (const { id, iphone } of ids) {
    if (iphone !== (scale === 2)) continue;
    await page.evaluate(() => renderAt(0.9));
    await page.locator(`[id="${id}"]`).screenshot({ path: join(OUT, `${id}.png`) });
    console.log(`${id}.png`);
  }
  if (scale === 1) {
    const tmp = mkdtempSync(join(tmpdir(), 'minimal-'));
    const FPS = 20, SECS = 5.2, N = Math.round(FPS * SECS);
    for (let i = 0; i < N; i++) {
      await page.evaluate((t) => renderAt(t), i / FPS);
      await page.locator('[id="m6-bots--sheet"]').screenshot({ path: join(tmp, `f${String(i).padStart(3, '0')}.png`) });
    }
    const g = join(OUT, 'anim', 'bot-states.gif');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, 'f%03d.png'),
      '-vf', 'split[a][b];[a]palettegen=max_colors=48[p];[b][p]paletteuse=dither=none', '-loop', '0', g]);
    rmSync(tmp, { recursive: true });
    console.log('anim/bot-states.gif');
  }
  await page.close();
}
await browser.close();
