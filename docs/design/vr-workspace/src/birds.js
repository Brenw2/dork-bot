;(() => {
const O = window.OFFICE, U = window.UI;
const { DESKS, DESK, TABLE, TABLE_PAD, B, T, SKIN, PAL, mixc } = O;
const bc = U.bc, RAD = U.RAD;
const S = 80;                                    // px per metre in the bird's-eye
const TASKS = { mobile: 'Notify me: avatar PNGs', systems: 'Build 17 check', assistant: 'Wants to run a command' };
const STATE = {
  chief: { s: 'Idle', stand: true }, design: { s: 'Thinking', mood: 'thinking' }, mobile: { s: 'Working', mood: 'working', task: TASKS.mobile }, assistant: { s: 'Needs you', mood: 'idle', task: TASKS.assistant, need: true },
  schedules: { s: 'Asleep', mood: 'sleeping' }, homelab: { s: 'Idle', away: true }, systems: { s: 'Working', mood: 'working', task: TASKS.systems },
};

window.birdsEye = function (id, th) {
  window.__theme = th;
  const P = PAL[th], sk = SKIN[th], W = 1700, H = 940, ox = 70, oy = 70, RW = 12 * S, RH = 10 * S;
  const X = (x) => ox + (x + 6) * S, Y = (z) => oy + (10 - z) * S;
  const sec = document.createElement('section');
  sec.className = 'shot' + (sk.r === 0 ? ' sq' : ''); sec.id = id;
  sec.style.cssText = `width:${W}px;height:${H}px;${O.themeVars(th)}background:${th === 'paper' ? '#BDBDB6' : 'var(--bg)'}`;
  let h = '';
  const rect = (x, z, w, d, bg, extra = '') => `<div style="position:absolute;left:${X(x - w / 2)}px;top:${Y(z + d / 2)}px;width:${w * S}px;height:${d * S}px;background:${bg};${extra}"></div>`;
  // floor, walls
  h += `<div style="position:absolute;left:${ox}px;top:${oy}px;width:${RW}px;height:${RH}px;background-color:${P.floorA};background-image:linear-gradient(45deg,${P.floorB} 25%,transparent 25%,transparent 75%,${P.floorB} 75%),linear-gradient(45deg,${P.floorB} 25%,transparent 25%,transparent 75%,${P.floorB} 75%);background-size:${S}px ${S}px;background-position:0 0,${S / 2}px ${S / 2}px;box-shadow:0 0 0 14px ${P.wall2}"></div>`;
  for (const wx of [-3, 0, 3]) h += rect(wx, 9.93, 1.8, 0.14, P.glass, `box-shadow:0 0 0 3px ${P.deskTop}`);
  h += rect(0, 10.02, 12, 0.06, P.trim);
  h += `<div style="position:absolute;left:${X(-0.9)}px;top:${Y(0) - 3}px;width:${1.8 * S}px;height:16px;background:${P.rug}"></div><div style="position:absolute;left:${X(-0.9)}px;top:${Y(0) + 22}px;width:${1.8 * S}px;font:600 14px Inter;color:#C9CDD3;text-align:center;letter-spacing:.5px">ENTRANCE</div>`;
  // meeting area
  h += rect(TABLE.x, TABLE.z + 0.2, 4.6, 3.6, P.rug, `box-shadow:inset 0 0 0 4px ${mixc(P.trim, P.rug, 50)}`);
  h += rect(TABLE.x, TABLE.z, TABLE.w, TABLE.d, P.deskTop, `box-shadow:0 0 0 3px ${P.desk}`);
  for (const dx of [-1.35, -0.45, 0.45, 1.35]) { h += rect(TABLE.x + dx, TABLE.z + 1.0, 0.5, 0.45, P.chair) + rect(TABLE.x + dx, TABLE.z - 1.0, 0.5, 0.45, P.chair); }
  h += `<div style="position:absolute;left:${X(TABLE.x - 1.7)}px;top:${Y(TABLE.z) - 11}px;width:${3.4 * S}px;text-align:center;font:700 17px var(--ui);letter-spacing:.4px;color:var(--text);text-transform:var(--caps)">Meeting table</div>`;
  // coffee corner + plants
  h += rect(4.9, 2.4, 0.9, 0.6, P.desk) + rect(4.9, 2.4, 0.3, 0.3, P.trim);
  for (const [x, z] of [[5.5, 0.7], [-5.6, 6.6], [5.6, 6.6], [2.8, 2.0]]) h += rect(x, z, 0.5, 0.5, P.plant, 'border-radius:50%;box-shadow:0 0 0 4px ' + P.pot);
  h += `<div style="position:absolute;left:${X(3.9)}px;top:${Y(1.55)}px;width:${2 * S}px;text-align:center;font:600 15px var(--ui);color:var(--dim)">Coffee corner</div>`;
  // teleport pads
  const pad = (x, z, r = 0.38) => `<div style="position:absolute;left:${X(x - r)}px;top:${Y(z + r)}px;width:${r * 2 * S}px;height:${r * 2 * S}px;border-radius:50%;border:4px solid ${mixc(P.trim, 'transparent', 75)};box-sizing:border-box"></div>`;
  for (const d of DESKS) h += pad(O.padOf(d).x, O.padOf(d).z);
  h += pad(TABLE_PAD.x, TABLE_PAD.z) + pad(0, 0.9);
  // desks
  for (const d of DESKS) {
    const st = STATE[d.id], col = bc(d.id);
    h += rect(d.x + 0.55, d.z + 0.45, 0.6, 0.5, th === 'paper' ? P.chair : P.desk, `box-shadow:0 0 0 3px ${P.chair}`);
    h += rect(d.x, d.z, DESK.w, DESK.d, P.deskTop, `box-shadow:0 0 0 3px ${P.desk}`);
    h += rect(d.x, d.z - DESK.d / 2 + 0.03, DESK.w * 0.96, 0.06, col);
    // monitor, seen from above: a thin bar with the status lamp
    const lamp = st.need ? 'var(--need)' : st.s === 'Working' ? col : st.s === 'Thinking' ? mixc(col, 'var(--dim)', 50) : 'var(--faint)';
    h += rect(d.x - 0.55, d.z - 0.12, 0.8, 0.08, P.bezel) + rect(d.x - 0.55 + 0.34, d.z - 0.12, 0.08, 0.1, lamp, 'border-radius:2px');
    const sp = 0.95 * S;
    const bx = st.stand ? d.x - 1.25 : d.x + 0.55, bz = st.stand ? d.z - 0.2 : d.z + 0.15;
    if (!st.away) h += `<div style="position:absolute;left:${X(bx) - sp / 2}px;top:${Y(bz) - sp / 2}px;width:${sp}px;height:${sp}px" class="spr">${(B[d.id].svg[st.mood || 'idle'])[0]}</div>`;
    // name + status
    const txtCol = st.need ? 'var(--need)' : 'var(--text)';
    h += `<div style="position:absolute;left:${X(d.x - 1.1)}px;top:${Y(d.z + 0.5) - 30}px;width:${2.2 * S}px;white-space:nowrap;text-align:center;font:700 17px/1 var(--ui);color:var(--text);text-transform:var(--caps)">${d.id} <span style="font-weight:600;font-size:14px;color:${st.need ? 'var(--need)' : 'var(--dim)'}">· ${st.s}${st.need ? ' !' : ''}</span></div>`;
  }
  // homelab's wander path to the coffee corner
  const hd = O.deskOf('homelab');
  const path = [[hd.x + 0.5, hd.z - 0.9], [1.4, 3.6], [3.0, 3.0], [4.2, 2.1]];
  let pts = path.map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
  h += `<svg style="position:absolute;inset:0;width:${W}px;height:${H}px;overflow:visible"><polyline points="${pts}" fill="none" stroke="#E8EAED" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" opacity=".85"/></svg>`;
  const wsp = 0.95 * S;
  h += `<div style="position:absolute;left:${X(4.45) - wsp / 2}px;top:${Y(2.0) - wsp / 2}px;width:${wsp}px;height:${wsp}px" class="spr">${B.homelab.svg.idle[0]}</div>`;
  // you, with the first-person view cone (02)
  const cx = X(0.6), cy = Y(0.9);
  const cone = (a) => [cx + 640 * Math.sin(a * RAD), cy - 640 * Math.cos(a * RAD)];
  h += `<svg style="position:absolute;inset:0;width:${W}px;height:${H}px"><polygon points="${cx},${cy} ${cone(-48)} ${cone(48)}" fill="#E8EAED" opacity=".08"/><circle cx="${cx}" cy="${cy}" r="12" fill="#E8EAED"/><polygon points="${cx},${cy - 24} ${cx - 8},${cy - 12} ${cx + 8},${cy - 12}" fill="#E8EAED"/></svg>`;
  h += `<div style="position:absolute;left:${cx + 22}px;top:${cy - 6}px;font:600 15px Inter;color:#E8EAED">You (view of 02)</div>`;
  // callout badges
  const ann = (n, x, y) => `<div class="ann" style="left:${x - 15}px;top:${y - 15}px"><b>${n}</b></div>`;
  h += ann(1, X(-1.5 - 0.5), Y(8.6 - 0.12) + 0) + ann(2, X(O.padOf(DESKS[1]).x) + 50, Y(O.padOf(DESKS[1]).z)) + ann(3, X(TABLE.x + 1.4), Y(TABLE.z - 0.8)) + ann(4, X(3.9), Y(2.05)) + ann(5, X(0), Y(0.9) + 30) + ann(6, X(1.5 + 0.55) + 56, Y(8.6 + 0.45));
  // key
  const kx = ox + RW + 60, ky = oy;
  const row = (n, t, d) => `<div style="display:flex;gap:14px;margin-bottom:22px"><div class="ann" style="position:static"><b>${n}</b></div><div><div style="font:700 19px/1.2 Inter;color:#ECEDEF">${t}</div><div style="font:400 16px/1.4 Inter;color:#B9BEC6;margin-top:4px">${d}</div></div></div>`;
  h += `<div style="position:absolute;left:${kx}px;top:${ky}px;width:${W - kx - 30}px"><div style="font:700 26px/1.2 Inter;color:#ECEDEF;margin-bottom:6px">The office, from above</div><div style="font:400 16px/1.4 Inter;color:#B9BEC6;margin-bottom:26px">12 x 10 m. One desk for each real bot: assistant, chief, design, homelab, mobile, schedules, systems. Example state shown.</div>
    ${row(1, 'Monitor on each desk', 'The current Work task and the status: Working, Thinking, Idle, Asleep or the red Needs you. The lamp on top shows the same from across the room.')}
    ${row(2, 'Teleport pad, 1.4 m from the desk', 'One per desk, one at the meeting table, one at the entrance. Close enough to read the monitor and to be the bot you are facing.')}
    ${row(3, 'Meeting table', 'Walk here or say “everyone”. The bots in the room gather on the far side; the rest stay at their desks.')}
    ${row(4, 'Coffee corner', 'Idle bots wander here, stretch or stand by their desk (chief, left). A sleeping bot dozes at the desk (schedules).')}
    ${row(5, 'Entrance', 'You start here. No bot is picked until you go to a desk, face one, or say a name.')}
    ${row(6, 'Chair', 'Bots sit and type at the desk when Working, and turn to you when you talk to them.')}
    <div style="font:400 15px/1.4 Inter;color:#9298A0;margin-top:12px">Pixel bots, drawn from lib/sprites.ts. Names and tasks are example data. Dotted line: homelab walking to the coffee corner.</div></div>`;
  sec.innerHTML = `<div style="position:absolute;inset:0">${h}</div><div class="stamp" style="color:#aaa">LOCKED 2026-12-03 · ${id} · EXAMPLE DATA · ${T[th].name} theme</div>`;
  document.body.appendChild(sec);
};
window.birdsEye('01-overview-birds-eye', 'classic');
})();
