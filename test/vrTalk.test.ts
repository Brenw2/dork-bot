import { describe, expect, it } from 'vitest';
import { KeyedChain, SpeechQueue, failureLine, isRateLimit, sendWithRepair, usableSession, vrSessionId } from '../web/vr/talk';
import { HermesError } from '../lib/hermes';

const tick = () => new Promise((ok) => setTimeout(ok, 0));
const gate = () => {
  let open!: () => void;
  const p = new Promise<void>((ok) => (open = ok));
  return { p, open };
};

describe('VR talk: rate limits and reasons', () => {
  it('recognises Hermes rate limits by status or words', () => {
    expect(isRateLimit(new HermesError("Couldn't read chief's key: Too many reveal requests", 429))).toBe(true);
    expect(isRateLimit(new Error('HTTP 429'))).toBe(true);
    expect(isRateLimit(new Error('Rate limit exceeded'))).toBe(true);
    expect(isRateLimit(new HermesError('Chat failed: HTTP 404', 404))).toBe(false);
  });
  it('names the bot and the reason, and stays short', () => {
    expect(failureLine('Chief', new Error('Chat failed: HTTP 404 {}'))).toBe('Chief: Chat failed: HTTP 404 {}');
    expect(failureLine('Chief', new Error(''))).toBe('Chief: unknown error');
    expect(failureLine('Chief', new Error('x'.repeat(500))).length).toBeLessThanOrEqual(120);
  });
});

function fakeClient(opts: { rows: Record<string, unknown> }) {
  const created: string[] = [];
  return {
    created,
    async ensureSession(id: string) {
      created.push(id);
      if (!(id in opts.rows)) opts.rows[id] = {}; // a new id is created; a deleted one would stay 409 (not in rows)
    },
    async sessionRow(id: string) {
      return opts.rows[id] ?? null;
    },
  };
}

describe('VR talk: a deleted chat (the Chief failure)', () => {
  it('keeps the app chat when it exists', async () => {
    const c = fakeClient({ rows: { 'dork-bot-chief': {} } });
    expect(await usableSession(c, 'dork-bot-chief')).toBe('dork-bot-chief');
    expect(c.created).toEqual(['dork-bot-chief']);
  });
  it('uses the office chat when Hermes will not recreate the app chat', async () => {
    const rows: Record<string, unknown> = {};
    const c = {
      created: [] as string[],
      async ensureSession(id: string) {
        c.created.push(id);
        if (id === 'dork-bot-chief') return; // 409 session_deleted, swallowed by ensureSession
        rows[id] = {};
      },
      async sessionRow(id: string) {
        return rows[id] ?? null;
      },
    };
    expect(await usableSession(c, 'dork-bot-chief')).toBe(vrSessionId('dork-bot-chief'));
    expect(c.created).toEqual(['dork-bot-chief', 'dork-bot-chief-vr']);
  });
  it('retries a send once on 404 with the repaired id, and passes other errors on', async () => {
    const c = fakeClient({ rows: {} });
    const session = { id: 'dork-bot-chief', base: 'dork-bot-chief' };
    const seen: string[] = [];
    const out = await sendWithRepair(c, session, async (id) => {
      seen.push(id);
      if (seen.length === 1) throw new HermesError('Chat failed: HTTP 404', 404);
      return 'ok';
    });
    expect(out).toBe('ok');
    expect(seen).toHaveLength(2);
    await expect(sendWithRepair(c, session, async () => Promise.reject(new HermesError('boom', 500)))).rejects.toThrow('boom');
    // a second 404 is shown, not looped on
    await expect(sendWithRepair(c, session, async () => Promise.reject(new HermesError('gone', 404)))).rejects.toThrow('gone');
  });
});

describe('VR talk: one voice at a time', () => {
  it('plays replies in arrival order, never two at once', async () => {
    const q = new SpeechQueue();
    const log: string[] = [];
    const a = gate();
    const b = gate();
    const pa = q.enqueue(async () => {
      log.push('a start');
      await a.p;
      log.push('a end');
    });
    const pb = q.enqueue(async () => {
      log.push('b start');
      await b.p;
      log.push('b end');
    });
    await tick();
    expect(log).toEqual(['a start']);
    expect(q.queued).toBe(1);
    expect(q.speaking).toBe(true);
    a.open();
    await pa;
    await tick();
    expect(log).toEqual(['a start', 'a end', 'b start']);
    b.open();
    await pb;
    expect(q.queued).toBe(0);
    expect(q.speaking).toBe(false);
  });
  it('a failing reply does not block the next one', async () => {
    const q = new SpeechQueue();
    const first = q.enqueue(async () => {
      throw new Error('audio failed');
    });
    const ran: string[] = [];
    const second = q.enqueue(async () => void ran.push('second'));
    await expect(first).rejects.toThrow('audio failed');
    await second;
    expect(ran).toEqual(['second']);
  });
  it('holding (you talk) cuts off the voice and starts nothing until you let go', async () => {
    const q = new SpeechQueue();
    const log: string[] = [];
    const p1 = q.enqueue(
      (ctl) =>
        new Promise<void>((ok) => {
          log.push('1 start');
          ctl.onStop(() => {
            log.push('1 cut');
            ok();
          });
        }),
    );
    await tick();
    const p2 = q.enqueue(async () => void log.push('2'));
    q.hold(true);
    await p1;
    await tick();
    expect(log).toEqual(['1 start', '1 cut']);
    q.hold(false);
    await p2;
    expect(log).toEqual(['1 start', '1 cut', '2']);
  });
});

describe('VR talk: each bot independent', () => {
  it('runs different bots in parallel and one bot in order', async () => {
    const chain = new KeyedChain();
    const log: string[] = [];
    const g = gate();
    const chief1 = chain.run('chief', async () => {
      log.push('chief1 start');
      await g.p;
      log.push('chief1 end');
    });
    const chief2 = chain.run('chief', async () => void log.push('chief2'));
    const design = chain.run('design', async () => void log.push('design'));
    await design;
    expect(log).toEqual(['chief1 start', 'design']); // design is not blocked by chief's slow reply
    g.open();
    await Promise.all([chief1, chief2]);
    expect(log).toEqual(['chief1 start', 'design', 'chief1 end', 'chief2']);
  });
  it('a failed send does not block that bot next time', async () => {
    const chain = new KeyedChain();
    await expect(chain.run('chief', async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await chain.run('chief', async () => 'fine')).toBe('fine');
  });
});
