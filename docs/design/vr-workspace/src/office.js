// VR office comps. A CSS 3D scene in metres (x right, z away from you, y up), 300 px per metre, so angles in the README
// are what you measure in the PNGs. Every name, task, message and time is EXAMPLE DATA. The bots are the real sprites.
const M = 300, EYE = 1.55;
const RAD = Math.PI / 180;
const T = window.VRTHEMES, B = window.VRBOTS;
const px = (deg, R) => R * Math.tan(deg * RAD);                       // metres that subtend `deg` at R metres
const mixc = (a, b, p) => `color-mix(in srgb, ${a} ${p}%, ${b})`;
const dk = (c, p) => mixc('#000', c, p);                                // c darkened by p%

// ---- the office layout (metres). The room is 12 x 10; you enter at the front, z = 0.
const DESKS = [
  { id: 'chief', x: -4.5, z: 8.6 }, { id: 'design', x: -1.5, z: 8.6 }, { id: 'mobile', x: 1.5, z: 8.6 }, { id: 'assistant', x: 4.5, z: 8.6 },
  { id: 'schedules', x: -3, z: 4.8 }, { id: 'homelab', x: 0, z: 4.8 }, { id: 'systems', x: 3, z: 4.8 },
];
const DESK = { w: 1.8, d: 0.8, h: 0.74 };
const PAD_BACK = 1.4;                                                    // pad: this far in front of the desk's front edge
const padOf = (d) => ({ x: d.x, z: d.z - DESK.d / 2 - PAD_BACK });
const TABLE = { x: -3.6, z: 2.6, w: 3.4, d: 1.1, h: 0.74 };
const TABLE_PAD = { x: -3.6, z: 0.9 };
const deskOf = (id) => DESKS.find((d) => d.id === id);

// ---- theme skins (tokens from lib/themes.ts; room colours are the same family as each theme's chrome)
const SKIN = {
  classic: { ui: 'Inter, sans-serif', label: 'Inter, sans-serif', caps: 'none', r: 16, depth: 0, user: 'bubble', title: 'Inter, sans-serif' },
  terminal: { ui: 'JBM, monospace', label: 'JBM, monospace', caps: 'none', r: 0, depth: 0, user: 'rule', title: 'JBM, monospace', lower: true },
  paper: { ui: 'Inter, sans-serif', label: 'Inter, sans-serif', caps: 'none', r: 22, depth: 0, user: 'bubble', title: 'ISerif, serif' },
  arcade: { ui: 'SG, sans-serif', label: 'Pix, monospace', caps: 'uppercase', r: 18, depth: 3, user: 'bubble', title: 'Pix, monospace' },
};
const PAL = {
  classic: { floorA: '#1B1E23', floorB: '#22262C', wall: '#23272D', wall2: '#2E333A', desk: '#2A2D33', deskTop: '#3A3E46', trim: '#8B7CF6', bezel: '#0B0C0E', rug: '#202433', plant: '#2F7A57', pot: '#4B4F56', glass: '#1E2A44', chair: '#2E3340', cap: 1 },
  terminal: { floorA: '#070909', floorB: '#0D1213', wall: '#0F1415', wall2: '#172022', desk: '#12171A', deskTop: '#1E282A', trim: '#7CF5B0', bezel: '#000000', rug: '#0B0E0F', plant: '#2E6B4D', pot: '#2F3A3C', glass: '#0A2A20', chair: '#1B2224', cap: 1 },
  arcade: { floorA: '#17122E', floorB: '#201A42', wall: '#26204A', wall2: '#322B63', desk: '#332D63', deskTop: '#4A4473', trim: '#3DE0FF', bezel: '#0A0817', rug: '#2A1B52', plant: '#2F9E8A', pot: '#4A4473', glass: '#3A3470', chair: '#3A3470', cap: 1 },
  paper: { floorA: '#CDCDC6', floorB: '#D5D5CE', wall: '#E2E2DC', wall2: '#EDEDE8', desk: '#B8B8B0', deskTop: '#EDEDE8', trim: '#141414', bezel: '#2A2A28', rug: '#C2C2BA', plant: '#4F9A74', pot: '#9A9A92', glass: '#C3CFDB', chair: '#8E8E86', cap: 0.9 },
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
const faceCam = (x, z, cam) => `rotateY(${(-Math.atan2(x - cam.x, z - cam.z) / RAD).toFixed(2)}deg)`; // plane at (x,z) turned to face the camera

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
  const sitting = st.state !== 'stand' && !st.stand && st.state !== 'away';
  let out = '';
  out += floorDisc(d.x, d.z - DESK.d / 2 - PAD_BACK, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:${5}px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  // chair behind the desk, bot in front of it
  out += solid(d.x + 0.5, d.z + 0.55, 0.55, 0.12, 0.55, P.chair, 0.45);
  out += solid(d.x + 0.5, d.z + 0.3, 0.5, 0.5, 0.06, P.chair, 0.42);
  if (st.away) { /* the bot is elsewhere (meeting table, coffee corner); the chair and the monitor stay */ }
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
  out += monitor(d, st, cam, o);
  // hanging name sign (physical size: letters 0.14 m, readable to about 5 m)
  const sw = 1.0, sy = 2.4;
  const nm = SKIN[window.__theme].lower ? 'lowercase' : 'var(--caps)';
  const need = st.state === 'needs' ? `<span style="display:block;position:absolute;right:-${.06 * M}px;top:-${.06 * M}px;width:${.2 * M}px;height:${.2 * M}px;border-radius:50%;background:var(--need);color:var(--needt);font:700 ${.15 * M}px/${.2 * M}px var(--ui);text-align:center">!</span>` : '';
  out += textPlane(d.x, sy, d.z + 0.1, sw, `<div style="position:relative;background:var(--card);border:${(o.target ? .035 : .012) * M}px solid ${o.target ? 'var(--accent)' : bc};border-radius:calc(var(--r) * .4);text-align:center;padding:${.03 * M}px 0;font:600 ${.15 * M}px/1.1 var(--ui);text-transform:${nm};color:var(--text);box-shadow:0 var(--depth) 0 var(--depthc)">${d.id}${need}</div>`, cam);
  return out;
}

// ---- room shell, furniture, props
function room(cam, o = {}) {
  o = o || {};
  const P = PALX;
  let w = '';
  // floor tiles (the checker is a repeating background, 1 m tiles) and the back and side walls
  w += `<div class="f" style="width:${12 * M}px;height:${10 * M}px;left:${-6 * M}px;top:${-5 * M}px;transform:translate3d(0,${EYE * M}px,${-5 * M}px) rotateX(90deg);background-color:var(--floorA);background-image:linear-gradient(45deg,var(--floorB) 25%,transparent 25%,transparent 75%,var(--floorB) 75%),linear-gradient(45deg,var(--floorB) 25%,transparent 25%,transparent 75%,var(--floorB) 75%);background-size:${M}px ${M}px;background-position:0 0,${M / 2}px ${M / 2}px;"></div>`;
  w += `<div class="f" style="width:${12 * M}px;height:${3 * M}px;left:${-6 * M}px;top:${-1.5 * M}px;transform:translate3d(0,${(EYE - 1.5) * M}px,${-10 * M}px);background:var(--wall)"></div>`;
  w += face(0, 0.12, 9.99, 12, 0.24, '', dk(P.wall2, 0));
  w += `<div class="f" style="width:${10 * M}px;height:${3 * M}px;left:${-5 * M}px;top:${-1.5 * M}px;transform:translate3d(${-6 * M}px,${(EYE - 1.5) * M}px,${-5 * M}px) rotateY(90deg);background:${dk(P.wall, 12)}"></div>`;
  w += `<div class="f" style="width:${10 * M}px;height:${3 * M}px;left:${-5 * M}px;top:${-1.5 * M}px;transform:translate3d(${6 * M}px,${(EYE - 1.5) * M}px,${-5 * M}px) rotateY(90deg);background:${dk(P.wall, 12)}"></div>`;
  // night-window strip on the back wall, a trim stripe in the theme accent
  w += face(0, 2.85, 9.98, 12, 0.07, '', P.trim);
  for (const wx of [-3, 0, 3]) w += face(wx, 1.7, 9.97, 1.8, 0.9, '', P.glass, `box-shadow:inset 0 0 0 ${.03 * M}px ${P.deskTop}`);
  // meeting area: rug and table
  w += face(TABLE.x, 0.003, TABLE.z + 0.2, 4.6, 3.6, 'rotateX(90deg)', P.rug, `box-shadow:inset 0 0 0 ${.04 * M}px ${o.rug ? P.trim : mixc(P.trim, P.rug, 50)}`);
  w += box({ x: TABLE.x, z: TABLE.z, w: TABLE.w, d: TABLE.d, h: TABLE.h, top: P.deskTop, front: P.desk, side: dk(P.desk, 25) });
  for (const cx of [-4.95, -4.05, -3.15, -2.25]) w += solid(TABLE.x + (cx + 3.6), TABLE.z + 1.0, 0.5, 0.45, 0.42, P.chair);
  w += floorDisc(TABLE_PAD.x, TABLE_PAD.z, 0.38, 'transparent').replace('border-radius:50%', `border-radius:50%;border:5px solid ${mixc(P.trim, 'transparent', 70)};box-sizing:border-box`);
  // coffee corner and plants
  w += solid(4.9, 2.4, 0.9, 0.6, 1.0, P.desk) + solid(4.9, 2.4, 0.3, 0.3, 0.12, P.trim, 1.0);
  for (const [px_, pz] of [[5.4, 0.9], [-5.4, 9.2], [5.4, 9.2], [2.8, 2.0]]) w += solid(px_, pz, 0.34, 0.34, 0.3, P.pot) + solid(px_, pz, 0.3, 0.3, 0.7, P.plant, 0.3);
  return w;
}

// ---- a bot standing, wandering, with its floor shadow, e.g. idle bots by the coffee corner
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
  const sky = theme === 'paper' ? '#C9C9C2' : PAL[theme].wall;
  sec.innerHTML = `<div class="sky" style="background:${sky}"></div><div class="scene" style="perspective:${persp}px"><div class="world" style="transform:translateZ(${persp}px) rotateX(${cam.pitch || 0}deg) rotateY(${cam.yaw}deg) translate3d(${-cam.x * M}px,0,${cam.z * M}px)">${room(cam, roomOpts)}${content}</div></div>
    <div class="hud">${reticle ? `<svg viewBox="0 0 ${W} ${H}"><circle cx="${W / 2}" cy="${H / 2}" r="9" fill="none" stroke="#E8EAED" stroke-width="2.5" opacity=".95"/><circle cx="${W / 2}" cy="${H / 2}" r="2.5" fill="#E8EAED"/></svg>` : ''}${hud}</div>
    ${anns.map(([n, x, y]) => `<div class="ann" style="left:${Math.round(x - 15)}px;top:${Math.round(y - 15)}px"><b>${n}</b></div>`).join('')}
    <div class="stamp" style="${stamp ? '' : 'display:none'}">LOCKED 2026-12-03 · ${label || id} · EXAMPLE DATA · ${T[theme].name} theme</div>`;
  document.body.appendChild(sec);
  return sec;
}

window.OFFICE = { setTheme, M, EYE, px, mixc, dk, DESKS, DESK, TABLE, TABLE_PAD, PAD_BACK, padOf, deskOf, SKIN, PAL, T, B, desk, room, shot, stander, spr, textPlane, face, box, solid, floorDisc, proj, faceCam, statusPill, STATUS, themeVars, ids: Object.keys(SKIN), getPal: () => PALX };
