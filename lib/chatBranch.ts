// Edit and resend, and regenerate (issue #112).
//
// What Hermes's session API can do (checked in hermes-agent, api_server.py and web_routers/sessions.py):
//   - POST /api/sessions/{id}/fork copies the WHOLE session; there is no "up to message N".
//   - There is no call that deletes or truncates messages, and the chat call always continues the stored history.
//   - `hermes serve` can export a session (GET /api/sessions/{id}/export) and import one (POST /api/sessions/import).
// So "go back to message N" is: export the chat, keep everything before that message, import it as a new chat
// (same bot, same model), send the new text there, and hide the old chat (reversible, nothing is deleted). The
// chat you were in is replaced by the branch. Plain TypeScript with an injected `api`, so it's unit-tested.
import { HermesError, type FetchResponse } from './hermes';
import { parseRoutineNote } from './routineNotes';
import { splitStoredImages } from './attachments';
import { newChatId } from './chats';

type Api = (path: string, method?: string, body?: unknown) => Promise<FetchResponse>;

export interface RawMessage {
  role?: string;
  content?: unknown;
  [key: string]: unknown;
}
export interface ExportedSession {
  id: string;
  messages: RawMessage[];
  [key: string]: unknown;
}

/** Whether a stored message is one of Brennan's own turns (the ones the chat draws as bubbles). */
function isTurn(m: RawMessage): m is RawMessage & { content: string } {
  return m.role === 'user' && typeof m.content === 'string' && m.content !== '' && !parseRoutineNote(m.content);
}

/** The turns you sent, oldest first, as the chat shows them: text, and whether they carried pictures. */
export function turnsOf(raw: RawMessage[]): { text: string; hasImages: boolean; content: string }[] {
  return raw.filter(isTurn).map((m) => {
    const { text, images } = splitStoredImages(m.content);
    return { text, hasImages: images.length > 0, content: m.content };
  });
}

/** Which of your messages (0 = the first) the displayed message is, counting only what you sent. -1: not one of them. */
export function turnOrdinal(shown: { id: string; role: string; routine?: unknown }[], id: string): number {
  let n = -1;
  for (const m of shown) {
    if (m.role !== 'user' || m.routine) continue;
    n += 1;
    if (m.id === id) return n;
  }
  return -1;
}

/** The ordinal of your newest message, or -1. */
export function lastTurnOrdinal(shown: { role: string; routine?: unknown }[]): number {
  return shown.filter((m) => m.role === 'user' && !m.routine).length - 1;
}

/** Everything before your turn number `ordinal`, or null when the chat has no such turn. */
export function historyBefore(raw: RawMessage[], ordinal: number): RawMessage[] | null {
  let n = -1;
  for (let i = 0; i < raw.length; i++) {
    if (!isTurn(raw[i])) continue;
    n += 1;
    if (n === ordinal) return raw.slice(0, i);
  }
  return null;
}

/**
 * The session to import: the old one's settings and the history before turn `ordinal`, under a new id. Row ids
 * and counters are dropped (Hermes numbers them again), the title is left for Hermes, and it isn't linked to
 * the old one as a branch (Hermes hides linked sessions from the list).
 */
export function branchSession(session: ExportedSession, ordinal: number, newId: string): ExportedSession | null {
  const history = historyBefore(session.messages ?? [], ordinal);
  if (!history) return null;
  const { id: _id, title: _title, parent_session_id: _parent, ended_at: _ended, end_reason: _reason, message_count: _count, tool_call_count: _tools, timings: _timings, messages: _messages, ...rest } = session;
  return {
    ...rest,
    id: newId,
    source: typeof session.source === 'string' && session.source ? session.source : 'api_server',
    messages: history.map(({ id: _rowId, session_id: _sid, ...m }) => m),
  };
}

export interface Branch {
  /** The new chat's id: open it, then send `text` there. */
  chat: string;
  /** What to send: the message as it was stored (with its picture markers), or the edit. */
  text: string;
}

async function failure(what: string, res: FetchResponse): Promise<HermesError> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 200);
  } catch {
    // no body
  }
  return new HermesError(`${what}: HTTP ${res.status} ${detail}`.trim(), res.status);
}

/**
 * Goes back to your message number `ordinal` in `chat`. `edit` is the new text (an edit); without it, the
 * message is sent again as it was (regenerate). `expect` is the text the screen shows for that message: if the
 * stored one differs, the chat changed under us (another device), and nothing is done.
 */
export async function branchChat(api: Api, bot: string, chat: string, ordinal: number, expect: string, edit?: string, newId = newChatId(bot)): Promise<Branch> {
  const profile = encodeURIComponent(bot);
  const exp = await api(`/api/sessions/${encodeURIComponent(chat)}/export?profile=${profile}`);
  if (!exp.ok) throw await failure("Couldn't read the chat", exp);
  const session = (await exp.json()) as ExportedSession;
  const turn = turnsOf(session.messages ?? [])[ordinal];
  if (!turn || turn.text.trim() !== expect.trim()) throw new HermesError('This chat changed on another device. Reopen it and try again.');
  if (edit !== undefined && turn.hasImages) throw new HermesError("Messages with pictures can't be edited yet. Send a new one.");
  const payload = branchSession(session, ordinal, newId);
  if (!payload) throw new HermesError('Could not find that message.');
  const imp = await api('/api/sessions/import', 'POST', { profile: bot, request_id: requestId(), expected_revision: 0, sessions: [payload] });
  if (!imp.ok) throw await failure("Couldn't start the new version of the chat", imp);
  return { chat: newId, text: edit !== undefined ? edit : turn.content };
}

/** A fresh id for one change: Hermes uses it to tell a repeated request from a new one. */
export function requestId(rand: () => number = Math.random): string {
  return Array.from({ length: 4 }, () => Math.floor(rand() * 0x100000000).toString(16).padStart(8, '0')).join('');
}

/**
 * Hides a chat from the chat list (not deleted: it stays on Hermes and can be unhidden there). Hermes's
 * session changes carry the revision they were made against, so the current one is read first.
 */
export async function hideChat(api: Api, bot: string, chat: string): Promise<void> {
  const snap = await api(`/api/sessions/${encodeURIComponent(chat)}/mutation-snapshot?profile=${encodeURIComponent(bot)}`);
  if (!snap.ok) throw await failure("Couldn't read the old chat", snap);
  const { runtime_revision: revision } = (await snap.json()) as { runtime_revision?: unknown };
  const res = await api(`/api/sessions/${encodeURIComponent(chat)}`, 'PATCH', { profile: bot, hidden: true, request_id: requestId(), expected_revision: typeof revision === 'number' ? revision : 0 });
  if (!res.ok) throw await failure("Couldn't hide the old chat", res);
}
