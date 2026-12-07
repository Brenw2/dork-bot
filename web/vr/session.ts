// Pure helpers for the VR office spike page (unit-tested in test/vrSpike.test.ts).
import type { WorkItem } from '@/lib/work';
import { statusLabel, workingOnLine } from '@/lib/work';
import type { Mood } from '@/lib/sprites';

/** What the page needs to sign in: the same `dorkbot://connect` fields the app takes (lib/pairing.ts). */
export interface VrLink {
  /** Only when the page is not served by the local relay (the relay supplies both). */
  admin?: string;
  chat?: string;
  rt: string;
}

/** Reads `#rt=…` (and optionally `&admin=…&chat=…`); a URL fragment is never sent to a server. Null when invalid. */
export function parseHash(hash: string): VrLink | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const admin = p.get('admin')?.trim() ?? '';
  const chat = p.get('chat')?.trim() ?? '';
  const rt = p.get('rt')?.trim() ?? '';
  if (rt.length < 16) return null;
  if ((admin && !/^https?:\/\//i.test(admin)) || (chat && !/^https?:\/\//i.test(chat))) return null;
  return { ...(admin ? { admin } : {}), ...(chat ? { chat } : {}), rt };
}

/** How long a speech bubble stays after the voice ends (Design: about 8 s). */
export const BUBBLE_MS = 8000;

/** The bubble shows the first lines; code and links are not shown (Design: "Code in your panel"). */
export function bubbleText(reply: string, max = 140): string {
  const plain = reply.replace(/```[\s\S]*?```/g, ' Code in your panel. ').replace(/https?:\/\/\S+/g, 'link').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).trimEnd()}… Full reply in the chat.`;
}

export interface MonitorState {
  /** Pill word. */
  pill: string;
  /** Big line. */
  title: string;
  /** Small line, or empty. */
  detail: string;
  mood: Mood;
}

/** The monitor's content from the bot's Work list (lib/work.ts) and whether we are mid-conversation. */
export function monitorState(work: WorkItem[] | null, opts: { thinking: boolean; talking: boolean; error: string | null }): MonitorState {
  if (opts.error) return { pill: 'Error', title: opts.error, detail: '', mood: 'error' };
  const running = work?.find((w) => w.status === 'working') ?? null;
  const latest = work?.[0] ?? null;
  const mood: Mood = opts.talking ? 'talking' : opts.thinking ? 'thinking' : running ? 'working' : 'idle';
  if (running) return { pill: opts.thinking ? 'Thinking' : 'Working', title: workingOnLine(running.title), detail: running.outcome, mood };
  const pill = opts.thinking ? 'Thinking' : 'Idle';
  if (work === null) return { pill, title: 'Loading Work…', detail: '', mood };
  if (!latest) return { pill, title: 'Nothing in Work', detail: '', mood };
  return { pill, title: 'Nothing in Work', detail: `Last: ${latest.title} (${statusLabel(latest.status)})`, mood };
}
