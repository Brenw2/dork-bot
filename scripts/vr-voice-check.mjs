// Checks the VR office's voice path through the local relay (docs/VR-SPIKE.md): Hermes speaks a sentence
// (piper), then hears that audio back (faster-whisper). Run on b-lab with the relay up.
//   node scripts/vr-voice-check.mjs [relay-url] [bot]      default http://127.0.0.1:8765 and "assistant"
// It signs in with a fresh link from scripts/pair-hermes.sh --print. Nothing secret is printed.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const relay = (process.argv[2] ?? 'http://127.0.0.1:8765').replace(/\/$/, '');
const bot = process.argv[3] ?? 'assistant';
const SENTENCE = 'The quarterly report is on your desk.';
const here = path.dirname(fileURLToPath(import.meta.url));

const link = execFileSync(path.join(here, 'pair-hermes.sh'), ['--print'], { encoding: 'utf8' }).split('\n').find((l) => l.startsWith('dorkbot://'));
if (!link) throw new Error('No sign-in link from pair-hermes.sh');
const rt = new URL(link).searchParams.get('rt');

const call = async (p, body, token) => {
  const res = await fetch(`${relay}/r/admin${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, text, json: () => JSON.parse(text) };
};

const t = await call('/auth/native/refresh', { refresh_token: rt, provider: 'basic' });
if (t.status !== 200) throw new Error(`sign-in via the relay failed: HTTP ${t.status}`);
const token = t.json().access_token;

const sp = await call(`/api/audio/speak?profile=${bot}`, { text: SENTENCE }, token);
console.log(`speak:      HTTP ${sp.status}${sp.status === 200 ? '' : ` ${sp.text.slice(0, 200)}`}`);
if (sp.status !== 200) process.exit(1);
const audio = sp.json();
const dataUrl = audio.data_url;
console.log(`            ${String(dataUrl).slice(0, 22)}… (${Math.round(String(dataUrl).length * 0.75 / 1024)} KB)`);

const mime = /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? 'audio/wav';
const tr = await call(`/api/audio/transcribe?profile=${bot}`, { data_url: dataUrl, mime_type: mime }, token);
console.log(`transcribe: HTTP ${tr.status}${tr.status === 200 ? '' : ` ${tr.text.slice(0, 200)}`}`);
if (tr.status !== 200) process.exit(1);
const heard = String(tr.json().transcript ?? '').trim();
console.log(`            said:  ${SENTENCE}\n            heard: ${heard}`);
const norm = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
let ok = norm(heard) === norm(SENTENCE);

// The headset records webm/opus with MediaRecorder, not the mp3 Piper made: send that too (needs ffmpeg here).
try {
  const dir = mkdtempSync(path.join(tmpdir(), 'vr-voice-'));
  try {
    writeFileSync(path.join(dir, 'in.mp3'), Buffer.from(String(dataUrl).split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'in.mp3'), '-c:a', 'libopus', path.join(dir, 'out.webm')]);
    const webm = `data:audio/webm;base64,${readFileSync(path.join(dir, 'out.webm')).toString('base64')}`;
    const tw = await call(`/api/audio/transcribe?profile=${bot}`, { data_url: webm, mime_type: 'audio/webm' }, token);
    console.log(`transcribe (webm/opus, like the headset): HTTP ${tw.status}${tw.status === 200 ? '' : ` ${tw.text.slice(0, 200)}`}`);
    if (tw.status === 200) {
      const h2 = String(tw.json().transcript ?? '').trim();
      console.log(`            heard: ${h2}`);
      ok = ok && norm(h2) === norm(SENTENCE);
    } else ok = false;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  console.log(`webm check skipped: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
}
process.exit(ok ? 0 : 1);
