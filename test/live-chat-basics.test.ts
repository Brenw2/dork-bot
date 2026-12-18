// Live test of chat basics against the real Hermes on b-lab (issue #112): go back to a message (edit / regenerate)
// by export + import, hide the old chat, and search. A throwaway bot (dbt-*) that is deleted at the end, also when
// it fails. No model is called: the history is imported ready-made. Skipped unless DORK_LIVE=1.
//   DORK_LIVE=1 npx vitest run test/live-chat-basics.test.ts
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { branchChat, hideChat, requestId } from '@/lib/chatBranch';
import { HermesClient, type FetchLike } from '@/lib/hermes';
import { HermesManager } from '@/lib/manager';
import { findMessageIndex, searchAll } from '@/lib/search';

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

describe.skipIf(!live)(`live: chat basics on ${adminUrl}`, () => {
  it('goes back to a message, hides the old chat and finds text across chats', async () => {
    const m = new HermesManager({ adminUrl, chatUrl, refreshToken: await signIn() }, f);
    const api = (path: string, method?: string, body?: unknown) => m.api(path, method, body);
    const name = `dbt-basics-${Date.now().toString(36)}`;
    const conn = await m.createBot({ name, job: 'Answers short test questions in one plain sentence.' }, randomKey);
    try {
      const client = new HermesClient(conn, f);
      const old = `dork-bot-${name}--seed1`;
      const t = Date.now() / 1000;
      const seed = {
        id: old,
        source: 'api_server',
        started_at: t - 100,
        messages: [
          { role: 'user', content: 'zebrafinch question one', timestamp: t - 90 },
          { role: 'assistant', content: 'Answer one.', timestamp: t - 80 },
          { role: 'user', content: 'second question', timestamp: t - 70 },
          { role: 'assistant', content: 'Answer two.', timestamp: t - 60 },
        ],
      };
      const imp = await api('/api/sessions/import', 'POST', { profile: name, request_id: requestId(), expected_revision: 0, sessions: [seed] });
      expect(imp.ok, `import: ${imp.status} ${await imp.text()}`).toBe(true);
      expect((await client.messages(old)).map((x) => x.content)).toEqual(['zebrafinch question one', 'Answer one.', 'second question', 'Answer two.']);

      // Edit the second message: the new chat has the first exchange only.
      const branch = await branchChat(api, name, old, 1, 'second question', 'edited question');
      expect(branch.text).toBe('edited question');
      const kept = await client.messages(branch.chat);
      expect(kept.map((x) => x.content)).toEqual(['zebrafinch question one', 'Answer one.']);
      // ... and it is a chat of the app: Hermes lists it.
      expect((await client.listChats()).map((c) => c.id)).toContain(branch.chat);
      // The old one is untouched.
      expect(await client.messages(old)).toHaveLength(4);

      // Regenerate the last reply = go back to the same message and send it again.
      const again = await branchChat(api, name, old, 1, 'second question');
      expect(again.text).toBe('second question');

      // Hide the old chat: gone from the list, still on Hermes.
      await hideChat(api, name, old);
      const listed = (await client.listChats()).map((c) => c.id);
      expect(listed).not.toContain(old);
      expect(listed).toContain(branch.chat);
      expect(await client.messages(old)).toHaveLength(4);

      // Search: the word is in the first message of the new chat (and the again chat), found by FTS.
      const found = await searchAll(api, [name], 'zebrafinch');
      expect(found.failed).toEqual([]);
      const chats = found.hits.map((h) => h.chat);
      expect(chats).toContain(branch.chat);
      const hit = found.hits.find((h) => h.chat === branch.chat)!;
      expect(hit.snippet.some((p) => p.hit && /zebrafinch/i.test(p.text))).toBe(true);
      expect(findMessageIndex(kept, 'zebrafinch')).toBe(0);
    } finally {
      await m.deleteBot(name);
    }
  }, 120_000);
});
