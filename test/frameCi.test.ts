import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

// The Steam Frame is a first-class platform (issue #86): these fail if a refactor drops its checks.
describe('Frame in CI', () => {
  it('the layout suite has a frame posture: 1280x800, desktop bridge, minimum text', () => {
    const src = read('scripts/test-layout.mjs');
    const line = src.split('\n').find((l) => /^\s+frame:\s*\{/.test(l)) ?? '';
    expect(line).toContain('width: 1280');
    expect(line).toContain('height: 800');
    expect(line).toContain('bridge: true');
    expect(line).toContain('minText: FRAME_MIN_TEXT');
    expect(line).toContain('minTarget: FRAME_MIN_TARGET');
    expect(src).toMatch(/FRAME_MIN_TEXT = Number\(process\.env\.LAYOUT_FRAME_MIN_TEXT \?\? 14\)/);
    expect(src).toMatch(/FRAME_MIN_TARGET = Number\(process\.env\.LAYOUT_FRAME_MIN_TARGET \?\? 40\)/);
  });

  it('the layout job runs every posture (no --only) on every PR', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toMatch(/^on:\n {2}push: \{ branches: \[main\] \}\n {2}pull_request:/m);
    expect(ci).toContain('- run: npm run test:layout');
    expect(read('package.json')).toContain('"test:layout": "node scripts/test-layout.mjs"');
  });

  it('CI builds the arm64 AppImage on every main push and uploads it', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('desktop-arm64:');
    expect(ci).toContain('npm run pack:arm64');
    expect(ci).toContain('dork-bot-arm64-appimage');
  });

  it('the AppImage build names its desktop entry (so the Frame links the window to it)', () => {
    const pkg = JSON.parse(read('desktop/package.json'));
    expect(pkg.desktopName).toBe('dork-bot.desktop');
    expect(pkg.build.linux.syncDesktopName).toBe(true);
  });

  it('release docs have a Frame step', () => {
    expect(read('docs/TESTFLIGHT.md')).toContain('scripts/install-frame.sh frame');
    expect(read('docs/design/UI-KIT.md')).toContain('Frame (the 1280x800 VR panel');
  });
});
