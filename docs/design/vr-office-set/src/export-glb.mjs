#!/usr/bin/env node
// node src/export-glb.mjs -> ../bots/<character>-<look>.glb (16 files) + ../bots/manifest.json
// Each GLB: one rig, named joints, materials BODY / BODY_LIGHT / BODY_DARK (re-tint with the bot's colour), clips idle, working, talking, needsYou, listening.
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.PW_FROM || '/home/b/Work/dork-bot/package.json');
const { chromium } = require('playwright-core');
const SRC = resolve(import.meta.dirname), OUT = resolve(SRC, '..', 'bots');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text()));
await page.goto(pathToFileURL(join(SRC, 'export.html')).href);
await page.waitForFunction(() => document.body.dataset.ready === '1');
const files = await page.evaluate(() => window.exportAll());
const manifest = [];
for (const f of files) {
  const buf = Buffer.from(f.b64, 'base64');
  writeFileSync(join(OUT, f.file), buf);
  manifest.push({ file: f.file, character: f.character, look: f.look, variant: f.variant, triangles: f.tris, bytes: buf.length });
  console.log(f.file, f.tris, 'tris', buf.length, 'bytes');
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await browser.close();
