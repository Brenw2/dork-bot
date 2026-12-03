// node --experimental-strip-types src/gen-bots.mjs  -> src/bots.js (real sprites from lib/sprites.ts; the 7 real bots only)
// Looks: the six bots in the locked comps keep the look and colour the comps show. `systems` is not in the comps, so it gets the
// app's own default (characterFor(name), botColor(name) from lib/theme.ts); its real saved look may differ.
import fs from 'fs';
const R = new URL('../../../../', import.meta.url).pathname;
const S = await import(R + 'lib/sprites.ts');
const palette = ['#8B7CF6', '#4CC38A', '#F2A65A', '#5AB0F2', '#F06A9A', '#C8D35A'];
const botColor = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return palette[h % palette.length]; };
const LOOK = { assistant: ['robot', '#4CC38A'], chief: ['robot', '#F25F5C'], design: ['robot', '#5AB0F2'], mobile: ['owl', '#F2A65A'], schedules: ['robot', '#D9DCE3'], homelab: ['ghost', '#3FC1C9'], systems: [S.characterFor('systems'), botColor('systems')] };
const out = {};
for (const [n, [ch, c]] of Object.entries(LOOK)) {
  out[n] = { color: c, character: ch, svg: {} };
  const seed = [...n].reduce((a, x) => a + x.charCodeAt(0), 0) % 11;
  for (const m of S.MOODS) {
    out[n].svg[m] = [0, 1].map((t) => {
      const f = S.framePaths(S.renderFrame(ch, c, S.frameSpec(m, t + (m === 'done' ? 2 : 0) + (m === 'sleeping' ? 6 : 0), seed)));
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S.CANVAS} ${S.CANVAS}" shape-rendering="crispEdges">` + f.map((p) => `<path d="${p.d}" fill="${p.color}"/>`).join('') + '</svg>';
    });
  }
  console.log(n, ch, c);
}
fs.writeFileSync(new URL('./bots.js', import.meta.url), 'window.VRBOTS=' + JSON.stringify(out) + ';');
