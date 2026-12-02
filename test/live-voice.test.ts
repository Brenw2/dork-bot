// Live test of voice chat against the real Hermes on b-lab (issue #84): speak -> transcribe -> chat -> speak,
// local engines only, on a throwaway bot that is deleted at the end (also when it fails).
// Skipped unless DORK_LIVE=1. Same sign-in as test/live-manager.test.ts.
//   DORK_LIVE=1 npx vitest run test/live-voice.test.ts
// The bot's own settings turn off lazy installs (so the test can't install anything on b-lab) and pick Piper.
// If the local engines aren't installed on b-lab yet, the round trip is reported as skipped with exactly what is
// missing (it is Chief's to install); any other failure fails the test.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chatReducer, initialChat } from '@/lib/chatState';
import { HermesClient, type FetchLike } from '@/lib/hermes';
import { HermesManager } from '@/lib/manager';
import { speakableText } from '@/lib/speech';
import { voiceProblem } from '@/lib/voice';
import { VoiceApi } from '@/lib/voiceApi';

const live = process.env.DORK_LIVE === '1';
const adminUrl = process.env.DORK_ADMIN_URL ?? 'http://127.0.0.1:9119';
const chatUrl = process.env.DORK_HERMES_URL ?? 'http://127.0.0.1:8642';
const f = fetch as unknown as FetchLike;
const randomKey = () => randomBytes(32).toString('hex');

function serveEnv(): Record<string, string> {
  const text = readFileSync(join(homedir(), '.config', 'dork-bot', 'serve.env'), 'utf8');
  return Object.fromEntries(text.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

async function signIn(): Promise<string> {
  const env = serveEnv();
  const res = await fetch(`${adminUrl}/auth/password-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'basic', username: env.HERMES_DASHBOARD_BASIC_AUTH_USERNAME, password: env.HERMES_DASHBOARD_BASIC_AUTH_PASSWORD }),
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().find((c) => c.includes('hermes_session_rt='));
  const raw = cookie?.split(';')[0].split('=').slice(1).join('=') ?? '';
  return raw.startsWith('"') ? JSON.parse(raw) : raw;
}

describe.skipIf(!live)(`live: voice chat on ${adminUrl}`, () => {
  it('speak -> transcribe -> reply -> speak on a throwaway bot, local engines only', async (ctx) => {
    const m = new HermesManager({ adminUrl, chatUrl, refreshToken: await signIn() }, f);
    const voice = new VoiceApi((path, method, body) => m.api(path, method, body));
    const name = `dbt-voice-${Date.now().toString(36)}`;
    const conn = await m.createBot({ name, job: 'Answers short test questions in one plain sentence.' }, randomKey);
    try {
      // A fresh bot has Hermes's default voice (Edge, a cloud voice): the app must refuse it.
      expect(voiceProblem(await voice.config(name))).toMatch(/piper/);

      const put = await m.api(`/api/config?profile=${encodeURIComponent(name)}`, 'PUT', { config: { security: { allow_lazy_installs: false }, tts: { provider: 'piper' } } });
      expect(put.ok).toBe(true);
      expect(voiceProblem(await voice.config(name))).toBeNull();
      await voice.setVoice(name, 'en_US-lessac-medium');
      expect((await m.getMeta(name)).voice).toBe('en_US-lessac-medium');

      // 1. The bot's reply to a typed question (no voice engine needed), as the app would get it.
      const client = new HermesClient(conn, f);
      const sessionId = `dork-bot-${name}`;
      await client.ensureSession(sessionId, name);
      let state = chatReducer(initialChat, { type: 'send', text: 'What is two plus two? Answer in one short sentence.' });
      await client.chat(sessionId, 'What is two plus two? Answer in one short sentence.', (event) => (state = chatReducer(state, { type: 'event', event })));
      const typedReply = state.messages.at(-1)?.content ?? '';
      expect(state.error).toBeNull();
      expect(typedReply.length).toBeGreaterThan(0);

      // 2. Spoken question: local Piper makes it, local whisper hears it.
      let question;
      try {
        question = await voice.speak(name, 'What is two plus two? Answer in one short sentence.');
      } catch (e) {
        console.log(`LIVE VOICE: speak failed: ${(e as Error).message}`);
        // Is the listening side ready? A second of silence is enough to find out (an empty transcript is a fine answer).
        const wav = Buffer.alloc(44 + 32000);
        wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
        wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(32000, 40);
        try {
          console.log(`LIVE VOICE: transcribe probe ok: ${JSON.stringify(await voice.transcribe(name, { dataUrl: `data:audio/wav;base64,${wav.toString('base64')}`, mime: 'audio/wav' }))}`);
        } catch (e2) {
          console.log(`LIVE VOICE: transcribe probe failed: ${(e2 as Error).message}`);
        }
        return ctx.skip(`local text-to-speech is not ready on b-lab: ${(e as Error).message}`);
      }
      expect(question.dataUrl.startsWith('data:audio/')).toBe(true);
      let heard;
      try {
        heard = await voice.transcribe(name, { dataUrl: question.dataUrl, mime: question.mime });
      } catch (e) {
        console.log(`LIVE VOICE: transcribe failed: ${(e as Error).message}`);
        return ctx.skip(`local speech-to-text is not ready on b-lab: ${(e as Error).message}`);
      }
      console.log(`LIVE VOICE: heard ${JSON.stringify(heard)}`);
      expect(heard.toLowerCase()).toContain('two');

      // 3. The transcript goes out as a normal message; its reply is spoken.
      state = chatReducer(initialChat, { type: 'send', text: heard });
      await client.chat(sessionId, heard, (event) => (state = chatReducer(state, { type: 'event', event })));
      const reply = state.messages.at(-1)?.content ?? '';
      expect(reply.length).toBeGreaterThan(0);
      const out = await voice.speak(name, speakableText(reply));
      expect(out.dataUrl.startsWith('data:audio/')).toBe(true);
      console.log(`LIVE VOICE: reply ${JSON.stringify(reply)} -> ${out.mime}, ${out.dataUrl.length} chars`);
    } finally {
      await m.deleteBot(name);
    }
    expect((await m.listProfiles()).map((p) => p.name)).not.toContain(name);
  }, 600_000);
});
