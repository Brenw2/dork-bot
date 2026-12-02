;(() => {
const C = window.COMPS, { shot, roomBots, board, bubbleMine, msgBot, P, line, px, ROSTER } = C;
const idx = (id) => ROSTER.findIndex((b) => b.id === id);
const fsB = px(2.0, C.R_BOARD);

// ---- 1. overview: the whole room from the middle, as a 168 degree panorama (three straight-ahead views stitched by src/stitch.py)
(function () {
  const th = 'classic';
  window.__theme = th;
  const msgs = [
    msgBot('chief', '9:05 AM', 'Thanks. <b style="color:#F2A65A">@mobile</b> where’s Notify me?', fsB),
    msgBot('mobile', '9:06 AM', 'PR is up, tests pass. Waiting on Design’s PASS.', fsB),
  ].join('');
  const strip = `<span class="dim">Ops room</span><span style="margin-left:auto" class="dim">design is thinking · mobile is working</span>`;
  const content = roomBots(th, { design: { mood: 'thinking' }, mobile: { mood: 'working' }, assistant: { needs: true, status: 'Needs you' }, homelab: { mood: 'sleeping' }, scout: { status: 'Idle' } }) +
    board({ room: true, msgs, strip, speaker: true });
  const persp = 800, half = (d) => Math.round(persp * Math.tan(d * Math.PI / 180));
  shot('_ov-L', th, { W: 2 * half(22), persp, yaw: -62, content, label: '01-overview', reticle: false });
  shot('_ov-C', th, { W: 2 * half(40), persp, yaw: 0, content, reticle: true, stamp: false });
  shot('_ov-R', th, { W: 2 * half(22), persp, yaw: 62, content, reticle: false, stamp: false });
})();
})();
