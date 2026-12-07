import { describe, expect, it } from 'vitest';
import { FRAME_MIN_TARGET, FRAME_MIN_TEXT, frameTargetCss, isFrameBridge, raiseTextStyle } from '../lib/frame';

describe('Frame floors (K14)', () => {
  it('14 px text and 40 px targets', () => {
    expect(FRAME_MIN_TEXT).toBe(14);
    expect(FRAME_MIN_TARGET).toBe(40);
  });

  it('only the arm64 Linux desktop build is the Frame', () => {
    expect(isFrameBridge({ platform: 'linux', arch: 'arm64' })).toBe(true);
    expect(isFrameBridge({ platform: 'linux', arch: 'x64' })).toBe(false);
    expect(isFrameBridge({ platform: 'darwin', arch: 'arm64' })).toBe(false);
    expect(isFrameBridge({ platform: 'linux' })).toBe(false);
    expect(isFrameBridge(null)).toBe(false);
  });

  it('raises small text and leaves 14 and up alone', () => {
    expect(raiseTextStyle({ fontSize: 12 }).fontSize).toBe(14);
    expect(raiseTextStyle({ fontSize: 13, lineHeight: 16 })).toMatchObject({ fontSize: 14, lineHeight: 19 });
    const big = { fontSize: 16, lineHeight: 24 };
    expect(raiseTextStyle(big)).toBe(big);
    const none = { color: 'red', fontSize: undefined };
    expect(raiseTextStyle(none)).toBe(none);
  });

  it('the target CSS sets both sides', () => {
    expect(frameTargetCss()).toContain('min-width: 40px');
    expect(frameTargetCss()).toContain('min-height: 40px');
  });
});
