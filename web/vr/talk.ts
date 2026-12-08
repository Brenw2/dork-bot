// Pure helpers for talking to several bots at once in the VR office (issue #105; unit-tested in test/vrTalk.test.ts).

/** Hermes rate-limits key reads ("Too many reveal requests", HTTP 429): wait and try again. */
export function isRateLimit(e: unknown): boolean {
  const status = (e as { status?: unknown } | null)?.status;
  const msg = e instanceof Error ? e.message : String(e);
  return status === 429 || /too many|rate.?limit|\b429\b/i.test(msg);
}

/** A short reason for a bubble or the status line: who, and what Hermes said. Never empty. */
export function failureLine(name: string, e: unknown, max = 120): string {
  const msg = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').trim() || 'unknown error';
  const line = `${name}: ${msg}`;
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Hermes never lets a deleted chat's id be created again (409 "session_deleted"), and then answers every send to it
 * with 404. The app's one-chat-per-bot id may be such an id (Chief's was). The office then uses its own chat id.
 */
export const vrSessionId = (base: string) => `${base}-vr`;

export const isGone = (e: unknown) => (e as { status?: unknown } | null)?.status === 404;

export interface ChatLike {
  ensureSession(id: string): Promise<void>;
  sessionRow(id: string): Promise<unknown>;
}

/** The chat id to use: the app's, or the office's own when Hermes says the app's was deleted. */
export async function usableSession(client: ChatLike, base: string): Promise<string> {
  await client.ensureSession(base); // 409 (exists, or deleted) is accepted by ensureSession
  if (await client.sessionRow(base)) return base;
  const own = vrSessionId(base);
  await client.ensureSession(own);
  return own;
}

/** Runs `send` once; if the chat is gone (404), switches to a usable chat id and runs it once more. */
export async function sendWithRepair<T>(
  client: ChatLike,
  session: { id: string; base: string },
  send: (id: string) => Promise<T>,
): Promise<T> {
  try {
    return await send(session.id);
  } catch (e) {
    if (!isGone(e)) throw e;
    session.id = await usableSession(client, session.base);
    return send(session.id);
  }
}

export interface PlayCtl {
  /** True once the play was cut short (you started talking). */
  readonly stopped: boolean;
  /** Register how to cut this play short; it must make the play's promise settle. */
  onStop(fn: () => void): void;
}

/**
 * One voice at a time. Replies queue in the order they arrive; a waiting reply keeps its bubble. While you hold the
 * trigger the queue is held (nothing starts, and what is playing is cut off, so the mic does not hear it).
 */
export class SpeechQueue {
  private tail: Promise<void> = Promise.resolve();
  private current: { stopped: boolean; stop: (() => void) | null } | null = null;
  private held = false;
  private release: (() => void) | null = null;
  private waiting = 0;

  /** Replies waiting for their turn, not counting the one speaking. */
  get queued() {
    return this.waiting;
  }
  get speaking() {
    return this.current !== null;
  }

  /** Runs `play` when every earlier one is done. Resolves (or rejects) with that play only; a failure never blocks the next. */
  enqueue(play: (ctl: PlayCtl) => Promise<void>): Promise<void> {
    this.waiting++;
    const run = this.tail.then(async () => {
      while (this.held) await new Promise<void>((ok) => (this.release = ok));
      this.waiting--;
      const cur = { stopped: false, stop: null as (() => void) | null };
      this.current = cur;
      try {
        await play({
          get stopped() {
            return cur.stopped;
          },
          onStop: (fn) => {
            cur.stop = fn;
            if (cur.stopped) fn();
          },
        });
      } finally {
        this.current = null;
      }
    });
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Cuts off what is speaking now (the next reply then starts, unless held). */
  interrupt() {
    const cur = this.current;
    if (!cur) return;
    cur.stopped = true;
    cur.stop?.();
  }

  /** Hold while you talk: cut off the voice and start nothing new until `hold(false)`. */
  hold(on: boolean) {
    this.held = on;
    if (on) this.interrupt();
    else {
      const r = this.release;
      this.release = null;
      r?.();
    }
  }
}

/** Runs jobs one after another per key (one bot never has two sends at once), and different keys in parallel. */
export class KeyedChain {
  private tails = new Map<string, Promise<unknown>>();
  run<T>(key: string, job: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const next = prev.then(job, job);
    const tail = next.catch(() => undefined);
    this.tails.set(key, tail);
    void tail.then(() => this.tails.get(key) === tail && this.tails.delete(key));
    return next;
  }
}
