;(() => {
const O = window.OFFICE, U = window.UI;
const { DESKS, DESK, TABLE, TABLE_PAD, ENTRANCE, RECEPTION, AREAS, PADS, B, T, SKIN, PAL, mixc, RW, RD } = O;
const bc = U.bc, RAD = U.RAD;
const S = 66;                                    // px per metre in the bird's-eye
const TASKS = { mobile: 'Notify me: avatar PNGs', systems: 'Build 17 check', assistant: 'Wants to run a command' };
const STATE = {
  chief: { s: 'Idle', stand: true }, design: { s: 'Thinking', mood: 'thinking' }, mobile: { s: 'Working', mood: 'working', task: TASKS.mobile }, assistant: { s: 'Needs you', mood: 'idle', task: TASKS.assistant, need: true },
  schedules: { s: 'Asleep', mood: 'sleeping' }, homelab: { s: 'Idle', away: true }, systems: { s: 'Working', mood: 'working', task: TASKS.systems },
};

window.birdsEye = function (id, th) {
  window.__theme = th;
  const P = PAL[th], sk = SKIN[th], W = 1700, H = 940, ox = 50, oy = 60, PW = RW * S, PH = RD * S;
  const X = (x) => ox + (x + RW / 2) * S, Y = (z) => oy + (RD - z) * S;
  const sec = document.createElement('section');
  sec.className = 'shot' + (sk.r === 0 ? ' sq' : ''); sec.id = id;
  sec.style.cssText = `width:${W}px;height:${H}px;${O.themeVars(th)}background:${th === 'paper' ? '#BDBDB6' : 'var(--bg)'}`;
  let h = '';
  const rect = (x0, x1, z0, z1, bg, extra = '') => `<div style="position:absolute;left:${X(x0)}px;top:${Y(z1)}px;width:${(x1 - x0) * S}px;height:${(z1 - z0) * S}px;background:${bg};${extra}"></div>`;
  const rc = (x, z, w, d, bg, extra = '') => rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2, bg, extra);
  const label = (x, z, t, size = 15, col = 'var(--dim)', w = 3) => `<div style="position:absolute;left:${X(x - w / 2)}px;top:${Y(z) - size * .6}px;width:${w * S}px;text-align:center;font:700 ${size}px/1.2 var(--ui);color:${col};text-transform:var(--caps);letter-spacing:.3px">${t}</div>`;
  const ring = (x, z, r = 0.38) => `<div style="position:absolute;left:${X(x - r)}px;top:${Y(z + r)}px;width:${r * 2 * S}px;height:${r * 2 * S}px;border-radius:50%;border:4px solid ${mixc(P.trim, 'transparent', 75)};box-sizing:border-box"></div>`;
  // carpet, walls
  h += `<div style="position:absolute;left:${ox}px;top:${oy}px;width:${PW}px;height:${PH}px;background-color:${P.floorA};background-image:linear-gradient(45deg,${P.floorB} 25%,transparent 25%,transparent 75%,${P.floorB} 75%),linear-gradient(45deg,${P.floorB} 25%,transparent 25%,transparent 75%,${P.floorB} 75%);background-size:${S}px ${S}px;background-position:0 0,${S / 2}px ${S / 2}px;box-shadow:0 0 0 12px ${P.wall2}"></div>`;
  // windows on the back wall, trim
  for (const wx of [-2.6, 0, 2.6]) h += rect(wx - 0.9, wx + 0.9, 11.9, 12.05, P.glass, `box-shadow:0 0 0 2px ${P.deskTop}`);
  h += rect(-8, 8, 12.05, 12.12, P.trim);
  // areas
  const A = AREAS, glassBox = (a, extra = '') => rect(a.x0, a.x1, a.z0, a.z1, 'transparent', `box-shadow:inset 0 0 0 5px ${P.frame};${extra}`);
  // conference room (left front) with a door gap on the aisle side, open at the front
  h += rect(A.conference.x0, A.conference.x1, A.conference.z0, A.conference.z1, P.rug, `box-shadow:inset 0 0 0 3px ${mixc(P.trim, P.rug, 50)}`);
  h += rect(A.conference.x0, A.conference.x1, A.conference.z1 - 0.06, A.conference.z1, P.glassT.replace(/\.\d+\)/, '.7)'), `outline:3px solid ${P.frame}`);
  h += rect(A.conference.x1 - 0.06, A.conference.x1, A.conference.z0, 2.2, P.frame) + rect(A.conference.x1 - 0.06, A.conference.x1, 3.2, A.conference.z1, P.frame);
  h += rc(TABLE.x, TABLE.z, TABLE.w, TABLE.d, P.deskTop, `box-shadow:0 0 0 3px ${P.desk}`);
  for (const cx of [-7.0, -6.2, -5.4, -4.6]) h += rc(cx, TABLE.z + 0.95, 0.5, 0.45, P.chair) + rc(cx, TABLE.z - 0.95, 0.5, 0.45, P.chair);
  h += label(TABLE.x, TABLE.z, 'Conference table', 16, 'var(--text)', 3);
  h += label(-5.9, 5.2, 'Conference room', 15, 'var(--dim)', 3);
  // manager office (back left): glass front with a door gap, glass on the aisle side
  h += rect(A.manager.x0, A.manager.x1, A.manager.z0, A.manager.z1, P.rug, `box-shadow:inset 0 0 0 3px ${mixc(P.trim, P.rug, 40)}`);
  h += rect(A.manager.x0, -5.2, A.manager.z0, A.manager.z0 + 0.06, P.frame) + rect(A.manager.x1 - 0.06, A.manager.x1, A.manager.z0, A.manager.z1, P.frame);
  h += label(-6.2, 8.55, 'Manager office', 15, 'var(--dim)', 3);
  // break room (right front): half wall with a doorway, counter, fridge, table
  h += rect(A.kitchen.x0, A.kitchen.x1, A.kitchen.z0, A.kitchen.z1, P.vinyl, `box-shadow:inset 0 0 0 3px ${P.frame}`);
  h += rect(4.56, 4.64, 1.0, 1.8, P.wall2) + rect(4.56, 4.64, 3.5, 5.4, P.wall2);
  h += rc(7.6, 2.8, 0.7, 2.6, P.desk, `box-shadow:0 0 0 2px ${P.deskTop}`) + rc(7.55, 4.85, 0.75, 0.7, P.chair) + rc(7.6, 3.4, 0.2, 0.2, P.trim);
  h += rc(5.9, 3.0, 0.95, 0.95, P.deskTop, `box-shadow:0 0 0 2px ${P.desk}`);
  for (const [cx, cz] of [[5.9, 2.2], [5.9, 3.8], [5.1, 3.0]]) h += rc(cx, cz, 0.42, 0.42, P.chair);
  h += label(6.3, 1.45, 'Break room', 15, 'var(--dim)', 2.4);
  // warehouse (back right): low wall with a wide opening, racks, boxes, roll-up door
  h += rect(A.warehouse.x0, A.warehouse.x1, A.warehouse.z0, A.warehouse.z1, P.concrete, `box-shadow:inset 0 0 0 3px ${P.frame}`);
  h += rect(4.55, 4.65, 6.8, 8.2, P.wall2) + rect(4.55, 4.65, 10.0, 12, P.wall2);
  for (const rx of [5.4, 6.8]) h += rc(rx, 11.5, 1.2, 0.5, P.frame) + rc(rx - 0.28, 11.5, 0.45, 0.4, P.box) + rc(rx + 0.3, 11.5, 0.38, 0.4, P.box);
  h += rc(7.1, 7.8, 0.9, 0.9, P.box) + rc(5.6, 7.6, 0.5, 0.5, P.box) + rc(7.0, 9.7, 0.34, 0.34, P.chair, 'border-radius:50%');
  h += rect(7.94, 8.0, 8.0, 10.0, P.frame);
  h += label(6.3, 7.1, 'Warehouse', 15, 'var(--dim)', 2.4);
  // reception
  h += rc(RECEPTION.x, RECEPTION.z, RECEPTION.w, RECEPTION.d, P.deskTop, `box-shadow:0 0 0 3px ${P.desk}`) + rc(RECEPTION.x, RECEPTION.z - RECEPTION.d / 2 + 0.03, RECEPTION.w * .96, 0.06, P.trim) + rc(RECEPTION.x + 0.15, RECEPTION.z + 0.6, 0.5, 0.5, P.chair);
  h += label(RECEPTION.x, RECEPTION.z - 0.7, 'Reception', 15, 'var(--dim)', 2.4);
  // plants, water cooler
  for (const [x, z] of [[-3.7, 7.0], [4.2, 10.8], [-3.6, 11.4], [3.9, 6.4], [-7.6, 11.5]]) h += rc(x, z, 0.5, 0.5, P.plant, `border-radius:50%;box-shadow:0 0 0 4px ${P.pot}`);
  h += rc(3.9, 4.6, 0.38, 0.38, P.glassT.replace(/\.\d+\)/, '.8)'), `border-radius:50%;box-shadow:0 0 0 3px ${P.frame}`);
  // teleport pads: a ring at every desk, the conference room, the break room, the warehouse and the entrance
  for (const d of DESKS) h += ring(O.padOf(d).x, O.padOf(d).z);
  for (const p of PADS) h += ring(p.x, p.z);
  // desks, cubicle dividers, bots
  for (const d of DESKS) {
    const st = STATE[d.id], col = bc(d.id);
    if (!d.zone) for (const sx of [-1.0, 1.0]) h += rc(d.x + sx, d.z + 0.1, 0.07, 1.5, P.cube);
    h += rc(d.x + 0.5, d.z + 0.45, 0.5, 0.5, P.chair, `box-shadow:0 0 0 2px ${P.desk}`);
    h += rc(d.x, d.z, DESK.w, DESK.d, P.deskTop, `box-shadow:0 0 0 3px ${P.desk}`);
    h += rc(d.x, d.z - DESK.d / 2 + 0.03, DESK.w * 0.96, 0.06, col);
    const lamp = st.need ? 'var(--need)' : st.s === 'Working' ? col : st.s === 'Thinking' ? mixc(col, 'var(--dim)', 50) : 'var(--faint)';
    h += rc(d.x - 0.55, d.z - 0.12, 0.8, 0.08, P.bezel) + rc(d.x - 0.55 + 0.34, d.z - 0.12, 0.08, 0.1, lamp, 'border-radius:2px');
    const sp = 0.95 * S;
    const bx = st.stand ? d.x - 1.25 : d.x + 0.55, bz = st.stand ? d.z - 0.2 : d.z + 0.15;
    if (!st.away) h += `<div style="position:absolute;left:${X(bx) - sp / 2}px;top:${Y(bz) - sp / 2}px;width:${sp}px;height:${sp}px" class="spr">${(B[d.id].svg[st.mood || 'idle'])[0]}</div>`;
    h += `<div style="position:absolute;left:${X(d.x - 1.1)}px;top:${Y(d.z - 0.55) - 8}px;width:${2.2 * S}px;white-space:nowrap;text-align:center;font:700 16px/1 var(--ui);color:var(--text);text-transform:var(--caps)">${d.id} <span style="font-weight:600;font-size:13px;color:${st.need ? 'var(--need)' : 'var(--dim)'}">· ${st.s}${st.need ? ' !' : ''}</span></div>`;
  }
  // homelab: idle, walking from its desk to the warehouse (dotted line), shown on the way
  const hd = O.deskOf('homelab');
  const path = [[hd.x + 0.4, hd.z + 0.9], [2.9, 6.5], [4.1, 7.4], [5.2, 8.6], [6.0, 9.1]];
  const pts = path.map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
  h += `<svg style="position:absolute;inset:0;width:${W}px;height:${H}px;overflow:visible"><polyline points="${pts}" fill="none" stroke="#E8EAED" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" opacity=".85"/></svg>`;
  const wsp = 0.95 * S;
  h += `<div style="position:absolute;left:${X(4.1) - wsp / 2}px;top:${Y(7.4) - wsp / 2}px;width:${wsp}px;height:${wsp}px" class="spr">${B.homelab.svg.idle[0]}</div>`;
  // you, at the entrance, with the first-person view cone of 02
  const cx = X(ENTRANCE.x), cy = Y(ENTRANCE.z);
  const cone = (a) => [cx + 760 * Math.sin((a + 3) * RAD), cy - 760 * Math.cos((a + 3) * RAD)];
  h += `<svg style="position:absolute;inset:0;width:${W}px;height:${H}px"><polygon points="${cx},${cy} ${cone(-58)} ${cone(58)}" fill="#E8EAED" opacity=".07"/><circle cx="${cx}" cy="${cy}" r="12" fill="#E8EAED"/><polygon points="${cx},${cy - 24} ${cx - 8},${cy - 12} ${cx + 8},${cy - 12}" fill="#E8EAED"/></svg>`;
  h += `<div style="position:absolute;left:${cx + 22}px;top:${cy - 10}px;font:600 15px Inter;color:#E8EAED">You (view of 02)</div>`;
  h += `<div style="position:absolute;left:${X(-0.9)}px;top:${cy + 22}px;width:${1.8 * S}px;font:700 14px Inter;color:#C9CDD3;text-align:center;letter-spacing:.8px">ENTRANCE</div>`;
  // callout badges
  const ann = (n, x, y) => `<div class="ann" style="left:${x - 15}px;top:${y - 15}px"><b>${n}</b></div>`;
  h += ann(1, X(-1.5 - 0.55), Y(8.4 - 0.12)) + ann(2, X(O.padOf(DESKS[4]).x) + 44, Y(O.padOf(DESKS[4]).z)) + ann(3, X(-5.9), Y(TABLE.z + 1.4)) + ann(4, X(6.2), Y(2.0)) + ann(5, X(6.6), Y(9.0)) + ann(6, X(-7.4), Y(10.0)) + ann(7, X(RECEPTION.x + RECEPTION.w / 2 + 0.35), Y(RECEPTION.z)) + ann(8, X(ENTRANCE.x) - 44, Y(ENTRANCE.z));
  // key
  const kx = ox + PW + 50, ky = oy - 10;
  const row = (n, t, d) => `<div style="display:flex;gap:14px;margin-bottom:15px"><div class="ann" style="position:static"><b>${n}</b></div><div><div style="font:700 18px/1.2 Inter;color:#ECEDEF">${t}</div><div style="font:400 15px/1.35 Inter;color:#B9BEC6;margin-top:3px">${d}</div></div></div>`;
  h += `<div style="position:absolute;left:${kx}px;top:${ky}px;width:${W - kx - 24}px"><div style="font:700 25px/1.2 Inter;color:#ECEDEF;margin-bottom:6px">The office, from above</div><div style="font:400 15px/1.4 Inter;color:#B9BEC6;margin-bottom:18px">16 x 12 m, 3 m ceiling. A generic paper-company branch (original art). One desk per real bot: assistant, chief, design, homelab, mobile, schedules, systems. Example state shown.</div>
    ${row(1, 'Monitor on each desk', 'Current Work task and status: Working, Thinking, Idle, Asleep or the red Needs you. Lamp on top shows it from across the room.')}
    ${row(2, 'Teleport pad, 1.4 m from the desk', 'One per desk, plus the conference room, break room, warehouse and entrance.')}
    ${row(3, 'Conference room', 'Glass walls, table. Walk here or say “everyone”: the bots in that room gather on the far side.')}
    ${row(4, 'Break room', 'Counter, fridge, table, coffee maker. Idle bots wander here.')}
    ${row(5, 'Warehouse', 'Racks and boxes at the back: the idle bots’ spot (homelab, dotted path).')}
    ${row(6, 'Manager office', 'Glass corner office. Chief sits here, stands to stretch when idle.')}
    ${row(7, 'Reception desk', 'A landmark at the entrance. No bot is assigned to it.')}
    ${row(8, 'Entrance', 'You start here. Nobody is the target until you go to a desk, face a bot, or say a name.')}
    <div style="font:400 14px/1.4 Inter;color:#9298A0;margin-top:4px">Open plan: six desks in two staggered rows with cubicle dividers. Pixel bots from lib/sprites.ts. Names and tasks are example data.</div></div>`;
  sec.innerHTML = `<div style="position:absolute;inset:0">${h}</div><div class="stamp" style="color:#aaa">LOCKED 2026-12-03 · ${id} · EXAMPLE DATA · ${T[th].name} theme</div>`;
  document.body.appendChild(sec);
};
window.birdsEye('01-overview-birds-eye', 'classic');
})();
