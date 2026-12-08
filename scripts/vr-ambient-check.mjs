// Smoke check of the VR office's ambient sound in headless Chromium (no sign-in needed; the page just says "Not signed in").
// Taps the real audio output with an AnalyserNode and prints levels: on, off, ducked, inside the conference room.
// Usage: npm run vr:build && (npx vite preview --config web/vr/vite.config.mjs &) && node scripts/vr-ambient-check.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const exe = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// tap whatever reaches the speakers
await page.addInitScript(() => {
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && !this.__tapped) {
      const an = dest.context.createAnalyser();
      an.fftSize = 2048;
      orig.call(this, an);
      window.__an = an;
      this.__tapped = true;
    }
    return orig.call(this, dest, ...rest);
  };
  window.__level = async (ms = 1500) => {
    const an = window.__an;
    if (!an) return { rms: -1, hf: -1 };
    const buf = new Float32Array(an.fftSize);
    const fb = new Uint8Array(an.frequencyBinCount);
    let sum = 0, n = 0, hf = 0, hn = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      an.getFloatTimeDomainData(buf);
      for (const v of buf) { sum += v * v; n++; }
      an.getByteFrequencyData(fb);
      const from = Math.floor((fb.length * 3000) / (an.context.sampleRate / 2));
      for (let i = from; i < fb.length; i++) { hf += fb[i]; hn++; }
      await new Promise((r) => setTimeout(r, 50));
    }
    return { rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(5), hf: +(hf / Math.max(1, hn)).toFixed(2) };
  };
});
await page.goto('http://127.0.0.1:8765/');
await page.waitForFunction(() => window.__vr, null, { timeout: 30000 });
const out = {};
out.beforeGesture = await page.evaluate(() => window.__level(500));
await page.click('#sound'); // first gesture: it starts OFF, so this turns it on
await page.waitForTimeout(500);
out.afterFirstClick = { text: await page.textContent('#sound'), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.click('#sound'); // off
await page.waitForTimeout(800);
await page.click('#sound'); // on again
await page.waitForTimeout(800);
out.on20 = { text: await page.textContent('#sound'), vol: await page.inputValue('#volume'), level: await page.evaluate(() => window.__level()), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.evaluate(() => window.__vr.ambient.duck('voice', true));
await page.waitForTimeout(800);
out.ducked = { level: await page.evaluate(() => window.__level()), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.evaluate(() => window.__vr.ambient.duck('voice', false));
await page.waitForTimeout(3500);
out.unducked = await page.evaluate(() => window.__level());
await page.evaluate(() => window.__vr.teleportTo('conference'));
await page.waitForTimeout(1200);
out.conference = { level: await page.evaluate(() => window.__level()), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.evaluate(() => window.__vr.teleportTo('entrance'));
await page.waitForTimeout(1200);
out.entrance = { level: await page.evaluate(() => window.__level()), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.fill('#volume', '60');
await page.waitForTimeout(800);
out.vol60 = await page.evaluate(() => window.__level());
await page.click('#sound'); // off
await page.waitForTimeout(1200);
out.off = { text: await page.textContent('#sound'), level: await page.evaluate(() => window.__level()), info: await page.evaluate(() => window.__vr.ambient.info()) };
await page.click('#sound'); // on again
await page.waitForTimeout(1200);
out.backOn = { level: await page.evaluate(() => window.__level()), prefs: await page.evaluate(() => localStorage.getItem('dorkbot.vr.ambient')) };
const box = await page.evaluate(() => ['sound', 'volume', 'enter', 'talk'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return `${id} ${Math.round(r.width)}x${Math.round(r.height)} font ${getComputedStyle(document.getElementById(id)).fontSize}`; }));
out.controls = box;
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
console.log(JSON.stringify(out, null, 1));
console.log('errors:', errors.slice(0, 5));
await browser.close();
