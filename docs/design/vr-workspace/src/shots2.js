;(() => {
const C = window.COMPS, { shot, roomBots, board, bubbleMine, msgBot, P, line, px, ROSTER, caption, inspect, icon, T } = C;
const idx = (id) => ROSTER.findIndex((b) => b.id === id);
const fsB = px(2.0, C.R_BOARD);
const spoken = (t) => `<span style="display:inline-flex;vertical-align:-4px;margin-right:8px;opacity:.8">${icon.mic(Math.round(fsB * .9))}</span>${t}`;

// ---- shared scenes, one function per shot so the themes board can reuse them
function talk(th, id, W = 1600, H = 900, extra = {}) {
  window.__theme = th;
  const cam = { W, H, persp: 800, yaw: 16 };
  const i = idx('design');
  const msgs = [bubbleMine(spoken('where are the group chat comps?'), '', fsB),
    msgMine = msgBot('design', '9:31 AM', 'Drawing them now: the room row, New group chat, the room itself, @-mentions, approvals and Stop.', fsB, true)].join('');
  const content = roomBots(th, { design: { mood: 'talking', ring: 'target' }, chief: { dim: .5 }, assistant: { dim: .5 }, mobile: { dim: .5 }, schedules: { dim: .5 }, homelab: { dim: .5 }, scout: { dim: .5 } }) +
    board({ bot: 'design', sub: 'gemma4:31b · Dork', msgs, speaker: true, mood: 'talking', placeholder: 'Hold the trigger to talk to design', target: { id: 'design', label: 'design', color: C.bcol('design') } }) +
    caption(i, 'Drawing them now: the room row, New group chat, the room itself…', { id: 'design', speaking: true, more: true });
  const [bx, by] = P(cam, 32, -4, C.R_BOT);
  const hud = `<svg viewBox="0 0 ${W} ${H}">${line(W - 150, H - 40, bx + 20, by + 40, '#E8EAED', '10 8')}<circle cx="${bx + 20}" cy="${by + 40}" r="9" fill="#E8EAED"/></svg>`;
  const q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, W - 150, H - 70], [2, ...q(0, 6, C.R_BOARD)], [3, ...q(32, 15, C.R_BOT - 40)], [4, ...q(6, -4, C.R_BOARD)],
  ];
  return shot(id, th, { W, H, persp: 800, yaw: 16, content, hud, anns, label: id });
}
function group(th, id, W = 1600, H = 900, extra = {}) {
  window.__theme = th;
  const members = ['chief', 'design', 'mobile', 'schedules'];
  const over = {};
  ROSTER.forEach((b) => { over[b.id] = members.includes(b.id) ? { ring: 'member' } : { dim: .4 }; });
  Object.assign(over.chief, { mood: 'talking' }); Object.assign(over.design, { mood: 'thinking' }); Object.assign(over.mobile, { mood: 'working' });
  const i = idx('chief');
  const msgs = [
    bubbleMine(spoken('<b>@design</b> where are the comps?'), '', fsB),
    msgBot('chief', '9:32 AM', 'Good. <b style="color:#F2A65A">@mobile</b> card 8 starts after the UI fixes, so hold until then.', fsB, true),
  ].join('');
  const strip = `<span style="display:inline-flex;gap:6px;align-items:center">${C.badge('design', px(2.4, C.R_BOARD), 'thinking')} design is thinking</span><span class="dim">·</span><span style="display:inline-flex;gap:6px;align-items:center">${C.badge('mobile', px(2.4, C.R_BOARD), 'working')} mobile is working</span><span style="margin-left:auto" class="dim">chief speaking</span>`;
  const content = roomBots(th, over) + board({ room: true, msgs, strip, speaker: true, placeholder: 'Message Ops room', target: { label: 'Ops room · 4 bots' } }) +
    caption(i, 'Good. @mobile card 8 starts after the UI fixes…', { id: 'chief', speaking: true, more: true });
  const cam = { W, H, persp: 760, yaw: 0 }, q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, ...q(0, 6, C.R_BOARD)], [2, ...q(32, 4, C.R_BOT)], [3, ...q(-32, 15, C.R_BOT - 40)], [4, ...q(-6, -19, C.R_BOARD)],
  ];
  return shot(id, th, { W, H, persp: 760, yaw: 0, content, anns, label: id });
}
function busy(th, id, W = 1600, H = 900, extra = {}) {
  window.__theme = th;
  const over = {}; ROSTER.forEach((b) => { over[b.id] = { dim: .35 }; });
  over.mobile = { mood: 'working', ring: 'hover' };
  const i = idx('mobile');
  const rows = [
    ['Notify me: avatar PNGs', 'Working', 'Rendering the six sizes now, tests next.', 'Terminal · 9:12 AM'],
    ['Review release notes', 'Done', 'PASS, with two small wording nits.', 'Terminal · Yesterday'],
    ['Sync the ops board', 'Failed', 'The board answered 401. It needs a new key.', 'Terminal · Tue'],
  ];
  const content = roomBots(th, over) + inspect(i, { id: 'mobile', rows, note: 'Anything you say to mobile now waits its turn behind this run.' }) +
    board({ bot: 'mobile', dim: .45, msgs: msgBot('mobile', '9:06 AM', 'PR is up, tests pass. Waiting on Design’s PASS.', fsB), sub: 'gemma4:31b · Dork', placeholder: 'Message mobile' });
  const cam = { W, H, persp: 800, yaw: 30 }, q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, ...q(47 - 12, 14, C.R_INSPECT)], [2, ...q(47 - 15, 0, C.R_INSPECT)], [3, ...q(47 - 14, -14, C.R_INSPECT)],
  ];
  return shot(id, th, { W, H, persp: 800, yaw: 30, content, anns, label: id });
}
talk('classic', '02-talk-one');
group('classic', '03-group');
busy('classic', '04-busy-status');
for (const t of C.ids) { group(t, `_th-${t}`, 1600, 900, { noAnn: true }); }
})();
