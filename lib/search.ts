// Search across all chats and bots (issue #112). Hermes does the finding: `hermes serve` has
// GET /api/sessions/search?q=…&profile=<bot>, full-text over every message (plus chat titles and ids), one
// bot's profile at a time. This asks every bot at once, keeps the app chats, and turns the rows into results.
// Opening a result lands on the message: the screen scrolls to the first message that has the search words
// (findMessageIndex). Plain TypeScript with an injected `api`, so it's unit-tested.
import { cleanPreview, isBotChat } from './chats';
import type { ChatMessage, FetchResponse } from './hermes';

type Api = (path: string, method?: string, body?: unknown) => Promise<FetchResponse>;

export interface SearchHit {
  bot: string;
  chat: string;
  /** The chat's title, else how it starts. */
  title: string;
  /** The matching text with the matched words marked: plain pieces and `hit` pieces. */
  snippet: { text: string; hit: boolean }[];
  /** Whose message it is; null when only the chat's title (or id) matched. */
  role: 'user' | 'assistant' | null;
  lastActive: number;
}

export const MIN_QUERY = 2;

interface RawHit {
  id?: unknown;
  session_id?: unknown;
  title?: unknown;
  snippet?: unknown;
  role?: unknown;
  preview?: unknown;
  last_active?: unknown;
  started_at?: unknown;
  session_started?: unknown;
}

/** Hermes marks matched words as `>>>word<<<` in a snippet. */
export function splitSnippet(snippet: string): { text: string; hit: boolean }[] {
  const out: { text: string; hit: boolean }[] = [];
  const re = />>>([\s\S]*?)<<</g;
  let last = 0;
  for (let m = re.exec(snippet); m; m = re.exec(snippet)) {
    if (m.index > last) out.push({ text: snippet.slice(last, m.index), hit: false });
    out.push({ text: m[1], hit: true });
    last = m.index + m[0].length;
  }
  if (last < snippet.length) out.push({ text: snippet.slice(last), hit: false });
  return out.map((p) => ({ ...p, text: p.text.replace(/\s+/g, ' ') })).filter((p) => p.text !== '');
}

/** One bot's search rows as results (only that bot's app chats; routine runs and terminal sessions are left out). */
export function toHits(bot: string, rows: RawHit[]): SearchHit[] {
  const out: SearchHit[] = [];
  for (const r of rows) {
    const id = typeof r.session_id === 'string' ? r.session_id : typeof r.id === 'string' ? r.id : '';
    if (!id || !isBotChat(bot, id)) continue;
    const title = typeof r.title === 'string' && r.title.trim() && r.title !== `Dork Bot: ${bot}` ? r.title.trim() : cleanPreview(typeof r.preview === 'string' ? r.preview : '') || 'New chat';
    const snippet = splitSnippet(typeof r.snippet === 'string' ? r.snippet : '');
    const last = typeof r.last_active === 'number' ? r.last_active : typeof r.session_started === 'number' ? r.session_started : typeof r.started_at === 'number' ? r.started_at : 0;
    const role = r.role === 'user' || r.role === 'assistant' ? r.role : null;
    out.push({ bot, chat: id, title, snippet, role, lastActive: last });
  }
  return out;
}

/** Newest chat first. */
export function sortHits(hits: SearchHit[]): SearchHit[] {
  return [...hits].sort((a, b) => b.lastActive - a.lastActive);
}

export interface SearchResult {
  hits: SearchHit[];
  /** Bots that couldn't be searched, with why: shown as a line, never hidden. */
  failed: { bot: string; message: string }[];
}

/** Searches every bot. A bot that fails doesn't stop the others. */
export async function searchAll(api: Api, bots: string[], query: string, limit = 20): Promise<SearchResult> {
  const q = query.trim();
  if (q.length < MIN_QUERY) return { hits: [], failed: [] };
  const hits: SearchHit[] = [];
  const failed: SearchResult['failed'] = [];
  await Promise.all(
    bots.map(async (bot) => {
      try {
        const res = await api(`/api/sessions/search?q=${encodeURIComponent(q)}&profile=${encodeURIComponent(bot)}&limit=${limit}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { results?: RawHit[] };
        hits.push(...toHits(bot, body.results ?? []));
      } catch (e) {
        failed.push({ bot, message: (e as Error).message });
      }
    }),
  );
  return { hits: sortHits(hits), failed };
}

/** The words to look for in the opened chat: the query's words, quotes dropped. */
export function queryWords(query: string): string[] {
  return query
    .replace(/"/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 0);
}

/**
 * Where in the opened chat the search should land: the index of the first row whose message has every word of
 * the query (else any of them). `rows` is the chat's messages oldest first. -1: no message has them (a title match).
 */
export function findMessageIndex(messages: Pick<ChatMessage, 'role' | 'content'>[], query: string): number {
  const words = queryWords(query);
  if (!words.length) return -1;
  const has = (m: Pick<ChatMessage, 'role' | 'content'>, all: boolean) => {
    if (m.role === 'tool') return false;
    const t = m.content.toLowerCase();
    return all ? words.every((w) => t.includes(w)) : words.some((w) => t.includes(w));
  };
  const all = messages.findIndex((m) => has(m, true));
  return all >= 0 ? all : messages.findIndex((m) => has(m, false));
}

export type SearchRoute =
  | { pathname: '/chat/[bot]'; params: { bot: string; chat: string; find: string; n: string } }
  | { pathname: '/'; params: { bot: string; chat: string; find: string; n: string } };

/**
 * Where a tapped result goes: the chat at that message. Two panes: the chat opens in the right pane;
 * otherwise the chat screen. `n` changes on every tap, so tapping the same result again lands on it again.
 */
export function searchRoute(hit: Pick<SearchHit, 'bot' | 'chat'>, query: string, twoPane: boolean, nonce: string): SearchRoute {
  const params = { bot: hit.bot, chat: hit.chat, find: query.trim(), n: nonce };
  return twoPane ? { pathname: '/', params } : { pathname: '/chat/[bot]', params };
}
