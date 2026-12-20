import { describe, expect, it } from 'vitest';
import { branchChat, branchSession, historyBefore, lastTurnOrdinal, turnOrdinal, turnsOf, type ExportedSession } from '@/lib/chatBranch';
import type { FetchResponse } from '@/lib/hermes';
import { ACTION_LABEL, messageActions, newestReplyId, type ActionContext } from '@/lib/messageActions';

function res(status: number, body: unknown = {}): FetchResponse {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, text: async () => text, json: async () => JSON.parse(text), body: null };
}

const SESSION: ExportedSession = {
  id: 'dork-bot-b--abc',
  source: 'api_server',
  model: 'm1',
  title: 'Mets tickets',
  parent_session_id: null,
  ended_at: null,
  message_count: 7,
  messages: [
    { id: 11, session_id: 'dork-bot-b--abc', role: 'user', content: 'find me two seats' },
    { id: 12, session_id: 'dork-bot-b--abc', role: 'assistant', content: 'Row 4?' },
    { id: 13, session_id: 'dork-bot-b--abc', role: 'user', content: '[Routine · Digest · 2026-12-01T08:00]\nall quiet' },
    { id: 14, session_id: 'dork-bot-b--abc', role: 'tool', content: '{}', tool_name: 'search' },
    { id: 15, session_id: 'dork-bot-b--abc', role: 'user', content: '[Image attached at: /tmp/a.png]\n[screenshot]\nwhat is this' },
    { id: 16, session_id: 'dork-bot-b--abc', role: 'assistant', content: 'A ticket.' },
    { id: 17, session_id: 'dork-bot-b--abc', role: 'user', content: 'cheaper please' },
    { id: 18, session_id: 'dork-bot-b--abc', role: 'assistant', content: 'Row 9.' },
  ],
};

describe('turns', () => {
  it('counts only what you sent: not routine notes, not the bot', () => {
    expect(turnsOf(SESSION.messages).map((t) => t.text)).toEqual(['find me two seats', 'what is this', 'cheaper please']);
    expect(turnsOf(SESSION.messages)[1]).toMatchObject({ hasImages: true });
  });
  it('numbers the displayed messages the same way', () => {
    const shown = [
      { id: '11', role: 'user' },
      { id: '12', role: 'assistant' },
      { id: '13', role: 'assistant', routine: {} },
      { id: '15', role: 'user' },
      { id: 'local-3', role: 'user' },
    ];
    expect(turnOrdinal(shown, '11')).toBe(0);
    expect(turnOrdinal(shown, '15')).toBe(1);
    expect(turnOrdinal(shown, 'local-3')).toBe(2);
    expect(turnOrdinal(shown, '12')).toBe(-1);
    expect(lastTurnOrdinal(shown)).toBe(2);
    expect(lastTurnOrdinal([])).toBe(-1);
  });
  it('keeps everything before the chosen turn', () => {
    expect(historyBefore(SESSION.messages, 0)).toEqual([]);
    expect(historyBefore(SESSION.messages, 2)?.map((m) => m.id)).toEqual([11, 12, 13, 14, 15, 16]);
    expect(historyBefore(SESSION.messages, 3)).toBeNull();
  });
});

describe('branchSession', () => {
  it('is a new chat of the same bot with the earlier history, minus ids, title and counters', () => {
    const b = branchSession(SESSION, 2, 'dork-bot-b--new')!;
    expect(b).toMatchObject({ id: 'dork-bot-b--new', source: 'api_server', model: 'm1' });
    expect(b.messages).toHaveLength(6);
    expect(b.messages[0]).toEqual({ role: 'user', content: 'find me two seats' });
    for (const k of ['title', 'parent_session_id', 'ended_at', 'message_count']) expect(k in b).toBe(false);
  });
  it('is null when the message is not there', () => {
    expect(branchSession(SESSION, 9, 'x')).toBeNull();
  });
});

describe('branchChat', () => {
  const api = (calls: { path: string; method?: string; body?: unknown }[], exportRes = res(200, SESSION), importRes = res(200, { ok: true })) =>
    async (path: string, method?: string, body?: unknown) => {
      calls.push({ path, method, body });
      return path.includes('/export') ? exportRes : importRes;
    };

  it('edit: exports, imports the history before the message, and says what to send', async () => {
    const calls: { path: string; method?: string; body?: unknown }[] = [];
    const out = await branchChat(api(calls), 'b', 'dork-bot-b--abc', 2, 'cheaper please', 'cheaper, and aisle', 'dork-bot-b--new');
    expect(out).toEqual({ chat: 'dork-bot-b--new', text: 'cheaper, and aisle' });
    expect(calls[0].path).toBe('/api/sessions/dork-bot-b--abc/export?profile=b');
    expect(calls[1]).toMatchObject({ path: '/api/sessions/import', method: 'POST', body: { profile: 'b', sessions: [{ id: 'dork-bot-b--new' }] } });
    expect((calls[1].body as { sessions: { messages: unknown[] }[] }).sessions[0].messages).toHaveLength(6);
  });
  it('regenerate: sends the stored text again, picture markers included', async () => {
    const out = await branchChat(api([]), 'b', 'dork-bot-b--abc', 1, 'what is this', undefined, 'n');
    expect(out.text).toBe('[Image attached at: /tmp/a.png]\n[screenshot]\nwhat is this');
  });
  it('refuses to edit a message with pictures', async () => {
    await expect(branchChat(api([]), 'b', 'dork-bot-b--abc', 1, 'what is this', 'other', 'n')).rejects.toThrow(/pictures/);
  });
  it('does nothing when the stored message is not the one on screen (another device changed the chat)', async () => {
    const calls: { path: string; method?: string; body?: unknown }[] = [];
    await expect(branchChat(api(calls), 'b', 'dork-bot-b--abc', 2, 'something else', 'x', 'n')).rejects.toThrow(/changed/);
    expect(calls).toHaveLength(1); // only the export; nothing imported
  });
  it('reports a failed export or import in words', async () => {
    await expect(branchChat(api([], res(404, { detail: 'nope' })), 'b', 'c', 0, 'x', 'y', 'n')).rejects.toThrow(/Couldn't read the chat: HTTP 404/);
    await expect(branchChat(api([], res(200, SESSION), res(400, { detail: 'bad' })), 'b', 'c', 2, 'cheaper please', 'y', 'n')).rejects.toThrow(/new version.*HTTP 400/);
  });
});

describe('message actions', () => {
  const base: ActionContext = { mine: false, newestReply: false, busy: false, hasImages: false, stored: true, speakable: true };
  it('a reply: copy, share, read aloud; regenerate only on the newest', () => {
    expect(messageActions(base)).toEqual(['copy', 'share', 'speak']);
    expect(messageActions({ ...base, newestReply: true })).toEqual(['copy', 'share', 'speak', 'regenerate']);
  });
  it('your message: copy, share, edit; no edit with pictures', () => {
    expect(messageActions({ ...base, mine: true })).toEqual(['copy', 'share', 'edit']);
    expect(messageActions({ ...base, mine: true, hasImages: true })).toEqual(['copy', 'share']);
  });
  it('no edit or regenerate while a reply is running, or on a message that is not stored yet', () => {
    expect(messageActions({ ...base, mine: true, busy: true })).toEqual(['copy', 'share']);
    expect(messageActions({ ...base, newestReply: true, busy: true })).toEqual(['copy', 'share', 'speak']);
    expect(messageActions({ ...base, mine: true, stored: false })).toEqual(['copy', 'share']);
  });
  it('a reply with nothing to say aloud has no read aloud', () => {
    expect(messageActions({ ...base, speakable: false })).toEqual(['copy', 'share']);
  });
  it('every action has a label', () => {
    for (const a of ['copy', 'share', 'speak', 'edit', 'regenerate'] as const) expect(ACTION_LABEL[a]).toBeTruthy();
  });
  it('the newest reply is the last thing said, if it is the bot', () => {
    expect(newestReplyId([{ id: '1', role: 'user' }, { id: '2', role: 'assistant' }, { id: '3', role: 'tool' }])).toBe('2');
    expect(newestReplyId([{ id: '1', role: 'assistant' }, { id: '2', role: 'user' }])).toBeNull();
    expect(newestReplyId([{ id: '1', role: 'assistant' }, { id: '2', role: 'assistant', routine: {} }])).toBeNull();
    expect(newestReplyId([])).toBeNull();
  });
});
