import { spawnSync, execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const GOOD = 'arch=aarch64\nos=steamos\nsession=wayland\nxdg=yes\ntailscale=up';

// Fake ssh/scp on PATH: they log every call (and stdin) and answer the Frame probe with `probe`.
function run(probe: string, args: string[] = [], env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dork-frame-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const log = join(dir, 'log');
  writeFileSync(
    join(bin, 'ssh'),
    `#!/usr/bin/env bash\necho "ssh $*" >> "$LOG"\n[[ -n "\${SSH_FAIL:-}" ]] && { echo 'Permission denied (publickey).'; exit 255; }\nin=$(cat); [[ -n "$in" ]] && echo "stdin: $in" >> "$LOG"\ncase "$*" in *'bash -s'*) printf '%s\\n' "$PROBE" ;; *'echo $HOME'*) echo /home/deck ;; esac\n`,
  );
  writeFileSync(join(bin, 'scp'), `#!/usr/bin/env bash\necho "scp $*" >> "$LOG"\ncase "$*" in *dork-bot.desktop) cp "\${@: -2:1}" "$LOG.entry" ;; esac\n`);
  chmodSync(join(bin, 'ssh'), 0o755);
  chmodSync(join(bin, 'scp'), 0o755);
  const img = join(dir, 'dork-bot-0.0.0-arm64.AppImage');
  writeFileSync(img, 'x');
  const r = spawnSync('bash', ['scripts/install-frame.sh', 'deck@frame', '--appimage', img, ...args], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, LOG: log, PROBE: probe, ...env },
    encoding: 'utf8',
  });
  let calls = '';
  let entry = '';
  try {
    calls = readFileSync(log, 'utf8');
  } catch {}
  try {
    entry = readFileSync(`${log}.entry`, 'utf8');
  } catch {}
  return { out: r.stdout + r.stderr, status: r.status, calls, entry };
}

describe('install-frame.sh', () => {
  it('installs the AppImage, desktop entry and dorkbot:// handler, and explains the Steam step', () => {
    const r = run(GOOD);
    expect(r.status).toBe(0);
    expect(r.calls).toContain('Applications/.Dork-Bot.AppImage.new');
    expect(r.calls).toContain('.local/share/applications/dork-bot.desktop');
    expect(r.calls).toContain('xdg-mime default dork-bot.desktop x-scheme-handler/dorkbot');
    expect(r.out).toContain('Add a Non-Steam Game');
  });

  it('the app entry runs the extracted copy with the Tailscale proxy flag, extracted once on install', () => {
    const r = run(GOOD);
    expect(r.calls).toContain('--appimage-extract');
    expect(r.calls).toContain('mv .dork-bot.new/squashfs-root dork-bot');
    // The .desktop file is built locally and copied; look at what scp was asked to copy.
    const entry = r.entry;
    expect(entry).toContain('Exec="/home/deck/Applications/dork-bot/AppRun" --proxy-server=socks5://127.0.0.1:1055 %u');
    expect(entry).not.toContain('APPIMAGE_EXTRACT_AND_RUN');
    expect(entry).toContain('MimeType=x-scheme-handler/dorkbot;');
  });

  it('FRAME_PROXY changes the proxy', () => {
    const r = run(GOOD, [], { FRAME_PROXY: 'socks5://127.0.0.1:9999' });
    expect(r.entry).toContain('--proxy-server=socks5://127.0.0.1:9999');
  });

  it('an update never touches the sign-in store', () => {
    const r = run(GOOD);
    expect(r.calls).not.toContain('store.json');
    expect(r.calls).not.toContain('.config');
  });

  it('the probe finds Tailscale in ~/.local/bin on a non-login PATH', () => {
    const probe = run(GOOD).calls.split('stdin: ')[1]?.split(/\nssh |\nscp /)[0] ?? '';
    expect(probe).toContain('display=');
    const home = mkdtempSync(join(tmpdir(), 'dork-ts-'));
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    const ts = join(home, '.local', 'bin', 'tailscale');
    writeFileSync(ts, '#!/bin/sh\nexit 0\n');
    chmodSync(ts, 0o755);
    const bin = join(home, 'bin');
    mkdirSync(bin);
    for (const t of ['uname', 'id']) symlinkSync(execFileSync('which', [t], { encoding: 'utf8' }).trim(), join(bin, t));
    const bash = execFileSync('which', ['bash'], { encoding: 'utf8' }).trim();
    const run1 = (env: Record<string, string>) =>
      spawnSync(bash, ['-s'], { input: probe, encoding: 'utf8', env: env as NodeJS.ProcessEnv }).stdout;
    // A PATH with no tailscale and no ~/.local/bin, like a non-login ssh shell.
    expect(run1({ HOME: home, PATH: bin })).toContain('tailscale=up');
    const empty = mkdtempSync(join(tmpdir(), 'dork-ts-'));
    expect(run1({ HOME: empty, PATH: bin })).toContain('tailscale=missing');
  });

  it('refuses a machine that is not arm64, copying nothing', () => {
    const r = run(GOOD.replace('aarch64', 'x86_64'));
    expect(r.status).toBe(1);
    expect(r.out).toContain('NOT an arm64 machine');
    expect(r.calls).not.toContain('scp');
  });

  it('refuses when xdg-open is missing', () => {
    const r = run(GOOD.replace('xdg=yes', 'xdg=no'));
    expect(r.status).toBe(1);
    expect(r.out).toContain('MISSING xdg-open');
  });

  it('names a missing desktop session and Tailscale, but still installs', () => {
    const r = run(GOOD.replace('wayland', 'none').replace('tailscale=up', 'tailscale=missing'));
    expect(r.status).toBe(0);
    expect(r.out).toContain('MISSING a desktop session');
    expect(r.out).toContain('MISSING Tailscale');
    expect(r.calls).toContain('scp');
  });

  it('--check only checks', () => {
    const r = run(GOOD.replace('tailscale=up', 'tailscale=down'), ['--check']);
    expect(r.status).toBe(0);
    expect(r.out).toContain("Tailscale isn't connected");
    expect(r.calls).not.toContain('scp');
  });

  it('says what to fix when SSH fails', () => {
    const r = run(GOOD, [], { SSH_FAIL: '1' });
    expect(r.status).toBe(1);
    expect(r.out).toContain("Can't SSH");
    expect(r.out).toContain('sshd');
  });

  it('--pair sends the sign-in link over SSH stdin, never as an argument', () => {
    const r = run(GOOD, ['--pair'], { PAIR_CMD: 'echo dorkbot://connect?rt=SECRET' });
    expect(r.status).toBe(0);
    expect(r.calls).toContain('stdin: dorkbot://connect?rt=SECRET');
    expect(r.calls).toContain('xdg-open');
    expect(r.calls.split('\n').filter((l) => l.startsWith('ssh ')).join('\n')).not.toContain('SECRET');
  });

  it('--pair opens the link on the display the Frame uses (:1 under gamescope, else :0)', () => {
    const on1 = run(`${GOOD}\ndisplay=:1`, ['--pair'], { PAIR_CMD: 'echo dorkbot://connect?rt=SECRET' });
    expect(on1.calls).toContain('DISPLAY=:1 nohup xdg-open');
    const on0 = run(`${GOOD}\ndisplay=:0`, ['--pair'], { PAIR_CMD: 'echo dorkbot://connect?rt=SECRET' });
    expect(on0.calls).toContain('DISPLAY=:0 nohup xdg-open');
  });

  it('--pair without a desktop session skips sign-in', () => {
    const r = run(GOOD.replace('wayland', 'none'), ['--pair'], { PAIR_CMD: 'echo dorkbot://connect?rt=SECRET' });
    expect(r.out).toContain('Skipping sign-in');
    expect(r.calls).not.toContain('SECRET');
  });
});
