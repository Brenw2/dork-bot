// VR office comps. A CSS 3D scene in metres (x right, z away from you, y up), 300 px per metre, so angles in the README
// are what you measure in the PNGs. Every name, task, message and time is EXAMPLE DATA. The bots are the real sprites.
// The room is a generic mid-size paper-company branch office (a nod to a well-known TV office, original art only:
// no logos, no show trademarks, no likenesses).
const M = 300, EYE = 1.55;
const RAD = Math.PI / 180;
const T = window.VRTHEMES, B = window.VRBOTS;
const px = (deg, R) => R * Math.tan(deg * RAD);                       // metres that subtend `deg` at R metres
const mixc = (a, b, p) => `color-mix(in srgb, ${a} ${p}%, ${b})`;
const dk = (c, p) => mixc('#000', c, p);                                // c darkened by p%

// ---- the office layout (metres). 16 x 12 m, 3 m ceiling. You enter at the front, z = 0, x = 0.
const RW = 16, RD = 12, WH = 3.0;
const DESKS = [
  { id: 'chief', x: -6.2, z: 10.6, zone: 'manager' },
  { id: 'schedules', x: -2.6, z: 5.2 }, { id: 'homelab', x: -0.4, z: 5.2 }, { id: 'systems', x: 1.8, z: 5.2 },
  { id: 'design', x: -1.5, z: 8.4 }, { id: 'mobile', x: 0.7, z: 8.4 }, { id: 'assistant', x: 2.9, z: 8.4 },
];
const DESK = { w: 1.8, d: 0.8, h: 0.74 };
const PAD_BACK = 1.4;                                                    // pad: this far in front of the desk's front edge
const padOf = (d) => ({ x: d.x, z: d.z - DESK.d / 2 - PAD_BACK });
const TABLE = { x: -5.9, z: 3.6, w: 3.0, d: 1.1, h: 0.74 };            // conference room table
const TABLE_PAD = { x: -5.9, z: 1.95 };
const ENTRANCE = { x: 0, z: 0.3 };
const RECEPTION = { x: 1.6, z: 2.7, w: 2.2, d: 0.7, h: 1.05 };
const AREAS = {                                                          // rectangles in metres
  conference: { x0: -8, x1: -3.8, z0: 1.4, z1: 5.6 }, manager: { x0: -8, x1: -4.4, z0: 8.2, z1: 12 },
  kitchen: { x0: 4.6, x1: 8, z0: 1.0, z1: 5.4 }, warehouse: { x0: 4.6, x1: 8, z0: 6.8, z1: 12 },
};
const PADS = [                                                           // teleport pads that are not at a desk
  { id: 'entrance', ...ENTRANCE }, { id: 'conference', ...TABLE_PAD }, { id: 'kitchen', x: 6.0, z: 1.8 }, { id: 'warehouse', x: 6.2, z: 8.6 },
];
const SIGN_LETTER = 0.25;                                                // letter height on every sign, m (1.6 degrees at 8.9 m)
const deskOf = (id) => DESKS.find((d) => d.id === id);

// ---- theme skins (tokens from lib/themes.ts; room colours are the same family as each theme's chrome)
const SKIN = {
  classic: { ui: 'Inter, sans-serif', label: 'Inter, sans-serif', caps: 'none', r: 16, depth: 0, user: 'bubble', title: 'Inter, sans-serif' },
  terminal: { ui: 'JBM, monospace', label: 'JBM, monospace', caps: 'none', r: 0, depth: 0, user: 'rule', title: 'JBM, monospace', lower: true },
  paper: { ui: 'Inter, sans-serif', label: 'Inter, sans-serif', caps: 'none', r: 22, depth: 0, user: 'bubble', title: 'ISerif, serif' },
  arcade: { ui: 'SG, sans-serif', label: 'Pix, monospace', caps: 'uppercase', r: 18, depth: 3, user: 'bubble', title: 'Pix, monospace' },
};
// floorA/floorB = the carpet (two carpet-tile tones), ceil/ceilLine = drop-ceiling tiles, light = fluorescent panel,
// vinyl = break room floor, concrete = warehouse floor, cube = cubicle divider fabric, box = cardboard
const PAL = {
  classic: { floorA: '#4A453C', floorB: '#524C42', wall: '#2A2D33', wall2: '#363A42', desk: '#2A2D33', deskTop: '#3A3E46', trim: '#8B7CF6', bezel: '#0B0C0E', rug: '#2C2F3A', plant: '#2F7A57', pot: '#4B4F56', glass: '#1E2A44', chair: '#2E3340',
    ceil: '#262A30', ceilLine: '#30343B', light: '#C4CBD6', vinyl: '#34373D', concrete: '#2D2F33', cube: '#454852', box: '#6A6154', glassT: 'rgba(130,160,200,.16)', frame: '#4D515A', mug: '#C9CDD3', paper: '#8E929A', cap: 1 },
  terminal: { floorA: '#0A100F', floorB: '#0E1514', wall: '#0F1415', wall2: '#172022', desk: '#12171A', deskTop: '#1E282A', trim: '#7CF5B0', bezel: '#000000', rug: '#0B0E0F', plant: '#2E6B4D', pot: '#2F3A3C', glass: '#0A2A20', chair: '#1B2224',
    ceil: '#0B1010', ceilLine: '#142020', light: '#9FE8C2', vinyl: '#101817', concrete: '#0C1112', cube: '#1A2628', box: '#2D3B36', glassT: 'rgba(124,245,176,.10)', frame: '#2B3A38', mug: '#9FB8AC', paper: '#5E7A6E', cap: 1 },
  arcade: { floorA: '#1B1636', floorB: '#221C44', wall: '#26204A', wall2: '#322B63', desk: '#332D63', deskTop: '#4A4473', trim: '#3DE0FF', bezel: '#0A0817', rug: '#2A1B52', plant: '#2F9E8A', pot: '#4A4473', glass: '#3A3470', chair: '#3A3470',
    ceil: '#1A1536', ceilLine: '#251E4A', light: '#CFE9F7', vinyl: '#2B2557', concrete: '#221D44', box: '#5C5280', cube: '#413A78', glassT: 'rgba(61,224,255,.12)', frame: '#5A5290', mug: '#CFC9EA', paper: '#8F88C0', cap: 1 },
  paper: { floorA: '#CFC7B4', floorB: '#D6CEBB', wall: '#E2E2DC', wall2: '#EDEDE8', desk: '#B8B8B0', deskTop: '#EDEDE8', trim: '#141414', bezel: '#2A2A28', rug: '#C2C2BA', plant: '#4F9A74', pot: '#9A9A92', glass: '#C3CFDB', chair: '#8E8E86',
    ceil: '#DADAD4', ceilLine: '#C9C9C2', light: '#E6E8E4', vinyl: '#D9D9D3', concrete: '#BEBEB8', cube: '#A9ABA6', box: '#A39986', glassT: 'rgba(120,150,180,.14)', frame: '#8E8E86', mug: '#F0F0EC', paper: '#C9C9C2', cap: 0.9 },
};
function themeVars(id) {
  const t = T[id], c = t.colors, s = SKIN[id];
  return `--bg:${c.bg};--card:${c.card};--border:${c.border};--text:${c.text};--dim:${c.dim};--faint:${c.faint};--accent:${c.accent};--raised:${c.raised};--ok:${c.ok};--bad:${c.bad};` +
    `--ui:${s.ui};--label:${s.label};--caps:${s.caps};--r:${s.r}px;--depth:${s.depth}px;--depthc:${c.depth || 'transparent'};--user:${c.user};--usert:${c.userText};--need:${c.needsYou || c.bad};--needt:${c.badgeText};--title:${s.title};` +
    `--floorA:${PAL[id].floorA};--floorB:${PAL[id].floorB};--wall:${PAL[id].wall};--cap:${PAL[id].cap};`;
}

// ---- 3D helpers. Each shot is built into a `world` string; cam = {x, z, yaw}
const css = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
function face(cx, yUp, cz, wm, hm, rot, bg, extra = '') {
  const w = wm * M, h = hm * M;
  return `<div class="f" style="width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;transform:translate3d(${cx * M}px,${(EYE - yUp) * M}px,${-cz * M}px) ${rot};background:${bg};${extra}"></div>`;
}
function box({ x, z, w, d, h, y0 = 0, top, front, side, edge }) {
  const e = edge ? `box-shadow:inset 0 0 0 3px ${edge};` : '';
  return face(x, y0 + h / 2, z - d / 2, w, h, '', front, e) +
    face(x, y0 + h, z, w, d, 'rotateX(90deg)', top, e) +
    face(x - w / 2, y0 + h / 2, z, d, h, 'rotateY(90deg)', side) +
    face(x + w / 2, y0 + h / 2, z, d, h, 'rotateY(90deg)', side);
}
const solid = (x, z, w, d, h, c, y0 = 0, edge) => box({ x, z, w, d, h, y0, top: c, front: dk(c, 12), side: dk(c, 26), edge });
const floorDisc = (x, z, r, bg) => face(x, 0.004, z, r * 2, r * 2, 'rotateX(90deg)', bg, 'border-radius:50%');
const floorRect = (x0, x1, z0, z1, bg, extra = '') => face((x0 + x1) / 2, 0.003, (z0 + z1) / 2, x1 - x0, z1 - z0, 'rotateX(90deg)', bg, extra);
const faceCam = (x, z, cam) => `rotateY(${(-Math.atan2(x - cam.x, z - cam.z) / RAD).toFixed(2)}deg)`; // plane at (x,z) turned to face the camera
// a wall plane at constant x (spanning z a0..a1) or at constant z (spanning x a0..a1), from y0 up h
const wallX = (x, a0, a1, y0, h, bg, extra = '') => { const len = (a1 - a0) * M, hh = h * M; return `<div class="f" style="width:${len}px;height:${hh}px;left:${-len / 2}px;top:${-hh / 2}px;transform:translate3d(${x * M}px,${(EYE - y0 - h / 2) * M}px,${-((a0 + a1) / 2) * M}px) rotateY(90deg);background:${bg};${extra}"></div>`; };
const wallZ = (z, a0, a1, y0, h, bg, extra = '') => face((a0 + a1) / 2, y0 + h / 2, z, a1 - a0, h, '', bg, extra);
// glass run: low solid band (0.9 m) + translucent glass to the ceiling, split into 1.4 m panes with frames; blinds across the top 40 percent
function glass(axis, c, a0, a1, P, blinds = true) {
  const seg = axis === 'x' ? wallX : wallZ, n = Math.max(1, Math.round((a1 - a0) / 1.4)), st = (a1 - a0) / n;
  const bl = blinds ? `repeating-linear-gradient(to bottom, ${mixc(P.frame, 'transparent', 70)} 0 7px, transparent 7px 15px) top/100% 42% no-repeat,` : '';
  let o = seg(c, a0, a1, 0, 0.9, P.wall2);
  for (let i = 0; i < n; i++) o += seg(c, a0 + i * st, a0 + (i + 1) * st, 0.9, WH - 0.9, `${bl}${P.glassT}`, `box-shadow:inset 0 0 0 ${0.025 * M}px ${P.frame};`);
  return o;
}

// ---- the office
function spr(bot, mood, frame, sizeM, bottomY, x, z, cam, opts = {}) {
  const set = B[bot].svg[mood] || B[bot].svg.idle, s = sizeM * M;
  const turn = opts.noTurn ? '' : faceCam(x, z, cam);
  return `<div class="f spr" style="width:${s}px;height:${s}px;left:${-s / 2}px;top:${-s / 2}px;transform:translate3d(${x * M}px,${(EYE - bottomY - sizeM / 2) * M}px,${-z * M}px) ${turn};opacity:${opts.dim ?? 1}">${set[frame % set.length]}</div>`;
}
function textPlane(x, yUp, z, wm, html, cam, extra = '') {
  const w = wm * M;
  return `<div class="f" style="width:${w}px;left:${-w / 2}px;top:0;transform:translate3d(${x * M}px,${(EYE - yUp) * M}px,${-z * M}px) ${faceCam(x, z, cam)} translateY(-50%);${extra}">${html}</div>`;
}
const STATUS = { idle: 'Idle', thinking: 'Thinking', working: 'Working', talking: 'Speaking', done: 'Done', error: 'Error', sleeping: 'Asleep', needs: 'Needs you', listening: 'Listening' };
const MOOD_FOR = { idle: 'idle', thinking: 'thinking', working: 'working', talking: 'talking', sleeping: 'sleeping', needs: 'idle', error: 'error', done: 'done' };

// state per desk: {state: 'working'|'thinking'|'idle'|'sleeping'|'needs'|'error', task, stand:true}
function statusPill(state, bcol, fsM) {
  const f = fsM * M, need = state === 'needs';
  const bg = need ? 'var(--need)' : state === 'working' ? mixc(bcol, 'var(--card)', 30) : 'var(--raised)';
  const col = need ? 'var(--needt)' : state === 'working' ? bcol : state === 'error' ? 'var(--bad)' : 'var(--dim)';
  return `<span style="display:inline-block;font:600 ${f}px/1.2 var(--ui);padding:${f * .1}px ${f * .6}px;border-radius:var(--r);background:${bg};color:${col};text-transform:var(--caps);white-space:nowrap">${STATUS[state]}</span>`;
}
function monitor(d, st, cam, o = {}) {
  const bc = B[d.id].color, mw = 0.8, mh = 0.5, my = DESK.h + 0.14, mx = d.x - 0.55, mz = d.z - DESK.d / 2 + 0.2;
  const f = (m) => m * M, R = Math.hypot(mx - cam.x, mz - cam.z);
  const title = st.task ? st.task : null;
  const lamp = st.state === 'needs' ? 'var(--need)' : st.state === 'working' ? bc : st.state === 'thinking' ? mixc(bc, 'var(--dim)', 50) : 'var(--faint)';
  const body = st.state === 'sleeping' ? `<div style="font:500 ${f(.048)}px/1.2 var(--ui);color:var(--faint);padding-top:${f(.06)}px">screen off</div>`
    : title ? `<div style="font:400 ${f(.048)}px/1.2 var(--ui);color:var(--dim)">Working on</div><div style="font:600 ${f(.06)}px/1.15 var(--ui);color:var(--text);margin:${f(.008)}px 0 ${f(.02)}px">${title}</div>`
    : `<div style="font:500 ${f(.06)}px/1.2 var(--ui);color:var(--dim);margin-bottom:${f(.02)}px">Nothing in Work</div>`;
  const screen = `<div style="width:100%;height:100%;box-sizing:border-box;border:${f(.025)}px solid var(--wallc);background:var(--card);padding:${f(.025)}px ${f(.035)}px;overflow:hidden;filter:brightness(var(--cap))">${body}${st.state === 'sleeping' ? '' : statusPill(st.state, bc, .048)}</div>`;
  const stand = solid(mx, mz, 0.08, 0.06, 0.12, dk(PALX.bezel, 0), DESK.h);
  const lampBox = solid(mx + mw / 2 - 0.05, mz, 0.07, 0.05, 0.04, lamp, DESK.h + 0.14 + mh);
  const win = `<div class="f" style="width:${f(mw)}px;height:${f(mh)}px;left:${-f(mw) / 2}px;top:${-f(mh) / 2}px;transform:translate3d(${mx * M}px,${(EYE - my - mh / 2) * M}px,${-(mz - 0.03) * M}px);background:${PALX.bezel};box-shadow:0 0 0 ${f(.012)}px ${PALX.bezel};${o.glow ? `outline:3px solid ${lamp};` : ''}">${screen}</div>`;
  return stand + lampBox + win;
}
let PALX = PAL.classic;
function setTheme(th) { window.__theme = th; PALX = PAL[th]; }

function desk(d, st, cam, o = {}) {
  const P = PALX, bc = B[d.id].color;
  let out = '';
  out += floorDisc(d.x, d.z - DESK.d / 2 - PAD_BACK, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:${5}px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  // chair behind the desk, bot in front of it
  out += solid(d.x + 0.5, d.z + 0.55, 0.55, 0.12, 0.55, P.chair, 0.45);
  out += solid(d.x + 0.5, d.z + 0.3, 0.5, 0.5, 0.06, P.chair, 0.42);
  if (st.away) { /* the bot is elsewhere (conference table, break room, warehouse); the chair and the monitor stay */ }
  else if (st.stand) {
    out += floorDisc(d.x - 1.25, d.z - 0.2, 0.3, 'rgba(0,0,0,.35)');
    out += spr(d.id, MOOD_FOR[st.state === 'needs' ? 'needs' : st.state] || 'idle', o.frame || 0, 1.1, 0, d.x - 1.25, d.z - 0.2, cam);
  } else {
    const mood = st.mood || (st.state === 'needs' ? 'idle' : st.state);
    out += spr(d.id, MOOD_FOR[mood] || 'idle', o.frame || 0, 1.0, 0.36, d.x + 0.55, d.z + 0.12, cam);
  }
  out += box({ x: d.x, z: d.z, w: DESK.w, d: DESK.d, h: DESK.h, top: P.deskTop, front: P.desk, side: dk(P.desk, 25), edge: null });
  // pixel trim on the desk front, in the bot's colour
  out += face(d.x, DESK.h * 0.55, d.z - DESK.d / 2 - 0.002, DESK.w * 0.96, 0.05, '', bc);
  // desk things: keyboard, mug, paper tray (generic)
  out += solid(d.x - 0.55, d.z + 0.02, 0.4, 0.14, 0.02, P.bezel, DESK.h);
  out += solid(d.x + 0.25, d.z - 0.12, 0.09, 0.09, 0.1, P.mug, DESK.h) + solid(d.x + 0.68, d.z - 0.14, 0.3, 0.22, 0.05, P.paper, DESK.h);
  out += monitor(d, st, cam, o);
  // hanging name sign (letters SIGN_LETTER m, readable to about 8.9 m for 1.6 degrees)
  const sw = 1.65, sy = d.zone ? 2.4 : d.z < 7 ? 1.9 : 2.45, L = SIGN_LETTER * M;
  const nm = SKIN[window.__theme].lower ? 'lowercase' : 'var(--caps)';
  const need = st.state === 'needs' ? `<span style="display:block;position:absolute;right:-${.08 * M}px;top:-${.08 * M}px;width:${.26 * M}px;height:${.26 * M}px;border-radius:50%;background:var(--need);color:var(--needt);font:700 ${.2 * M}px/${.26 * M}px var(--ui);text-align:center">!</span>` : '';
  out += solid(d.x - 0.55, d.z + 0.1, 0.025, 0.025, WH - sy - 0.18, P.frame, sy + 0.18) + solid(d.x + 0.55, d.z + 0.1, 0.025, 0.025, WH - sy - 0.18, P.frame, sy + 0.18);
  out += textPlane(d.x, sy, d.z + 0.1, sw, `<div style="position:relative;background:var(--card);border:${(o.target ? .035 : .012) * M}px solid ${o.target ? 'var(--accent)' : bc};border-radius:calc(var(--r) * .4);text-align:center;padding:${.03 * M}px 0;font:600 ${L}px/1.1 var(--ui);text-transform:${nm};color:var(--text);box-shadow:0 var(--depth) 0 var(--depthc)">${d.id}${need}</div>`, cam);
  return out;
}

// ---- room shell, areas, furniture, props
function areaSign(x, yUp, z, text, cam, w = 1.7) {
  const L = SIGN_LETTER * M, nm = SKIN[window.__theme].lower ? 'lowercase' : 'var(--caps)';
  return textPlane(x, yUp, z, w, `<div style="background:var(--card);border:${.012 * M}px solid var(--border);border-radius:calc(var(--r) * .4);text-align:center;padding:${.03 * M}px 0;font:600 ${L}px/1.1 var(--ui);text-transform:${nm};color:var(--text);box-shadow:0 var(--depth) 0 var(--depthc)">${text}</div>`, cam);
}
const plant = (x, z, P, s = 1) => solid(x, z, 0.34 * s, 0.34 * s, 0.3 * s, P.pot) + solid(x, z, 0.3 * s, 0.3 * s, 0.75 * s, P.plant, 0.3 * s);
function room(cam, o = {}) {
  o = o || {};
  const P = PALX, C = AREAS;
  let w = '';
  // carpet (two-tone carpet tiles, 1 m), kitchen vinyl, warehouse concrete
  w += `<div class="f" style="width:${RW * M}px;height:${RD * M}px;left:${-RW / 2 * M}px;top:${-RD / 2 * M}px;transform:translate3d(0,${EYE * M}px,${-RD / 2 * M}px) rotateX(90deg);background-color:var(--floorA);background-image:linear-gradient(45deg,var(--floorB) 25%,transparent 25%,transparent 75%,var(--floorB) 75%),linear-gradient(45deg,var(--floorB) 25%,transparent 25%,transparent 75%,var(--floorB) 75%);background-size:${M}px ${M}px;background-position:0 0,${M / 2}px ${M / 2}px;"></div>`;
  w += floorRect(C.kitchen.x0, C.kitchen.x1, C.kitchen.z0, C.kitchen.z1, P.vinyl, `background-image:linear-gradient(${mixc(P.frame, 'transparent', 35)} 2px,transparent 2px),linear-gradient(90deg,${mixc(P.frame, 'transparent', 35)} 2px,transparent 2px);background-size:${M * .6}px ${M * .6}px`);
  w += floorRect(C.warehouse.x0, C.warehouse.x1, C.warehouse.z0, C.warehouse.z1, P.concrete, `box-shadow:inset 0 0 0 ${.05 * M}px ${P.frame}`);
  // walls: back (z = 12), left (x = -8), right (x = 8), each with a baseboard; the front is open behind you
  w += wallZ(RD, -RW / 2, RW / 2, 0, WH, 'var(--wall)') + wallZ(RD - 0.01, -RW / 2, RW / 2, 0, 0.14, P.wall2);
  w += wallX(-RW / 2, 0, RD, 0, WH, dk(P.wall, 12)) + wallX(RW / 2, 0, RD, 0, WH, dk(P.wall, 12));
  w += wallX(-RW / 2 + 0.01, 0, RD, 0, 0.14, P.wall2) + wallX(RW / 2 - 0.01, 0, RD, 0, 0.14, P.wall2);
  // drop ceiling (0.6 m tiles) with fluorescent panels (1.2 x 0.6 m)
  w += face(0, WH, RD / 2, RW, RD, 'rotateX(90deg)', P.ceil, `background-image:linear-gradient(${P.ceilLine} 3px,transparent 3px),linear-gradient(90deg,${P.ceilLine} 3px,transparent 3px);background-size:${M * .6}px ${M * .6}px`);
  for (const lx of [-6.6, -3, 0.6, 4.2, 7]) for (const lz of [2.4, 5.4, 8.4, 11]) w += face(lx, WH - 0.01, lz, 1.2, 0.6, 'rotateX(90deg)', P.light, `filter:brightness(var(--cap));box-shadow:inset 0 0 0 ${.03 * M}px ${P.ceilLine}`);
  // back wall: windows between the manager office and the warehouse, a wall clock, trim stripe
  for (const wx of [-2.6, 0, 2.6]) w += wallZ(RD - 0.02, wx - 0.9, wx + 0.9, 1.0, 1.2, P.glass, `box-shadow:inset 0 0 0 ${.03 * M}px ${P.deskTop};background-image:repeating-linear-gradient(to bottom,${mixc(P.frame, 'transparent', 60)} 0 6px,transparent 6px 14px);background-size:100% 40%;background-repeat:no-repeat`);
  w += face(-1.3, 2.35, RD - 0.03, 0.4, 0.4, '', P.wall2, `border-radius:50%;box-shadow:inset 0 0 0 ${.025 * M}px ${P.frame}`);
  w += wallZ(RD - 0.015, -RW / 2, RW / 2, 2.62, 0.05, P.trim);
  // ---- conference room (left front): glass on the aisle side and the back, a door gap on the aisle side, no glass in front (you look in from the entrance side)
  w += glass('z', C.conference.z1, C.conference.x0, C.conference.x1, P) + glass('x', C.conference.x1, C.conference.z0, 2.2, P) + glass('x', C.conference.x1, 3.2, C.conference.z1, P);
  w += floorRect(C.conference.x0 + 0.2, C.conference.x1 - 0.2, C.conference.z0 + 0.2, C.conference.z1 - 0.2, P.rug, `box-shadow:inset 0 0 0 ${.04 * M}px ${o.rug ? P.trim : mixc(P.trim, P.rug, 50)}`);
  w += box({ x: TABLE.x, z: TABLE.z, w: TABLE.w, d: TABLE.d, h: TABLE.h, top: P.deskTop, front: P.desk, side: dk(P.desk, 25) });
  for (const cx of [-7.0, -6.2, -5.4, -4.6]) w += solid(cx, TABLE.z + 0.95, 0.5, 0.45, 0.42, P.chair) + solid(cx, TABLE.z - 0.95, 0.5, 0.45, 0.42, P.chair);
  w += solid(TABLE.x, TABLE.z, 0.3, 0.3, 0.04, P.trim, TABLE.h) + solid(TABLE.x - 0.9, TABLE.z - 0.1, 0.09, 0.09, 0.1, P.mug, TABLE.h);
  w += floorDisc(TABLE_PAD.x, TABLE_PAD.z, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:5px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  w += areaSign(C.conference.x1, 2.85, 2.7, 'Conference', cam, 2.0);
  // ---- manager office (back left corner): glass on the front and the aisle side, door gap on the front. Chief sits here.
  w += glass('z', C.manager.z0, C.manager.x0, -5.2, P) + glass('x', C.manager.x1, C.manager.z0, C.manager.z1, P);
  w += solid(-5.2, C.manager.z0, 0.06, 0.06, WH, P.frame) + solid(-4.4, C.manager.z0, 0.06, 0.06, WH, P.frame);
  w += wallZ(C.manager.z0, -5.2, -4.4, 2.2, WH - 2.2, P.glassT, `box-shadow:inset 0 0 0 ${.025 * M}px ${P.frame}`);
  w += floorRect(C.manager.x0 + 0.1, C.manager.x1 - 0.1, C.manager.z0 + 0.1, C.manager.z1 - 0.1, P.rug, `box-shadow:inset 0 0 0 ${.03 * M}px ${mixc(P.trim, P.rug, 40)}`);
  w += plant(-7.6, 11.5, P, 1.2) + solid(-7.7, 9.4, 0.5, 1.4, 1.1, P.desk) + solid(-7.7, 9.4, 0.46, 1.3, 0.04, P.deskTop, 1.1);
  w += areaSign(-4.8, 2.85, 8.2, 'Manager', cam, 1.4);
  // ---- reception desk at the entrance (nobody is assigned; it is a landmark)
  w += box({ x: RECEPTION.x, z: RECEPTION.z, w: RECEPTION.w, d: RECEPTION.d, h: RECEPTION.h, top: P.deskTop, front: P.desk, side: dk(P.desk, 25) });
  w += face(RECEPTION.x, 0.52, RECEPTION.z - RECEPTION.d / 2 - 0.002, RECEPTION.w * 0.96, 0.05, '', P.trim);
  w += solid(RECEPTION.x - 0.6, RECEPTION.z + 0.05, 0.2, 0.16, 0.08, P.bezel, RECEPTION.h) + solid(RECEPTION.x + 0.5, RECEPTION.z, 0.09, 0.09, 0.1, P.mug, RECEPTION.h) + plant(RECEPTION.x + 0.85, RECEPTION.z + 0.05, P, 0.7);
  w += solid(RECEPTION.x + 0.15, RECEPTION.z + 0.7, 0.55, 0.12, 0.55, P.chair, 0.45) + solid(RECEPTION.x + 0.15, RECEPTION.z + 0.5, 0.5, 0.5, 0.06, P.chair, 0.42);
  w += areaSign(RECEPTION.x, 2.3, RECEPTION.z + 0.1, 'Reception', cam, 1.7);
  // ---- open plan: cubicle dividers (1.15 m) at both sides of every open-plan desk, plants and a water cooler
  for (const d of DESKS) if (!d.zone) for (const sx of [-1.0, 1.0]) w += solid(d.x + sx, d.z + 0.1, 0.05, 1.5, 1.15, P.cube);
  w += solid(3.9, 4.6, 0.38, 0.38, 1.0, P.desk) + solid(3.9, 4.6, 0.3, 0.3, 0.3, P.glassT.replace(/,\.\d+\)/, ',.5)'), 1.0);
  for (const [px_, pz] of [[-3.7, 7.0], [4.2, 10.8], [-3.6, 11.4], [3.9, 6.4]]) w += plant(px_, pz, P, px_ === -3.6 ? 1.2 : 1);
  // ---- break room (right front): half wall with a doorway, counter and sink, fridge, table with mugs, coffee maker
  w += solid(4.6, 1.3, 0.08, 1.0, 1.1, P.wall2) + solid(4.6, 4.45, 0.08, 1.9, 1.1, P.wall2);
  w += solid(7.6, 2.8, 0.7, 2.6, 0.95, P.desk) + solid(7.6, 2.8, 0.74, 2.64, 0.04, P.deskTop, 0.95) + solid(7.6, 2.0, 0.35, 0.4, 0.03, P.frame, 0.99);
  w += solid(7.6, 3.4, 0.2, 0.2, 0.28, P.trim, 0.99) + solid(7.45, 3.8, 0.09, 0.09, 0.1, P.mug, 0.99);
  w += solid(7.55, 4.85, 0.75, 0.7, 1.8, P.chair) + solid(7.2, 4.85, 0.02, 0.05, 0.7, P.frame, 0.7);
  w += solid(5.9, 3.0, 0.95, 0.95, 0.74, P.deskTop) + solid(5.7, 3.0, 0.09, 0.09, 0.1, P.mug, 0.74) + solid(6.1, 2.8, 0.09, 0.09, 0.1, P.mug, 0.74);
  for (const [cx, cz] of [[5.9, 2.2], [5.9, 3.8], [5.1, 3.0]]) w += solid(cx, cz, 0.42, 0.42, 0.42, P.chair);
  w += areaSign(4.6, 2.85, 2.7, 'Break room', cam, 1.9);
  w += floorDisc(6.0, 2.0, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:5px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  // ---- warehouse (back right): low wall with a wide opening, pallet racks along the back wall, boxes, roll-up door, work stool
  w += solid(4.6, 7.5, 0.1, 1.4, 1.2, P.wall2) + solid(4.6, 11.0, 0.1, 2.0, 1.2, P.wall2);
  for (const rx of [5.4, 6.8]) {
    w += solid(rx - 0.55, 11.5, 0.06, 0.5, 2.2, P.frame) + solid(rx + 0.55, 11.5, 0.06, 0.5, 2.2, P.frame);
    for (const sy of [0.2, 1.0, 1.8]) {
      w += solid(rx, 11.5, 1.2, 0.5, 0.05, P.frame, sy);
      w += solid(rx - 0.28, 11.5, 0.45, 0.4, 0.4, P.box, sy + 0.05) + solid(rx + 0.3, 11.5, 0.38, 0.4, 0.3, P.box, sy + 0.05);
    }
  }
  w += wallX(RW / 2 - 0.02, 8.0, 10.0, 0.1, 2.3, `repeating-linear-gradient(to bottom, ${P.frame} 0 ${.12 * M}px, ${dk(P.frame, 20)} ${.12 * M}px ${.14 * M}px)`);
  w += solid(7.1, 7.8, 0.9, 0.9, 0.12, dk(P.box, 20)) + solid(7.1, 7.8, 0.6, 0.6, 0.5, P.box, 0.12) + solid(5.6, 7.6, 0.5, 0.5, 0.5, P.box) + solid(5.6, 7.6, 0.4, 0.4, 0.4, P.box, 0.5);
  w += solid(7.0, 9.7, 0.34, 0.34, 0.5, P.chair);
  w += floorDisc(6.2, 8.6, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:5px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  w += areaSign(4.6, 2.85, 9.2, 'Warehouse', cam, 1.9);
  // entrance pad
  w += floorDisc(ENTRANCE.x, ENTRANCE.z, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:5px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  return w;
}

// ---- a bot standing, wandering, with its floor shadow, e.g. an idle bot in the break room or the warehouse
function stander(id, x, z, mood, frame, cam, dim, size = 1.1) {
  return floorDisc(x, z, 0.3, 'rgba(0,0,0,.35)') + spr(id, mood, frame, size, 0, x, z, cam, { dim });
}

// ---- HUD: reticle, optional rays and callout badges (projected from world metres)
function proj(cam, x, yUp, z, W, H, persp) {
  const dx = x - cam.x, dz = z - cam.z, a = cam.yaw * RAD, p = (cam.pitch || 0) * RAD;
  const xr = dx * Math.cos(a) - dz * Math.sin(a), zr = dx * Math.sin(a) + dz * Math.cos(a);
  const Y = (EYE - yUp) * M, Zc = -zr * M;                          // CSS coordinates: y down, z toward the viewer
  const Yp = Y * Math.cos(p) - Zc * Math.sin(p), Zp = Y * Math.sin(p) + Zc * Math.cos(p), depth = -Zp;
  return [W / 2 + xr * M * persp / depth, H / 2 + Yp * persp / depth];
}

function shot(id, theme, cam, { W = 1600, H = 900, persp = 800, content = '', hud = '', anns = [], reticle = true, stamp = true, label = '', roomOpts = {} }) {
  window.__theme = theme; PALX = PAL[theme];
  const sec = document.createElement('section');
  sec.className = 'shot' + (SKIN[theme].r === 0 ? ' sq' : '');
  sec.id = id; sec.style.cssText = `width:${W}px;height:${H}px;${themeVars(theme)}--wallc:${PAL[theme].bezel};`;
  const sky = PAL[theme].ceil;
  sec.innerHTML = `<div class="sky" style="background:${sky}"></div><div class="scene" style="perspective:${persp}px"><div class="world" style="transform:translateZ(${persp}px) rotateX(${cam.pitch || 0}deg) rotateY(${cam.yaw}deg) translate3d(${-cam.x * M}px,0,${cam.z * M}px)">${room(cam, roomOpts)}${content}</div></div>
    <div class="hud">${reticle ? `<svg viewBox="0 0 ${W} ${H}"><circle cx="${W / 2}" cy="${H / 2}" r="9" fill="none" stroke="#E8EAED" stroke-width="2.5" opacity=".95"/><circle cx="${W / 2}" cy="${H / 2}" r="2.5" fill="#E8EAED"/></svg>` : ''}${hud}</div>
    ${anns.map(([n, x, y]) => `<div class="ann" style="left:${Math.round(x - 15)}px;top:${Math.round(y - 15)}px"><b>${n}</b></div>`).join('')}
    <div class="stamp" style="${stamp ? '' : 'display:none'}">LOCKED 2026-12-03 · ${label || id} · EXAMPLE DATA · ${T[theme].name} theme</div>`;
  document.body.appendChild(sec);
  return sec;
}

window.OFFICE = { setTheme, M, EYE, px, mixc, dk, DESKS, DESK, TABLE, TABLE_PAD, ENTRANCE, RECEPTION, AREAS, PADS, RW, RD, WH, SIGN_LETTER, PAD_BACK, padOf, deskOf, SKIN, PAL, T, B, desk, room, shot, stander, spr, textPlane, face, box, solid, floorDisc, proj, faceCam, statusPill, STATUS, themeVars, ids: Object.keys(SKIN), getPal: () => PALX };
