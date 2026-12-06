import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRelay } from '../web/vr/relay.mjs';

const closers: Array<() => void> = [];
afterEach(() => closers.splice(0).forEach((c) => c()));

const listen = (s: http.Server | net.Server) =>
  new Promise<number>((ok) => {
    s.listen(0, '127.0.0.1', () => {
      closers.push(() => s.close());
      ok((s.address() as net.AddressInfo).port);
    });
  });

/** A fake Hermes: echoes what it saw, 403s any request that carries an Origin (like the real chat server). */
async function fakeUpstream() {
  const seen: Array<{ url: string; headers: http.IncomingHttpHeaders; body: string }> = [];
  const s = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ url: req.url ?? '', headers: req.headers, body });
      if (req.headers.origin) return void res.writeHead(403).end('cross-origin');
      if (req.url === '/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: one\n\n');
        return void setTimeout(() => res.end('data: two\n\n'), 20);
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, echo: body }));
    });
  });
  return { port: await listen(s), seen };
}

async function relayTo(admin: number, chat: number, extra: Record<string, unknown> = {}) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-dist-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<h1>office</h1>');
  const r = createRelay({ admin: `http://127.0.0.1:${admin}`, chat: `http://127.0.0.1:${chat}`, dist, ...extra });
  return { port: await listen(r), dist };
}

describe('VR relay', () => {
  it('serves the page and the upstream URLs it was started with', async () => {
    const up = await fakeUpstream();
    const { port } = await relayTo(up.port, up.port);
    expect(await (await fetch(`http://127.0.0.1:${port}/`)).text()).toBe('<h1>office</h1>');
    expect(await (await fetch(`http://127.0.0.1:${port}/r/config.json`)).json()).toEqual({ admin: '/r/admin', chat: '/r/chat' });
  });

  it('forwards to each upstream, keeps the bearer token, and drops Origin so the 403 never happens', async () => {
    const a = await fakeUpstream();
    const c = await fakeUpstream();
    const { port } = await relayTo(a.port, c.port);
    const res = await fetch(`http://127.0.0.1:${port}/r/admin/api/profiles?x=1`, { method: 'POST', headers: { authorization: 'Bearer t0k', origin: 'http://127.0.0.1:1', 'content-type': 'application/json' }, body: '{"a":1}' });
    expect(res.status).toBe(200);
    expect((await res.json()).echo).toBe('{"a":1}');
    expect(a.seen[0].url).toBe('/api/profiles?x=1');
    expect(a.seen[0].headers.authorization).toBe('Bearer t0k');
    expect(a.seen[0].headers.origin).toBeUndefined();
    expect(c.seen).toHaveLength(0);
    await fetch(`http://127.0.0.1:${port}/r/chat/v1/x`);
    expect(c.seen[0].url).toBe('/v1/x');
  });

  it('passes a stream through', async () => {
    const up = await fakeUpstream();
    const { port } = await relayTo(up.port, up.port);
    const res = await fetch(`http://127.0.0.1:${port}/r/chat/stream`);
    expect(await res.text()).toBe('data: one\n\ndata: two\n\n');
  });

  it('says 502 in words when the upstream is down', async () => {
    const dead = net.createServer();
    const p = await listen(dead);
    dead.close();
    const { port } = await relayTo(p, p);
    const res = await fetch(`http://127.0.0.1:${port}/r/admin/x`);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/can't reach admin/);
  });

  it('hands the sign-in token over once, only to a page that sends the header', async () => {
    const up = await fakeUpstream();
    const { port } = await relayTo(up.port, up.port, { rt: 'secret-refresh-token' });
    const base = `http://127.0.0.1:${port}/r/link`;
    expect((await fetch(base)).status).toBe(404); // a plain GET (an <img>, a prefetch) gets nothing
    const first = await fetch(base, { headers: { 'x-vr': '1' } });
    expect(await first.json()).toEqual({ rt: 'secret-refresh-token' });
    expect((await fetch(base, { headers: { 'x-vr': '1' } })).status).toBe(404); // gone after one read
  });

  it('refuses a request whose Host is not loopback (DNS rebinding)', async () => {
    const up = await fakeUpstream();
    const { port } = await relayTo(up.port, up.port);
    const status = await new Promise<number>((ok) => {
      http.get({ host: '127.0.0.1', port, path: '/r/config.json', headers: { host: 'evil.example:80' } }, (r) => ok(r.statusCode ?? 0));
    });
    expect(status).toBe(421);
  });

  it('does not serve files outside dist', async () => {
    const up = await fakeUpstream();
    const { port } = await relayTo(up.port, up.port);
    const res = await fetch(`http://127.0.0.1:${port}/..%2f..%2fetc%2fpasswd`);
    expect([403, 404]).toContain(res.status);
  });

  it('reaches the upstream through a SOCKS5 proxy by host name', async () => {
    const up = await fakeUpstream();
    const asked: string[] = [];
    const proxy = net.createServer((c) => {
      c.once('data', () => {
        c.write(Buffer.from([5, 0]));
        c.once('data', (req) => {
          const host = req.subarray(5, 5 + req[4]).toString();
          asked.push(`${host}:${req.readUInt16BE(5 + req[4])}`);
          const t = net.connect(up.port, '127.0.0.1', () => {
            c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
            c.pipe(t);
            t.pipe(c);
          });
        });
      });
    });
    const pp = await listen(proxy);
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-dist-'));
    const r = createRelay({ admin: 'http://b-lab.example.ts.net:8443', chat: 'http://b-lab.example.ts.net', dist, socks: { host: '127.0.0.1', port: pp } });
    const port = await listen(r);
    const res = await fetch(`http://127.0.0.1:${port}/r/admin/ping`);
    expect(res.status).toBe(200);
    expect(asked).toEqual(['b-lab.example.ts.net:8443']);
    expect(up.seen[0].url).toBe('/ping');
  });
});
