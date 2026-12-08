#!/usr/bin/env node
// node src/sound-preview.mjs -> ../sound-preview.wav (about 50 s, mono, 44.1 kHz, 16 bit); then: ffmpeg -i sound-preview.wav -c:a libopus -b:a 48k sound-preview.ogg (the repo keeps the .ogg)
// A listening sample of the gentle palette in SPEC.md section 7. Pure tones with short envelopes; there is NO noise source and NO continuous bed.
// Also prints the facts the spec promises: peak level, share of near-silent time, longest event.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const SR = 44100;
const DUR = 50;
const buf = new Float32Array(SR * DUR);
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const db = (d) => 10 ** (d / 20);
const events = [];

/** one decaying partial: freq Hz, start s, level dBFS, attack s, decay (time constant) s, length s */
function tone(f, t0, level, atk, tau, len, lp = 0) {
  events.push([t0, len]);
  const n0 = Math.floor(t0 * SR), n = Math.floor(len * SR);
  let y = 0;
  for (let i = 0; i < n && n0 + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / atk) * Math.exp(-t / tau) * Math.min(1, (len - t) / 0.01);
    let v = Math.sin(2 * Math.PI * f * t) * env * db(level);
    if (lp) { y += lp * (v - y); v = y; }
    buf[n0 + i] += v;
  }
}
const pluck = (f, t0, level, tau = 0.16) => { tone(f, t0, level, 0.004, tau, tau * 5); tone(f * 2, t0, level - 12, 0.004, tau * 0.6, tau * 3); };

// 1. keyboard: pitched ticks, 3 to 7 keys, never a roll
for (const start of [1.0, 7.4, 13.8, 20.5, 31.0, 38.6, 44.0]) {
  const keys = 3 + Math.floor(rnd() * 5);
  let t = start;
  for (let k = 0; k < keys; k++) { tone(1900 + rnd() * 900, t, -36, 0.002, 0.012, 0.05); t += 0.09 + rnd() * 0.12; }
}
// 2. mouse click: two soft ticks
for (const t of [5.2, 17.0, 26.4]) { tone(1250, t, -34, 0.002, 0.01, 0.04); tone(980, t + 0.07, -38, 0.002, 0.01, 0.04); }
// 3. chair: a low wooden thump, short
for (const t of [9.5, 28.2, 41.0]) { tone(150, t, -30, 0.01, 0.05, 0.22); tone(310, t + 0.01, -42, 0.01, 0.03, 0.12); }
// 4. reception phone: two gentle rings (440 + 480), 0.7 s each
for (const base of [11.0]) for (let r = 0; r < 2; r++) { const t = base + r * 1.6; tone(440, t, -34, 0.06, 5, 0.7, 0.2); tone(480, t, -34, 0.06, 5, 0.7, 0.2); }
// 5. cup on a saucer: two short pings
for (const t of [15.5, 35.0]) { tone(2350, t, -36, 0.002, 0.08, 0.3); tone(3140, t + 0.01, -42, 0.002, 0.06, 0.25); tone(2350, t + 0.24, -38, 0.002, 0.07, 0.25); }
// 6. printer: soft ticks at 9 per second for 3.5 s, then one thunk (no whirr)
{ const t0 = 22.0; for (let i = 0; i < 32; i++) tone(700, t0 + i / 9, -40, 0.003, 0.02, 0.06); tone(120, t0 + 3.7, -32, 0.008, 0.05, 0.2); }
// 7. a bot finishes: two-note pluck, G5 then D6
for (const t of [3.2, 24.0, 46.5]) { pluck(784, t, -30); pluck(1175, t + 0.16, -32); }
// 8. a bot needs you: soft double note, E5 twice, stops after the second pair
for (const t of [18.5, 33.0]) { pluck(659, t, -29, 0.2); pluck(659, t + 0.5, -31, 0.2); }

// normalise nothing: levels above are the real levels. master 20 percent (the app default) would lower them a further 14 dB.
let peak = 0;
for (const v of buf) peak = Math.max(peak, Math.abs(v));
const pcm = Buffer.alloc(buf.length * 2);
buf.forEach((v, i) => pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVEfmt ', 8); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
const out = resolve(import.meta.dirname, '..', 'sound-preview.wav');
writeFileSync(out, Buffer.concat([hdr, pcm]));

// the facts
const win = SR / 2;
let quiet = 0, wins = 0;
for (let i = 0; i + win <= buf.length; i += win) {
  let s = 0;
  for (let j = i; j < i + win; j++) s += buf[j] * buf[j];
  const rmsDb = 20 * Math.log10(Math.sqrt(s / win) + 1e-12);
  wins++;
  if (rmsDb < -70) quiet++;
}
const longest = Math.max(...events.map((e) => e[1]));
console.log(`wrote ${out}`);
console.log(`peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS, ${quiet} of ${wins} half-second windows below -70 dBFS (${Math.round((quiet / wins) * 100)} percent), longest single partial ${longest.toFixed(2)} s, noise sources: 0`);
