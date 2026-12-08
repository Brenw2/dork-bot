// Guards scripts/vr-frame.sh against issue #98: `pkill -f` matches whole command lines, and the shell that runs the
// remote command carries the pattern's text in its own command line, so an unanchored pattern killed its own shell
// (ssh exit 255 at "Starting the relay").
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'vr-frame.sh'), 'utf8');
const pat = /^RELAY_PAT='(.*)'$/m.exec(script)?.[1] ?? '';

describe('vr-frame.sh relay pattern (#98)', () => {
  it('is defined once, and every pkill in the script uses it (no bare pattern)', () => {
    expect(pat).not.toBe('');
    const pkills = script.split('\n').filter((l) => /pkill/.test(l) && !l.trim().startsWith('#'));
    expect(pkills.length).toBeGreaterThanOrEqual(2);
    for (const l of pkills) expect(l).toContain("pkill -f '$RELAY_PAT'");
  });
  it('matches the real relay process (Electron as Node running relay.mjs)', () => {
    const re = new RegExp(pat);
    expect(re.test('/tmp/appimage_extracted_469b47dc/dork-bot /home/brennan/.local/share/dork-bot-vr/relay.mjs --admin https://x --rt-stdin')).toBe(true);
  });
  it('does not match the shell that runs the remote command, which contains the same text', () => {
    const re = new RegExp(pat);
    // every ssh remote command in the script, as sh would show it in ps
    const remote = script.split('\n').filter((l) => l.includes('dork-bot-vr') || l.includes('$RELAY_PAT') || l.includes('relay.mjs'));
    expect(remote.length).toBeGreaterThan(0);
    for (const l of remote) {
      for (const sh of ['bash -c', '/bin/bash -c', '/usr/bin/bash -c', 'sh -c']) {
        expect(re.test(`${sh} ${l}`)).toBe(false);
        expect(re.test(`${sh} pkill -f '${pat}' || true; $HOME/Applications/Dork-Bot.AppImage $HOME/.local/share/dork-bot-vr/relay.mjs --port 8765`)).toBe(false);
      }
    }
  });
  it('really kills a fake relay and leaves the shell running it alive (bash, pkill)', async () => {
    let hasPkill = true;
    try {
      execFileSync('pkill', ['-V'], { stdio: 'ignore' });
    } catch {
      hasPkill = false;
    }
    if (!hasPkill || process.platform !== 'linux') return; // the Frame is Linux; skip where pkill differs
    const tag = `/tmp/fake-${process.pid}`;
    // a fake relay: a process whose command line looks like the real one
    const fake = spawn('bash', ['-c', `exec -a "${tag}/dork-bot /h/.local/share/dork-bot-vr/relay.mjs" sleep 30`], { stdio: 'ignore' });
    await new Promise((ok) => setTimeout(ok, 300));
    // the same shape as the script's remote command: pkill first, then text that mentions the relay path
    const out = execFileSync('bash', ['-c', `pkill -f '${pat}' || true; echo shell-alive; : $HOME/.local/share/dork-bot-vr/relay.mjs`], { encoding: 'utf8' });
    expect(out).toContain('shell-alive');
    await new Promise((ok) => setTimeout(ok, 300));
    expect(fake.exitCode !== null || fake.signalCode !== null).toBe(true);
    fake.kill();
  });
});
