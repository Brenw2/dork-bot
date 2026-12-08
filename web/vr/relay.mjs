// Local relay for the VR office (docs/VR-SPIKE.md). Plain Node, no dependencies, so it also runs on the
// Frame with the app's own Electron as Node (ELECTRON_RUN_AS_NODE=1). It does two things:
//   1. serves the built page (dist-vr/) on http://127.0.0.1:<port> (localhost is a secure context, so WebXR
//      and the microphone work with no browser flag);
//   2. forwards /r/admin/* to `hermes serve` and /r/chat/* to the gateway, like the desktop app's main
//      process does. The browser then only talks to its own origin: no CORS, no --disable-web-security.
// The two upstream URLs come from this process's own arguments, never from a request, so it is not an open
// proxy. It listens on 127.0.0.1 only. Tokens travel in the request headers the page sends and are never
// stored or logged here. Optional: --socks host:port (a SOCKS5 proxy, e.g. the Frame's Tailscale userspace
// proxy 127.0.0.1:1055) and --resolve <ip> (pin the upstream host to an IP, for b-lab, which can't resolve
// its own Tailscale name).
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'host', 'origin', 'referer', 'cookie']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** Opens a TCP tunnel to host:port through a SOCKS5 proxy (no auth, domain-name addressing). */
export function socks5Connect(proxy, host, port) {
  return new Promise((resolve, reject) => {
    const [ph, pp] = [proxy.host, proxy.port];
    const sock = net.connect(pp, ph);
    let stage = 0;
    let buf = Buffer.alloc(0);
    const fail = (e) => {
      sock.destroy();
      reject(e instanceof Error ? e : new Error(String(e)));
    };
    sock.once('error', fail);
    sock.on('connect', () => sock.write(Buffer.from([5, 1, 0])));
    sock.on('data', function onData(chunk) {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 0) {
        if (buf.length < 2) return;
        if (buf[0] !== 5 || buf[1] !== 0) return fail(new Error('SOCKS5 proxy refused the handshake'));
        buf = buf.subarray(2);
        stage = 1;
        const h = Buffer.from(host);
        sock.write(Buffer.concat([Buffer.from([5, 1, 0, 3, h.length]), h, Buffer.from([port >> 8, port & 255])]));
      }
      if (stage === 1) {
        if (buf.length < 5) return;
        const need = 4 + (buf[3] === 1 ? 4 : buf[3] === 4 ? 16 : 1 + buf[4]) + 2;
        if (buf.length < need) return;
        if (buf[1] !== 0) return fail(new Error(`SOCKS5 connect to ${host}:${port} failed (code ${buf[1]})`));
        sock.off('data', onData);
        sock.off('error', fail);
        const rest = buf.subarray(need);
        if (rest.length) sock.unshift(rest);
        resolve(sock);
      }
    });
  });
}

function agentFor(url, { socks, resolve }) {
  const secure = url.protocol === 'https:';
  const Base = secure ? https.Agent : http.Agent;
  class Via extends Base {
    createConnection(options, cb) {
      const host = options.host ?? url.hostname;
      const port = Number(options.port) || (secure ? 443 : 80);
      if (socks) {
        socks5Connect(socks, host, port)
          .then((s) => cb(null, secure ? tls.connect({ socket: s, servername: host }) : s))
          .catch((e) => cb(e));
        return undefined;
      }
      const target = { ...options, host: resolve && host === url.hostname ? resolve : host, servername: host };
      return secure ? tls.connect(target) : net.connect(target);
    }
  }
  return new Via({ keepAlive: true });
}

/**
 * Builds the relay server (not listening yet).
 * @param {{ admin: string, chat: string, dist?: string, socks?: {host: string, port: number}, resolve?: string }} cfg
 */
export function createRelay(cfg) {
  const ups = { admin: new URL(cfg.admin), chat: new URL(cfg.chat) };
  const agents = { admin: agentFor(ups.admin, cfg), chat: agentFor(ups.chat, cfg) };
  const dist = cfg.dist ? path.resolve(cfg.dist) : null;

  const forward = (which, req, res) => {
    const base = ups[which];
    const rest = req.url.slice(`/r/${which}`.length) || '/';
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers[k] = v;
    headers.host = base.host;
    const t0 = Date.now();
    const mod = base.protocol === 'https:' ? https : http;
    const up = mod.request(
      { host: base.hostname, port: base.port || (base.protocol === 'https:' ? 443 : 80), method: req.method, path: (base.pathname.replace(/\/$/, '') || '') + rest, headers, agent: agents[which] },
      (r) => {
        // One line per call (method, path without its query, status, ms): enough to see on the Frame whether the
        // talk calls reached Hermes. No headers, bodies or tokens are ever logged.
        if (cfg.log !== false) console.log(`${new Date().toISOString()} ${req.method} /r/${which}${rest.split('?')[0]} -> ${r.statusCode} ${Date.now() - t0}ms`);
        const out = {};
        for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k)) out[k] = v;
        out['cache-control'] = 'no-store';
        res.writeHead(r.statusCode ?? 502, out);
        r.pipe(res);
        r.on('error', () => res.destroy());
      },
    );
    up.on('error', (e) => {
      console.log(`${new Date().toISOString()} ${req.method} /r/${which}${rest.split('?')[0]} -> ERROR ${e.message}`);
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: `relay: can't reach ${which}: ${e.message}` }));
    });
    res.on('close', () => up.destroy());
    req.pipe(up);
  };

  const serveStatic = (req, res) => {
    if (!dist) return void res.writeHead(404).end();
    const clean = decodeURIComponent((req.url ?? '/').split('?')[0].split('#')[0]);
    const file = path.join(dist, clean.endsWith('/') ? `${clean}index.html` : clean);
    if (!file.startsWith(dist + path.sep) && file !== dist) return void res.writeHead(403).end();
    fs.readFile(file, (err, data) => {
      if (err) return void res.writeHead(404).end('Not found');
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    });
  };

  return http.createServer((req, res) => {
    const url = req.url ?? '/';
    // Only a page on this machine may talk to the relay (a web page elsewhere could otherwise reach
    // 127.0.0.1 by DNS rebinding): the Host must be the loopback name and port we are listening on.
    if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) return void res.writeHead(421).end('Wrong host');
    if (url === '/r/config.json') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return void res.end(JSON.stringify({ admin: '/r/admin', chat: '/r/chat' }));
    }
    if (url === '/r/link') {
      // The sign-in token, handed over once (it came in on stdin, never on a command line). The custom header
      // makes a cross-site request need a preflight, which this server never allows.
      const rt = req.headers['x-vr'] === '1' ? cfg.rt : null;
      if (rt) cfg.rt = null;
      res.writeHead(rt ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return void res.end(JSON.stringify(rt ? { rt } : { error: 'no link waiting' }));
    }
    for (const which of ['admin', 'chat']) {
      if (url === `/r/${which}` || url.startsWith(`/r/${which}/`) || url.startsWith(`/r/${which}?`)) return forward(which, req, res);
    }
    serveStatic(req, res);
  });
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return o;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = parseArgs(process.argv.slice(2));
  if (!a.admin || !a.chat) {
    console.error('Usage: relay.mjs --admin <hermes serve url> --chat <gateway url> [--dist dir] [--port 8765] [--socks 127.0.0.1:1055] [--resolve <ip>] [--rt-stdin]');
    process.exit(2);
  }
  const socks = a.socks ? { host: a.socks.split(':')[0], port: Number(a.socks.split(':')[1]) } : undefined;
  const here = path.dirname(fileURLToPath(import.meta.url));
  // --rt-stdin: the first stdin line is a sign-in token (or the whole dorkbot://connect link) to hand to the page once (/r/link).
  const start = (line) => {
    const rt = line?.startsWith('dorkbot://') ? new URL(line).searchParams.get('rt') : line;
    const server = createRelay({ admin: a.admin, chat: a.chat, dist: a.dist ?? path.join(here, '..', '..', 'dist-vr'), socks, resolve: a.resolve, rt: rt || null });
    const port = Number(a.port ?? 8765);
    server.listen(port, '127.0.0.1', () => console.log(`VR relay on http://127.0.0.1:${port}/`));
  };
  if ('rt-stdin' in a) {
    let buf = '';
    let started = false;
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d) => {
      buf += d;
      const nl = buf.indexOf('\n');
      if (nl >= 0 && !started) {
        started = true;
        start(buf.slice(0, nl).trim() || null);
      }
    });
    process.stdin.on('end', () => !started && start(buf.trim() || null));
  } else start(null);
}
