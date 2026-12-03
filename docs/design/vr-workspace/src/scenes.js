;(() => {
const O = window.OFFICE, U = window.UI;
const { M, EYE, DESKS, DESK, TABLE, TABLE_PAD, ENTRANCE, B } = O;
const RAD = Math.PI / 180, bc = U.bc;
const deskOf = O.deskOf;
const TASKS = { mobile: 'Notify me: avatar PNGs', systems: 'Build 17 check', assistant: 'Wants to run a command' };
const BASE = {
  chief: { state: 'idle', stand: true }, design: { state: 'thinking' }, mobile: { state: 'working', task: TASKS.mobile }, assistant: { state: 'needs', task: TASKS.assistant },
  schedules: { state: 'sleeping' }, homelab: { state: 'idle', away: true }, systems: { state: 'working', task: TASKS.systems },
};
const deskSet = (cam, st, over = {}, target = null) => DESKS.map((d) => O.desk(d, { ...st[d.id], ...(over[d.id] || {}) }, cam, { frame: 0, target: d.id === target })).join('');
const dot = (cam, x, yUp, z, W, H, persp) => O.proj(cam, x, yUp, z, W, H, persp);

// ---- 02 first person from the entrance: the whole office, nothing selected
function overview(th, id, o = {}) {
  const cam = { x: ENTRANCE.x, z: ENTRANCE.z, yaw: 3, pitch: -3 }, W = 1600, H = 900, persp = 480;
  O.setTheme(th);
  let c = deskSet(cam, BASE) + O.stander('homelab', 4.0, 6.1, 'idle', 0, cam);
  c += window.appPanel(cam, -27, 1.0, 0.95, 0.55, window.chatPanel(th, { bot: 'chief', sub: 'gemma4:31b · Dork', speaker: true, placeholder: 'Message chief',
    msgs: [['bot', 'chief', '9:05 AM', 'Thanks. Issue 85 is with Design; I’ll merge the UI fixes once the comps are locked.']] }));
  const P = (id, dx = 0, y = 1.1, dz = 0) => { const d = deskOf(id); return dot(cam, d.x + dx, y, d.z + dz, W, H, persp); };
  O.shot(id, th, cam, { content: c, W, H, persp, label: id,
    anns: o.noAnn ? [] : [[1, ...P('design', 0, 2.6, 0.1)], [2, ...P('mobile', -0.5, 1.2, -0.2)], [3, ...P('assistant', 0.5, 1.4, 0.1)], [4, ...dot(cam, 1.6, 1.05, 2.7, W, H, persp)], [5, ...dot(cam, -3.8, 2.6, 2.7, W, H, persp)], [6, ...dot(cam, 4.6, 2.5, 2.7, W, H, persp)]] });
}
overview('classic', '02-overview-first-person');


// ---- 03 talking at a desk (design)
function talk(th, id, o = {}) {
  const d = deskOf('design'), pad = O.padOf(d), cam = { x: pad.x, z: pad.z, yaw: 0, pitch: -6 }, W = 1600, H = 900, persp = 540;
  O.setTheme(th);
  let c = deskSet(cam, BASE, { design: { state: 'thinking', mood: 'talking', task: null } }, 'design');
  // target ring: the bot you talk to gets a thick accent ring on the floor and an accent sign edge
  c += window.bubble('design', 'Drawing them now: the room row, New group chat, the room itself, @-mentions and Stop.', cam, d.x + 0.3, d.z + 0.1, 2.1, 1.15, { tail: 45 });
  c += window.appPanel(cam, 40, 1.4, 1.2, 0.85, window.chatPanel(th, { bot: 'design', sub: 'gemma4:31b · Dork', speaker: true, listening: false, placeholder: 'Hold the trigger to talk to design',
    msgs: [['me', 'where are the group chat comps?', true], ['bot', 'design', '9:31 AM', 'Drawing them now: the room row, New group chat, the room itself, @-mentions and Stop.', true]] }));
  const hud = (() => { const [bx, by] = dot(cam, d.x + 0.5, 0.8, d.z + 0.1, W, H, persp); return `<svg viewBox="0 0 ${W} ${H}"><path d="M${W - 120} ${H - 20} L${bx + 30} ${by + 30}" stroke="#E8EAED" stroke-width="3" stroke-dasharray="10 8" fill="none"/><circle cx="${bx + 30}" cy="${by + 30}" r="8" fill="#E8EAED"/></svg>`; })();
  const P = (x, y, z) => dot(cam, x, y, z, W, H, persp);
  O.shot(id, th, cam, { content: c, hud: o.noAnn ? '' : hud, W, H, persp, label: id,
    anns: o.noAnn ? [] : [[1, W - 120, H - 20], [2, ...P(d.x + 0.5, 0.01, d.z + 0.12 - 0.5)], [3, ...P(d.x - 0.62, 2.62, d.z + 0.1)], [4, ...P(d.x - 0.55, 1.15, d.z - DESK.d / 2 + 0.2)], [5, 1140, 760]] });
}
talk('classic', '03-talk-at-desk');

// ---- 04 group at the meeting table
function group(th, id, o = {}) {
  const cam = { x: TABLE_PAD.x, z: TABLE_PAD.z, yaw: 0, pitch: -5 }, W = 1600, H = 900, persp = 520;
  O.setTheme(th);
  const st = { ...BASE, schedules: { state: 'sleeping', away: true }, chief: { state: 'idle', away: true }, design: { state: 'thinking', away: true }, mobile: { state: 'working', task: TASKS.mobile, away: true } };
  let c = deskSet(cam, st);
  const seats = [['schedules', -7.0, 'idle'], ['design', -6.2, 'thinking'], ['chief', -5.4, 'talking'], ['mobile', -4.6, 'working']];
  for (const [id_, x, mood] of seats) c += O.floorDisc(x, 4.6, 0.3, 'rgba(0,0,0,.3)') + O.spr(id_, mood, 0, 1.0, 0.36, x, 4.6, cam);
  // the table sits in front of them: redraw it after the bots so the near edge hides their legs (CSS draws in z order; table is nearer)
  c += window.bubble('chief', 'Good. Mobile, issue 8 starts after the UI fixes, so hold until then.', cam, -5.4, 4.6, 2.05, 1.6, { tail: 50 });
  c += window.appPanel(cam, 46, 1.1, 1.3, 0.62, window.chatPanel(th, { room: true, sub: 'chief, design, mobile, schedules', speaker: true, hands: false, placeholder: 'Message Ops room',
    strip: `<span style="display:inline-flex;gap:8px;align-items:center">${U.av('design', 24, 'thinking')} design is thinking</span><span class="dim">·</span><span style="display:inline-flex;gap:8px;align-items:center">${U.av('mobile', 24, 'working')} mobile is working</span><span style="margin-left:auto" class="dim">chief speaking</span>`,
    msgs: [['bot', 'schedules', '9:02 AM', 'Morning. No calendar changes for the team today.'], ['me', 'everyone, what is on for today?', true], ['bot', 'chief', '9:32 AM', 'Good. Mobile, issue 8 starts after the UI fixes, so hold until then.', true]] }));
  const P = (x, y, z) => dot(cam, x, y, z, W, H, persp);
  O.shot(id, th, cam, { content: c, W, H, persp, label: id, roomOpts: { rug: true }, anns: o.noAnn ? [] : [[1, ...P(TABLE.x - 0.3, 0.74, TABLE.z - 0.35)], [2, ...P(-4.6, 1.4, 4.6)], [3, ...P(-5.4, 2.3, 4.6)], [4, ...P(-7.6, 0.02, 2.4)], [5, 1190, 450]] });
}
group('classic', '04-meeting-table');

// ---- 05 glancing at a busy bot's monitor (mobile)
function busy(th, id, o = {}) {
  const d = deskOf('mobile'), pad = O.padOf(d), W = 1600, H = 900, persp = 600;
  const mx = d.x - 0.55, mz = d.z - DESK.d / 2 + 0.2, yaw = Math.atan2(mx - pad.x, mz - pad.z) / RAD;
  const cam = { x: pad.x, z: pad.z, yaw, pitch: -5 };
  O.setTheme(th);
  let c = deskSet(cam, BASE, { mobile: { state: 'working', task: TASKS.mobile } });
  c += window.lens(d, cam, 1.1, [['Notify me: avatar PNGs', 'Working', 'Rendering the six sizes now, tests next.', 'Terminal · 9:12 AM'], ['Review release notes', 'Done', 'PASS, with two small wording nits.', 'Terminal · Yesterday'], ['Sync the ops calendar', 'Failed', 'The calendar answered 401. It needs a new key.', 'Terminal · Tue']],
    'Anything you say to mobile now waits its turn behind this run.');
  const P = (x, y, z) => dot(cam, x, y, z, W, H, persp);
  O.shot(id, th, cam, { content: c, W, H, persp, label: id, anns: o.noAnn ? [] : [[1, W / 2 + 330, 340], [2, W / 2 + 330, 490], [3, W / 2 + 330, 810], [4, ...P(d.x + 0.5, 1.2, d.z + 0.1)]] });
}
busy('classic', '05-busy-monitor');

for (const t of O.ids) overview(t, `_th-${t}`, { noAnn: true });
})();
