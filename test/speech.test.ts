import { describe, expect, it } from 'vitest';
import { MAX_SPOKEN_CHARS, speakableText } from '../lib/speech';

describe('speakableText: what the bot says out loud', () => {
  it('plain text passes through, with a full stop', () => {
    expect(speakableText('Hello there')).toBe('Hello there.');
    expect(speakableText('All done!')).toBe('All done!');
  });

  it('skips fenced code blocks, even one still open', () => {
    expect(speakableText('Run this:\n```bash\nrm -rf /\nls\n```\nThen relax.')).toBe('Run this: Then relax.');
    expect(speakableText('Here:\n```js\nconst a = 1;')).toBe('Here:');
    expect(speakableText('~~~\ncode\n~~~')).toBe('');
  });

  it('keeps inline code words but not the ticks', () => {
    expect(speakableText('Use `npm test` now')).toBe('Use npm test now.');
  });

  it('reads a link by its label, never its address', () => {
    expect(speakableText('See [the docs](https://example.com/a?b=1) for more.')).toBe('See the docs for more.');
    expect(speakableText('Go to https://example.com/x now')).toBe('Go to now.');
    expect(speakableText('<https://example.com>')).toBe('');
    expect(speakableText('![chart](https://x.y/c.png)')).toBe('');
  });

  it('drops markdown marks', () => {
    expect(speakableText('# Title\n\n**Bold** and *soft* and ~~gone~~ text')).toBe('Title. Bold and soft and gone text.');
    expect(speakableText('- one\n- two\n3. three\n> quoted')).toBe('one. two. three. quoted.');
    expect(speakableText('- [x] done thing')).toBe('done thing.');
  });

  it('reads a table as lists and drops the divider', () => {
    expect(speakableText('| a | b |\n|---|---|\n| 1 | 2 |')).toBe('a, b. 1, 2.');
  });

  it('drops emoji and html tags', () => {
    expect(speakableText('Nice 🎉 work <b>friend</b>')).toBe('Nice work friend.');
  });

  it('is empty when there is nothing to say (code only, blank)', () => {
    expect(speakableText('```\nonly code\n```')).toBe('');
    expect(speakableText('   \n ')).toBe('');
  });

  it('cuts a very long reply at a sentence', () => {
    const long = 'This is a sentence. '.repeat(200);
    const out = speakableText(long);
    expect(out.length).toBeLessThanOrEqual(MAX_SPOKEN_CHARS);
    expect(out.endsWith('.')).toBe(true);
  });
});
