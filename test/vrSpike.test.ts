import { describe, expect, it } from 'vitest';
import { bubbleText, monitorState, parseHash } from '../web/vr/session';
import type { WorkItem } from '../lib/work';

const item = (over: Partial<WorkItem>): WorkItem => ({
  id: 's1', title: 'Fix the build', source: 'oneshot', startedBy: 'Terminal', startedAt: 1, endedAt: null, lastActive: 2,
  messageCount: 3, endReason: null, stale: false, status: 'working', outcome: 'Running tests', ...over,
});

describe('VR spike: sign-in link', () => {
  it('reads the connect fields from a fragment', () => {
    const rt = 'r'.repeat(20);
    expect(parseHash(`#admin=https%3A%2F%2Fb.ts.net%3A8443&chat=https%3A%2F%2Fb.ts.net&rt=${rt}`)).toEqual({ admin: 'https://b.ts.net:8443', chat: 'https://b.ts.net', rt });
  });
  it('rejects a missing, short or non-http field', () => {
    expect(parseHash('')).toBeNull();
    expect(parseHash('#admin=https://a&chat=https://b&rt=short')).toBeNull();
    expect(parseHash(`#admin=dorkbot://a&chat=https://b&rt=${'r'.repeat(20)}`)).toBeNull();
  });
});

describe('VR spike: speech bubble', () => {
  it('keeps short replies and cuts long ones', () => {
    expect(bubbleText('Hello **there**')).toBe('Hello there');
    expect(bubbleText('word '.repeat(100))).toMatch(/Full reply in the chat\.$/);
  });
  it('never shows code or links', () => {
    const t = bubbleText('See https://x.test/a ```rm -rf /``` ok');
    expect(t).toContain('Code in your panel');
    expect(t).not.toContain('rm -rf');
    expect(t).not.toContain('x.test');
  });
});

describe('VR spike: monitor', () => {
  const idle = { thinking: false, talking: false, error: null };
  it('shows the running task and Working', () => {
    expect(monitorState([item({})], idle)).toMatchObject({ pill: 'Working', title: 'Working on: Fix the build', mood: 'working' });
  });
  it('says Nothing in Work with the last item', () => {
    const m = monitorState([item({ status: 'done' })], idle);
    expect(m).toMatchObject({ pill: 'Idle', title: 'Nothing in Work', mood: 'idle' });
    expect(m.detail).toBe('Last: Fix the build (Done)');
  });
  it('shows loading, thinking, talking and errors', () => {
    expect(monitorState(null, idle).title).toBe('Loading Work…');
    expect(monitorState([], { ...idle, thinking: true })).toMatchObject({ pill: 'Thinking', mood: 'thinking' });
    expect(monitorState([], { ...idle, talking: true }).mood).toBe('talking');
    expect(monitorState([], { ...idle, error: 'nope' })).toMatchObject({ pill: 'Error', mood: 'error' });
  });
});
