import { describe, expect, it } from 'vitest';
import type { FetchResponse } from '@/lib/hermes';
import { findMessageIndex, queryWords, searchAll, searchRoute, splitSnippet, toHits } from '@/lib/search';

describe('searchRoute', () => {
  const hit = { bot: 'b', chat: 'dork-bot-b--x' };
  it('one pane: the chat screen; two panes: the right pane. Both carry the words and the tap nonce', () => {
    expect(searchRoute(hit, ' two seats ', false, '7')).toEqual({ pathname: '/chat/[bot]', params: { bot: 'b', chat: 'dork-bot-b--x', find: 'two seats', n: '7' } });
    expect(searchRoute(hit, 'seats', true, '8')).toEqual({ pathname: '/', params: { bot: 'b', chat: 'dork-bot-b--x', find: 'seats', n: '8' } });
  });
});

function res(status: number, body: unknown = {}): FetchResponse {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, text: async () => text, json: async () => JSON.parse(text), body: null };
}

describe('splitSnippet', () => {
  it("splits Hermes's >>>match<<< marks into plain and hit pieces", () => {
    expect(splitSnippet('...two >>>seats<<< near\nthe aisle')).toEqual([
      { text: '...two ', hit: false },
      { text: 'seats', hit: true },
      { text: ' near the aisle', hit: false },
    ]);
    expect(splitSnippet('')).toEqual([]);
    expect(splitSnippet('no marks')).toEqual([{ text: 'no marks', hit: false }]);
  });
});

describe('toHits', () => {
  const rows = [
    { session_id: 'dork-bot-b--x1', title: 'Mets tickets', snippet: 'two >>>seats<<<', role: 'user', last_active: 200 },
    { session_id: 'dork-bot-b', title: 'Dork Bot: b', snippet: '>>>seats<<< left', role: 'assistant', preview: 'hello there', last_active: 100 },
    { session_id: 'local-cron-1', title: 'digest', snippet: '>>>seats<<<', role: 'assistant', last_active: 300 },
    { session_id: 'dork-bot-other--y', title: 'Not this bot', snippet: '>>>seats<<<', role: 'user', last_active: 400 },
    { id: 'dork-bot-b--t', title: 'Seats', preview: 'x', last_active: 50 },
  ];
  it("keeps only this bot's app chats, names them like the chat list, and finds who said it", () => {
    const hits = toHits('b', rows);
    expect(hits.map((h) => h.chat)).toEqual(['dork-bot-b--x1', 'dork-bot-b', 'dork-bot-b--t']);
    expect(hits[0]).toMatchObject({ bot: 'b', title: 'Mets tickets', role: 'user', lastActive: 200 });
    expect(hits[1].title).toBe('hello there'); // the old default title doesn't count
    expect(hits[2]).toMatchObject({ role: null, snippet: [] }); // a title match has no message
  });
});

describe('searchAll', () => {
  it('asks every bot, merges newest first, and reports a bot that failed', async () => {
    const calls: string[] = [];
    const api = async (path: string) => {
      calls.push(path);
      if (path.includes('profile=a')) return res(200, { results: [{ session_id: 'dork-bot-a', title: 'A chat', snippet: '>>>hi<<<', role: 'user', last_active: 10 }] });
      if (path.includes('profile=b')) return res(200, { results: [{ session_id: 'dork-bot-b', title: 'B chat', snippet: '>>>hi<<<', role: 'assistant', last_active: 20 }] });
      return res(500);
    };
    const out = await searchAll(api, ['a', 'b', 'c'], ' hi there ');
    expect(out.hits.map((h) => h.bot)).toEqual(['b', 'a']);
    expect(out.failed).toEqual([{ bot: 'c', message: 'HTTP 500' }]);
    expect(calls).toContain('/api/sessions/search?q=hi%20there&profile=a&limit=20');
  });
  it('does not ask for a query that is too short', async () => {
    const api = async () => {
      throw new Error('should not be called');
    };
    expect(await searchAll(api, ['a'], ' h ')).toEqual({ hits: [], failed: [] });
  });
});

describe('landing on the message', () => {
  const msgs = [
    { role: 'user' as const, content: 'find me two seats' },
    { role: 'assistant' as const, content: 'Row 4, near the aisle.' },
    { role: 'tool' as const, content: 'seats aisle' },
    { role: 'user' as const, content: 'Seats on the AISLE please' },
  ];
  it('words come from the query, quotes dropped', () => {
    expect(queryWords('"two seats"  Aisle')).toEqual(['two', 'seats', 'aisle']);
  });
  it('picks the first message with every word, ignoring tool rows and case', () => {
    expect(findMessageIndex(msgs, 'aisle seats')).toBe(3);
    expect(findMessageIndex(msgs, 'seats')).toBe(0);
  });
  it('falls back to a message with any word, and is -1 when none has them', () => {
    expect(findMessageIndex(msgs, 'row zebra')).toBe(1);
    expect(findMessageIndex(msgs, 'zebra')).toBe(-1);
    expect(findMessageIndex(msgs, '  ')).toBe(-1);
  });
});
