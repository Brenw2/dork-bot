#!/usr/bin/env node
// Renders the bot-character comps for the feel pass (issue #111, SPEC section 10).
//   node docs/design/comps/feel/src/bots-render.mjs stills     -> ../bots/<bot>-<state>.png (transparent portraits for the app comps) + f8-states--sheet.png
//   node docs/design/comps/feel/src/bots-render.mjs gifs       -> ../anim/f8-<state>.gif, f8-life.gif, f8-turn.gif (needs ffmpeg)
//   node docs/design/comps/feel/src/bots-render.mjs test <state> [bot]   -> $TMPDIR/test-<state>.png (tuning)
// WebGL runs on SwiftShader (slow, identical anywhere). Needs playwright-core, /usr/bin/chromium.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const SRC = resolve(import.meta.dirname), OUT = resolve(SRC, '..');
const mode = process.argv[2] ?? 'stills';
const BG = '#0F1012', DIM = '#9298A0', TEXT = '#ECEDEF';
export const STATES = ['idle', 'thinking', 'working', 'talking', 'done', 'needsYou', 'error', 'asleep'];
const LABEL = { idle: 'Idle', thinking: 'Thinking', working: 'Working', talking: 'Talking', done: 'Done', needsYou: 'Needs you', error: 'Error', asleep: 'Asleep' };
// Example roster, same colours as the locked comps. Character is lib/sprites.ts characterFor(name) except where noted.
export const ROSTER = [
  { bot: 'chief', character: 'alien', variant: 0, color: '#F25F5C', seed: 3 },
  { bot: 'design', character: 'cat', variant: 0, color: '#5AB0F2', seed: 5 },
  { bot: 'assistant', character: 'cat', variant: 1, color: '#4CC38A', seed: 7 },
  { bot: 'mobile', character: 'bear', variant: 0, color: '#F2A65A', seed: 11 },
  { bot: 'schedules', character: 'bear', variant: 1, color: '#D9DCE3', seed: 13 },
  { bot: 'homelab', character: 'frog', variant: 0, color: '#3FC1C9', seed: 17 },
  { bot: 'scout', character: 'owl', variant: 0, color: '#F06A9A', seed: 19 },
  { bot: 'coder', character: 'slime', variant: 0, color: '#8B7CF6', seed: 23 },
  { bot: 'ghost', character: 'ghost', variant: 0, color: '#D9DCE3', seed: 29 },
  { bot: 'robot', character: 'robot', variant: 0, color: '#B98B6E', seed: 31 },
];
const spec = (r, state, t = 0, extra = {}) => ({ character: r.character, variant: r.variant, color: r.color, seed: r.seed, state, t, noBlink: t === STILL_T[state], ...extra });

const exe = process.env.CHROMIUM_PATH ?? ['/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text()); });
await page.goto(pathToFileURL(join(SRC, 'bots.html')).href);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });

const save = (dataUrl, path) => writeFileSync(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
const frame = (L) => page.evaluate((l) => window.frame(l), L);
const bust = (s) => page.evaluate((x) => window.bust(x), s);
// state time that shows each state well in a still (done: mid-jump)
const STILL_T = { idle: 0.8, thinking: 1.3, working: 0.55, talking: 0.5, done: 0.95, needsYou: 0.35, error: 0.3, asleep: 0.9 };

if (mode === 'test') {
  const [, , , st, who = 'chief'] = process.argv;
  const states = st && st !== 'all' ? [st] : STATES;
  const r = ROSTER.find((x) => x.bot === who);
  const cells = states.map((s, i) => ({ x: 20 + i * 190, y: 110, s: 150, spec: spec(r, s, STILL_T[s]) }));
  const texts = states.map((s, i) => ({ x: 95 + i * 190, y: 300, t: LABEL[s], font: '600 15px Inter, sans-serif', color: TEXT, align: 'center' }));
  mkdirSync(process.env.TMPDIR ?? tmpdir(), { recursive: true });
  const p = join(process.env.TMPDIR ?? tmpdir(), `test-${st ?? 'all'}-${who}.png`);
  save(await frame({ w: 20 + states.length * 190, h: 330, bg: BG, cells, texts }), p);
  console.log(p);
}

if (mode === 'stills') {
  mkdirSync(join(OUT, 'bots'), { recursive: true });
  // 1. transparent portraits for the app comps (chief and the list, each state)
  // only the portraits the comps use (the sheet draws the rest directly)
  const USED = { chief: STATES, design: ['thinking'], assistant: ['idle', 'working', 'done', 'needsYou', 'talking'], mobile: ['idle'], schedules: ['idle'], homelab: ['error'], scout: ['idle'] };
  for (const r of ROSTER) for (const s of USED[r.bot] ?? []) save(await bust(spec(r, s, STILL_T[s])), join(OUT, 'bots', `${r.bot}-${s}.png`));
  // 2. the sheet: 8 states x the ten example characters
  const cols = STATES.length, cw = 150, gap = 18, left = 120, top = 190, D = 96, pitch = D * 1.5 + 22;
  const cells = [], texts = [{ x: 32, y: 52, t: 'Bot characters: eight states, same rig as the VR office', font: '700 26px Inter, sans-serif', color: TEXT }, { x: 32, y: 78, t: 'Real 3D bots from the VR office set (docs/design/vr-office-set/bots), portrait crop, example colours. Stills; the animations are in docs/design/comps/feel/anim.', font: '400 14px Inter, sans-serif', color: DIM }];
  STATES.forEach((s, i) => texts.push({ x: left + i * (cw + gap) + cw / 2, y: top - 8, t: LABEL[s], font: '600 15px Inter, sans-serif', color: TEXT, align: 'center' }));
  ROSTER.forEach((r, j) => {
    const y = top + 24 + j * pitch;
    texts.push({ x: 32, y: y + D * 0.5, t: r.character, font: '600 15px Inter, sans-serif', color: TEXT }, { x: 32, y: y + D * 0.5 + 18, t: r.color, font: '400 12px Inter, sans-serif', color: DIM });
    STATES.forEach((s, i) => cells.push({ x: left + i * (cw + gap), y, s: D, spec: spec(r, s, STILL_T[s]) }));
  });
  const h = top + 24 + ROSTER.length * pitch;
  const w = left + cols * (cw + gap);
  save(await frame({ w, h, bg: BG, cells: cells.map((c) => ({ ...c, x: c.x + (cw - c.s) / 2 })), texts }), join(OUT, 'f8-states--sheet.png'));
  console.log('stills done');
}

if (mode === 'gifs') {
  mkdirSync(join(OUT, 'anim'), { recursive: true });
  const FPS = 20;
  const encode = (dir, name, w, nFrames, loopSec) => {
    const png = join(dir, 'f%03d.png'), pal = join(dir, 'pal.png');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', png, '-vf', 'palettegen=max_colors=96:stats_mode=diff', pal]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', png, '-i', pal, '-lavfi', 'paletteuse=dither=bayer:bayer_scale=4', '-loop', '0', join(OUT, 'anim', name)]);
  };
  const only = process.argv[3];
  // 1. one strip per state: the ten example characters, 2.4 s loop (done is 2.6 s)
  for (const s of STATES) {
    if (only && only !== s) continue;
    const dir = mkdtempSync(join(tmpdir(), 'bots-')), dur = s === 'done' ? 2.6 : 2.4, n = Math.round(dur * FPS);
    const cw = 88, gap = 12, w = 24 + ROSTER.length * (cw + gap), h = 216;
    for (let f = 0; f < n; f++) {
      const t = (f / n) * dur;
      const cells = ROSTER.map((r, i) => ({ x: 24 + i * (cw + gap), y: 88, s: cw, spec: spec(r, s, t + (s === 'idle' ? 0 : 0), s === 'idle' ? { look: [0.8, -0.5], lookAt: 99 } : {}) }));
      const texts = [{ x: 24, y: 32, t: `${LABEL[s]}`, font: '700 20px Inter, sans-serif', color: TEXT }, { x: w - 24, y: 32, t: 'proposed · #111', font: '400 12px Inter, sans-serif', color: DIM, align: 'right' }, ...ROSTER.map((r, i) => ({ x: 24 + i * (cw + gap) + cw / 2, y: 88 + cw + 20, t: r.character, font: '400 12px Inter, sans-serif', color: DIM, align: 'center' }))];
      save(await frame({ w, h, bg: BG, cells, texts }), join(dir, `f${String(f + 1).padStart(3, '0')}.png`));
    }
    encode(dir, `f8-${s}.gif`, w, n, dur);
    rmSync(dir, { recursive: true, force: true });
    console.log(`f8-${s}.gif`);
  }
  // 2. life: ten bots idle, fidgeting and blinking out of step; a message arrives at 1.0 s (lower right) and everyone glances at it
  if (!only || only === 'life') {
    const dir = mkdtempSync(join(tmpdir(), 'bots-')), dur = 9, n = dur * FPS, cw = 88, gap = 12, w = 24 + ROSTER.length * (cw + gap), h = 216;
    for (let f = 0; f < n; f++) {
      const t = f / FPS;
      const cells = ROSTER.map((r, i) => ({ x: 24 + i * (cw + gap), y: 88, s: cw, spec: spec(r, 'idle', t, { look: [0.8, -0.6], lookAt: 5.2 + i * 0.05 }) }));
      const texts = [{ x: 24, y: 32, t: 'Idle life: breathing, blinks, fidgets, glance at the newest message', font: '700 18px Inter, sans-serif', color: TEXT }, { x: w - 24, y: 32, t: t > 5.2 && t < 7.4 ? 'new message ↘' : '', font: '600 13px Inter, sans-serif', color: '#E8EAED', align: 'right' }, ...ROSTER.map((r, i) => ({ x: 24 + i * (cw + gap) + cw / 2, y: 88 + cw + 20, t: r.character, font: '400 12px Inter, sans-serif', color: DIM, align: 'center' }))];
      save(await frame({ w, h, bg: BG, cells, texts }), join(dir, `f${String(f + 1).padStart(3, '0')}.png`));
    }
    encode(dir, 'f8-life.gif', w, n, dur);
    rmSync(dir, { recursive: true, force: true });
    console.log('f8-life.gif');
  }
  // 3. one turn, as the live status line: chief goes idle > thinking > working > talking > done > idle
  if (!only || only === 'turn') {
    const dir = mkdtempSync(join(tmpdir(), 'bots-')), w = 393, h = 150;
    const R = ROSTER[0];
    const seg = [['idle', 1.4, ''], ['thinking', 2.0, 'Thinking'], ['working', 3.0, 'Checking the dashboard build'], ['talking', 2.4, 'Writing the answer'], ['done', 2.6, 'Done'], ['idle', 1.2, '']];
    let f = 0, tt = 0;
    for (const [s, dur, line] of seg) {
      const n = Math.round(dur * FPS);
      for (let k = 0; k < n; k++, f++) {
        const t = k / FPS;
        const rects = [{ x: 16, y: 18, w: 232, h: 40, r: 14, fill: '#1B1D21' }, { x: 16, y: 18, w: 232, h: 40, r: 14, fill: '#1B1D21' }];
        const cells = [{ x: 16, y: 86, s: 40, spec: spec(R, s, t, s === 'idle' ? { look: [0, -0.4], lookAt: 0 } : {}) }];
        const texts = [{ x: 30, y: 43, t: 'is the dashboard build green?', font: '400 15px Inter, sans-serif', color: TEXT }, { x: 70, y: 112, t: line || ' ', font: '400 15px Inter, sans-serif', color: line === 'Done' ? TEXT : DIM }, { x: w - 16, y: 140, t: LABEL[s === 'idle' ? 'idle' : s], font: '400 11px Inter, sans-serif', color: '#5b6068', align: 'right' }];
        save(await frame({ w, h, bg: BG, cells, texts, rects: rects.slice(0, 1) }), join(dir, `f${String(f + 1).padStart(3, '0')}.png`));
      }
      tt += dur;
    }
    encode(dir, 'f8-turn.gif', w, f, tt);
    rmSync(dir, { recursive: true, force: true });
    console.log('f8-turn.gif');
  }
}
await browser.close();
