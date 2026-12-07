// What the bot says out loud: a reply's text with the parts that make no sense spoken left out
// (code blocks, links' addresses, markdown marks, emoji). Plain TypeScript, unit-tested.

/** A very long reply is read only up to here (cut at a sentence), so one answer doesn't talk for minutes. */
export const MAX_SPOKEN_CHARS = 1200;

const EMOJI = /[\p{Extended_Pictographic}\u200d\ufe0f]/gu;

/** Reply text (markdown) -> the plain sentences to speak. Empty when there is nothing worth saying. */
export function speakableText(markdown: string, max = MAX_SPOKEN_CHARS): string {
  let t = markdown.replace(/\r\n?/g, '\n');
  // Fenced code (``` or ~~~), including one still open at the end: skipped entirely.
  t = t.replace(/^[ \t]*(```|~~~)[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, '\n');
  // Pictures: nothing to say. Links: the label only. Bare addresses and <autolinks>: skipped.
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  t = t.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  t = t.replace(/<(?:https?:\/\/|mailto:)[^>]*>/gi, ' ');
  t = t.replace(/\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi, ' ');
  t = t.replace(/<\/?[a-z][^>]*>/gi, ' ');
  // Tables: the divider row goes, cells are read as a list.
  t = t.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, '');
  t = t.replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_m, row: string) => row.split('|').map((c) => c.trim()).filter(Boolean).join(', '));
  // Line marks: headings, quotes, list bullets and numbers, rules.
  t = t.replace(/^[ \t]*(?:[-*_]){3,}[ \t]*$/gm, '');
  t = t.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  t = t.replace(/^[ \t]*>+[ \t]?/gm, '');
  t = t.replace(/^[ \t]*[-*+•][ \t]+(?:\[[ xX]\][ \t]+)?/gm, '');
  t = t.replace(/^[ \t]*\d+[.)][ \t]+/gm, '');
  // Inline marks: `code` keeps its words, emphasis marks go.
  t = t.replace(/`+([^`\n]*)`+/g, '$1');
  t = t.replace(/(\*\*|__)(.+?)\1/g, '$2');
  t = t.replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?;:]|$)/g, '$1$2');
  t = t.replace(/~~(.+?)~~/g, '$1');
  t = t.replace(EMOJI, '');
  // Lines become sentences: a line that ends without punctuation gets a full stop so the voice pauses.
  const lines = t
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((l) => (/[.!?…:;,]$/.test(l) ? l : `${l}.`));
  return clip(lines.join(' ').trim(), max);
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  return (stop > max * 0.5 ? head.slice(0, stop + 1) : head.replace(/\s+\S*$/, '')).trim();
}
