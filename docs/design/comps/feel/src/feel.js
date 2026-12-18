// Feel pass comps (issue #111). Runs after ../../../src/comps.js (reuses its helpers), then replaces the page with only these frames.
// All names, messages and numbers are EXAMPLE data (same style as the locked comps). Render: node docs/design/comps/feel/src/render.mjs
/* global frames, I, av, mine, composer, safe, status, ann, color, C, DIM, TEXT, BAD, ROSTER, sidebar, row, listNav, iphone, desktop, ico, chatNav, chip */
frames.length = 0;
Object.assign(I, {
  speaker: ico('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  share: ico('<path d="M12 15V4M8 7.5 12 3.5l4 4"/><path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16"/>'),
  chevR: ico('<path d="M9 6l6 6-6 6"/>', 2.4),
  chevD: ico('<path d="M6 9l6 6 6-6"/>', 2.4),
  stopSq: ico('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>', 1),
  up2: ico('<path d="M6 14l6-6 6 6"/>', 2.2),
  down2: ico('<path d="M6 10l6 6 6-6"/>', 2.2),
});
const J = 'assistant', JN = 'Jeeves';
const ROS = ROSTER.map((r) => (r.bot === J ? { ...r, name: JN } : r));
const tag = (s) => s; // marker for later string passes

const qn = (o = {}) => `<div class="qnav"><div class="back" style="width:78px">${I.back}<span>Bots</span></div><div class="grow" style="flex:1;display:flex;justify-content:center;min-width:0"><div class="ttl">${av(J, 28, o.mood)}<div><div class="t1">${JN}</div>${o.sub ? `<div class="t2">${o.sub}</div>` : ''}</div></div></div><div class="ibtn more" style="width:78px;justify-content:flex-end;padding-right:6px">${I.dots}</div></div>`;
const qd = (o = {}) => `<div class="qnav"><div class="dib" style="color:${DIM};width:40px;height:40px">${I.sidebar}</div><div class="ttl" style="margin-left:4px">${av(J, 28, o.mood)}<div><div class="t1">${JN}</div></div></div><div style="flex:1"></div><div class="dib more" style="color:${DIM};width:40px;height:40px">${I.dots}</div></div>`;

const spin = '<span class="spin"></span>';
const tl = (txt, o = {}) => `<div class="tline ${o.open ? 'open' : ''}">${o.live ? spin : ''}<span>${txt}</span>${o.cur ? `<span class="cur">· ${o.cur}</span>` : ''}${o.live ? '' : I.chevR.replace('<svg', '<svg class="chev"')}</div>`;
const stepRow = (name, dur, st = 'ok') => `<div class="step ${st === 'bad' ? 'bad' : ''}"><span style="color:${st === 'bad' ? BAD : DIM}">${st === 'bad' ? I.x : I.check}</span><span>${name}</span><span class="d">${dur}</span></div>`;
const STEPS = `<div class="steps">${stepRow('Trello: list boards', '1 s')}${stepRow('Trello: read board Ops', '2 s')}${stepRow('Trello: read card', '9 s')}${stepRow('Trello: read card', '8 s')}${stepRow('Trello: read card', '11 s')}${stepRow('Trello: read card', '9 s')}</div>`;
const acts = (o = {}) => `<div class="acts">${[['copy', 'copy'], ['speaker', 'speaker'], ['share', 'share'], ['retry', 'regen']].filter(([, k]) => !(o.desk && k === 'share') && !(o.old && k === 'regen')).map(([ic, k]) => `<div class="ab ${o.hov === k ? 'hov' : ''} ${o.on === k ? 'on' : ''}">${I[ic]}</div>`).join('')}</div>`;

const Q1 = 'what’s on the ops board in Doing?';
const REPLY = (o = {}) => `<div class="reply"><p>Three cards are in Doing:</p><ul><li>UI review</li><li>Notification avatars</li><li>The Duo checks</li></ul><p>The UI review is waiting on a Design PASS. The other two have no blockers.${o.cursor ? '<span style="display:inline-block;width:2px;height:18px;background:#9298A0;vertical-align:-3px;margin-left:2px"></span>' : ''}</p></div>`;
const PRIOR = `${mine(J, 'what’s on my calendar tomorrow?')}<div class="reply"><p>Two things: dentist at 10:30 AM, and the team call at 2 PM. Nothing after 4.</p></div>`;
const MINE_Q = mine(J, Q1);
const cmp = (o = {}) => `<div class="quiet">${composer(J, o)}</div>`;
const ph = (body) => `<div class="col">${status()}${body}</div>`;

// ================= 1. chat, cleaned up =================
const chatA = (mid, o = {}) => `${qn(o)}<div class="transcript">${PRIOR}${mid}</div>${o.composer ?? cmp({ ph: `Message ${JN}` })}${safe}`;
iphone('f1-chat--iphone', chatA(`${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts()}`),
  ann(14, 64, 'header: back · avatar + name · ⋯ . No ring, no model line, no Chats icon') +
  ann(16, 432, 'tool line: text only, 14/20 dim, no pill, no fill') +
  ann(16, 670, 'actions 20 icons in 40 boxes (44 hit): copy · read aloud · share · regenerate. Latest reply only') +
  ann(16, 770, 'field fill only, no hairline; + is a bare icon'));
desktop('f1-chat--desktop', `<div class="dwin">${sidebar([ROS[0], ROS[1], { ...ROS[2], sel: true, badge: null, pv: 'The UI review is waiting on a Design PASS.' }, ROS[3], ROS[4], ROS[5], ROS[6]])}<div class="main">${qd()}<div class="transcript dcol">${PRIOR}${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts({ desk: true })}</div><div class="dcomp dcol quiet">${composer(J, { ph: `Message ${JN}` })}</div></div></div>`,
  ann(334, 4, 'desktop and Frame: same layout. Frame floors: text 14+, targets 40+, 8 apart') +
  ann(1180, 12, '⋯ plain icon, 40 box') +
  ann(334, 560, 'no Share on desktop/Frame (copy, read aloud, regenerate)'));

// ================= 2. tool steps =================
iphone('f2-steps-live--iphone', chatA(`${MINE_Q}${tl('Working · 12 s', { live: true, cur: 'Reading card' })}`, { mood: 'thinking', composer: cmp({ stop: true, ph: `Message ${JN}` }) }),
  ann(16, 520, 'live: spinner · “Working · 12 s” (ticks each second, tabular figures) · current step, dim, truncates') +
  ann(16, 560, 'no typing bubble while a tool line is showing. Tap: open the steps so far'));
iphone('f2-steps-done--iphone', chatA(`${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts()}`),
  ann(16, 432, 'done: “Worked for 40 s · 6 steps ›” . Collapses by itself when the first answer text arrives; never auto-opens'));
iphone('f2-steps-open--iphone', chatA(`${MINE_Q}${tl('Worked for 40 s · 6 steps · 1 failed', { open: true }).replace('1 failed', `<span class="bad">1 failed</span>`)}<div class="steps">${stepRow('Trello: list boards', '1 s')}${stepRow('Trello: read board Ops', '2 s')}${stepRow('Trello: read card', '9 s')}<div class="step"><span style="color:${DIM}">${I.check}</span><span>Trello: read card</span><span class="d">8 s</span></div><div class="stepprev">{"name":"Notification avatars",\n "list":"Doing","labels":["Mobile"]}</div>${stepRow('Trello: read card', '11 s', 'bad')}${stepRow('Trello: read card', '9 s')}</div>${REPLY()}`),
  ann(16, 436, 'open: chevron turns 90° (200 ms) · steps indent 10 under a 1.5 hairline') +
  ann(16, 560, 'tap a step: its output, 12.5 mono, 12 lines max (as today)') +
  ann(16, 610, 'a failed step is red; the line says how many'));
desktop('f2-steps--desktop', `<div class="dwin">${sidebar([ROS[0], ROS[1], { ...ROS[2], sel: true, badge: null, pv: 'Working…', kind: 'live', mood: 'thinking' }, ROS[3], ROS[4], ROS[5], ROS[6]])}<div class="main">${qd({ mood: 'thinking' })}<div class="transcript dcol">${PRIOR}${MINE_Q}${tl('Worked for 40 s · 6 steps', { open: true })}${STEPS}${REPLY()}${acts({ desk: true })}</div><div class="dcomp dcol quiet">${composer(J, { ph: `Message ${JN}` })}</div></div></div>`,
  ann(334, 400, 'step rows 30 tall, text 14, click target the whole row (40 with slop)'));

// ================= 3. message actions + edit =================
const ctx = (items, left, top) => `<div class="ctx" style="left:${left}px;top:${top}px">${items.map(([t, ic]) => `<div class="mi"><span>${t}</span>${I[ic]}</div>`).join('')}</div>`;
iphone('f3-actions--iphone', '', `<div class="under"><div class="col">${status()}${qn()}<div class="transcript">${PRIOR}${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts()}</div>${cmp({ ph: `Message ${JN}` })}${safe}</div></div><div class="dim" style="background:rgba(0,0,0,.5);z-index:11"></div>
  <div style="position:absolute;left:12px;right:12px;top:536px;z-index:12" class="lift">${REPLY()}</div>${ctx([['Copy', 'copy'], ['Read aloud', 'speaker'], ['Share', 'share'], ['Select text', 'search'], ['Regenerate', 'retry']], 12, 300)}`,
  ann(250, 352, 'long-press 350 ms: medium haptic, message lifts, menu below (system menu on iOS)') +
  ann(16, 842 - 842 + 330, 'latest reply: all five. Older replies: no Regenerate'));
iphone('f3-edit--iphone', `${qn()}<div class="transcript">${PRIOR}<div class="dim-old" style="display:flex;flex-direction:column">${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}</div><div class="replaced">Will be replaced when you send</div></div><div class="quiet"><div class="editbar"><span>Editing <b>your last message</b></span><span class="x">${I.x}</span></div>${composer(J, { text: 'what’s on the ops board in Doing or Waiting?' })}</div>${safe}`,
  ann(16, 700, 'Edit: last message of yours only. It drops into the field with a bar; ✕ cancels') +
  ann(16, 440, 'old answer dims; sending replaces the pair (needs Hermes: open question in SPEC)'));
desktop('f3-actions--desktop', `<div class="dwin">${sidebar([ROS[0], ROS[1], { ...ROS[2], sel: true, badge: null, pv: 'The UI review is waiting on a Design PASS.' }, ROS[3], ROS[4], ROS[5], ROS[6]])}<div class="main">${qd()}<div class="transcript dcol">${PRIOR.replace('<div class="reply">', '<div class="reply" style="margin-top:4px">')}${acts({ desk: true, old: true, hov: 'copy' })}${mine(J, Q1)}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts({ desk: true })}</div><div class="dcomp dcol quiet">${composer(J, { ph: `Message ${JN}` })}</div></div></div>`,
  ann(334, 214, 'older reply: row shows on hover, on keyboard focus, or after a click on empty space (pins it)') +
  ann(334, 640, 'latest reply: row always there. Your message: hover shows Edit and Copy (last one only for Edit)'));

// ================= 4. search =================
const hit = (t) => `<mark>${t}</mark>`;
iphone('f4-search-chat--iphone', `<div class="sbar"><div class="in">${I.search}<span>Trello</span></div><div class="cancel" style="color:${DIM}">Done</div></div><div class="transcript">${mine(J, `what’s on the ops board in Doing?`)}${tl('Worked for 40 s · 6 steps')}<div class="reply"><p>Three cards are in Doing on the Ops board:</p><ul><li>UI review</li><li>Notification avatars</li><li>The Duo checks</li></ul></div>${mine(J, `which ${hit('Trello')} card has the Duo checks?`)}<div class="reply"><p>It’s the one labelled Mobile. ${hit('Trello').replace('<mark>', '<mark class="cur">')} lists it first under Doing.</p></div></div><div class="sfoot"><span class="n">2 of 5</span><div class="ab">${I.up2}</div><div class="ab">${I.down2}</div></div>${safe}`,
  ann(16, 64, 'in-chat search: ⋯ → Search in chat. Bar replaces the header; keyboard up') +
  ann(16, 760, 'matches this chat on this device; current match silver fill, others grey'));
iphone("f4-search-list--iphone", `${listNav().replace(I.more, I.dots).replace(/color:#8B7CF6/g, "color:" + TEXT)}<div class="search" style="margin-top:0">${I.search}<span>Search chats</span></div><div class="rows" style="padding-top:6px"><div class="shead">Jeeves · 2 chats</div>${[{ bot: J, name: 'Rain jacket reminder', time: 'Fri', pv: 'Done. I’ll message you Friday at 8 PM.' }, { bot: J, name: 'Ops board', time: 'Today', pv: 'Three cards are in Doing:' }].map(row).join('').replace(/<span class="chev">›<\/span>/g, '')}<div class="shead">Chief · 1 chat</div>${row({ bot: 'chief', name: 'Card 18', time: 'Mon', pv: 'Card 18 is with Design.' }).replace(/<span class="chev">›<\/span>/g, '')}</div>`,
  ann(16, 112, 'bot list: pull down to reveal the search field (Messages does the same). Not a header icon') +
  ann(16, 150, 'results grouped by bot; tap opens the chat at the match'));
desktop('f4-search--desktop', `<div class="dwin">${sidebar([ROS[0], ROS[1], { ...ROS[2], sel: true, badge: null, pv: 'The UI review is waiting on a Design PASS.' }, ROS[3], ROS[4], ROS[5], ROS[6]])}<div class="main">${qd()}<div class="transcript dcol">${mine(J, Q1)}${tl('Worked for 40 s · 6 steps')}<div class="reply"><p>Three cards are in Doing on the Ops board.</p></div>${mine(J, `which ${hit('Trello')} card has the Duo checks?`)}<div class="reply"><p>It’s the one labelled Mobile. ${hit('Trello').replace('<mark>', '<mark class="cur">')} lists it first.</p></div></div><div class="dcomp dcol quiet">${composer(J, { ph: `Message ${JN}` })}</div></div><div class="findbar"><span style="color:${DIM};width:20px;display:flex">${I.search}</span><span>Trello</span><span class="n">2 of 5</span><div class="ab">${I.up2}</div><div class="ab">${I.down2}</div><div class="ab">${I.x}</div></div></div>`,
  ann(334, 62, 'Ctrl/Cmd+F, or ⋯ → Search in chat (so the Frame can click it)') +
  ann(24, 8, 'sidebar search field: 40 tall, “Search chats”, Ctrl/Cmd+K'));

// ================= 5. launch (sheet of 4 phones) =================
const mini = (n, cap, small, body) => `<div class="mini" style="width:173px;height:500px"><div class="mph">${body}</div><div class="cap"><span class="t">${n} · ${cap}</span><small>${small}</small></div></div>`;
const cached = (o = {}) => `${o.banner ?? ''}<div class="col">${status()}${qn({ sub: o.sub })}${o.banner2 ?? ''}<div class="transcript">${PRIOR}${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${acts()}</div>${cmp({ ph: `Message ${JN}` })}${safe}</div>`;
desktop('f5-launch--sheet', `<div class="sheetpg"><h1>Launch: open to the last chat, no spinner, silent reconnect</h1><div class="minis">${[
  mini('0 ms', 'launch screen', 'App background #0F1012, nothing else: no logo, no spinner, no white flash', ''),
  mini('≤ 300 ms', 'last chat, from cache', 'Header, last messages, composer. Typing works at once. No loader', cached()),
  mini('3 s', 'still connecting', 'Header gets one dim line “Reconnecting…”. Nothing else moves', cached({ sub: 'Reconnecting…' })),
  mini('8 s', 'still no link', 'Existing error banner with Try again (K10). Cached chat stays', cached({ banner2: `<div class="banner"><span style="color:${BAD};width:18px;height:18px;display:flex;flex:none">${I.warn}</span><div class="grow">Can’t reach b-lab. Trying again in 5 s.</div><div class="sbtn" style="background:#3a2226;color:#f0c7c9">Try again</div></div>` }))].join('')}</div>
  <div class="cols"><div class="card2" style="flex:1"><h3>When the link is back</h3><p>New messages append with the insert motion only if you are at the bottom. If you scrolled up, the Jump to latest pill shows and nothing moves. The list is matched by message id, so messages already on screen are not redrawn.</p></div><div class="card2" style="flex:1"><h3>Back from the background</h3><p>Same rule: no loader, no scroll jump, “Reconnecting…” only after 3 s. Bot list opens from its cached roster the same way.</p></div><div class="card2" style="flex:1"><h3>Cold start, nothing cached</h3><p>Header and composer show at once; the transcript area is empty and quiet. No centered spinner anywhere in a chat.</p></div></div></div>`);

// ================= 6. motion sheet =================
const bez = (x1, y1, x2, y2, w = 150, h = 96) => { const p = (t) => { const u = 1 - t; return [3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3, 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3]; }; const pts = Array.from({ length: 41 }, (_, i) => p(i / 40)).map(([x, y]) => `${(10 + x * (w - 20)).toFixed(1)},${(h - 10 - y * (h - 20)).toFixed(1)}`).join(' '); return `<svg class="curve" width="${w}" height="${h}"><line x1="10" y1="${h - 10}" x2="${w - 10}" y2="${h - 10}" stroke="#2a2d33"/><line x1="${10}" y1="10" x2="${10}" y2="${h - 10}" stroke="#2a2d33"/><polyline points="${pts}" fill="none" stroke="#E8EAED" stroke-width="2"/></svg>`; };
const spring = (k, d, w = 150, h = 96) => { const wn = Math.sqrt(k), z = d / (2 * wn), wd = wn * Math.sqrt(1 - z * z); const pts = Array.from({ length: 61 }, (_, i) => { const t = (i / 60) * 0.7; const y = 1 - Math.exp(-z * wn * t) * (Math.cos(wd * t) + (z * wn / wd) * Math.sin(wd * t)); return `${(10 + (t / 0.7) * (w - 20)).toFixed(1)},${(h - 20 - y * (h - 40) + 10).toFixed(1)}`; }).join(' '); return `<svg class="curve" width="${w}" height="${h}"><line x1="10" y1="${h - 20 - (h - 40) + 10}" x2="${w - 10}" y2="${h - 20 - (h - 40) + 10}" stroke="#2a2d33" stroke-dasharray="3 3"/><polyline points="${pts}" fill="none" stroke="#E8EAED" stroke-width="2"/></svg>`; };
const bar = (l, t0, t1, c = '#E8EAED', txt = '') => `<div class="tl"><span class="lab">${l}</span><div class="bar" style="left:${150 + t0 * 0.4}px;width:${Math.max(6, (t1 - t0) * 0.4)}px;background:${c}"><span style="position:absolute;left:calc(100% + 8px);color:#9298A0;font-weight:400;font-size:12px">${txt}</span></div></div>`;
desktop('f6-motion--sheet', `<div class="sheetpg"><h1>Motion: one set of curves, four durations</h1><div class="cols">
  <div style="width:560px;display:flex;flex-direction:column;gap:14px"><h2>Tokens</h2><div class="cols" style="gap:12px"><div><div style="font:600 13px var(--font);margin-bottom:4px">out · enter</div>${bez(0.2, 0, 0, 1)}<div class="tk" style="font:13px/18px var(--font);color:${DIM}">(0.2, 0, 0, 1)</div></div><div><div style="font:600 13px var(--font);margin-bottom:4px">in-out · move</div>${bez(0.4, 0, 0.2, 1)}<div style="font:13px/18px var(--font);color:${DIM}">(0.4, 0, 0.2, 1)</div></div><div><div style="font:600 13px var(--font);margin-bottom:4px">sheet spring</div>${spring(300, 30)}<div style="font:13px/18px var(--font);color:${DIM}">stiffness 300 · damping 30 · mass 1</div></div></div>
  <table class="tbl"><tr><th>Token</th><th>ms</th><th>Use</th></tr><tr><td>fast</td><td>120</td><td class="k">press fill, hover, chevron, action row fade</td></tr><tr><td>base</td><td>200</td><td class="k">bubble enter, expand/collapse, list insert, menu</td></tr><tr><td>slow</td><td>320</td><td class="k">sheet in (spring settles in ~270 ms), list reorder</td></tr><tr><td>exit</td><td>160–240</td><td class="k">always shorter than the enter it undoes</td></tr></table></div>
  <div style="flex:1;display:flex;flex-direction:column;gap:6px"><h2>Send, storyboard (ms)</h2>${bar('your bubble', 0, 200, '#E8EAED', 'fade + rise 12 + scale .96→1')}${bar('list scroll to end', 0, 240, '#9298A0', 'out')}${bar('field clears', 0, 0, '#9298A0')}${bar('send haptic', 0, 30, '#ffffff', '')}${bar('thinking row', 150, 350, '#9298A0', 'fade 200')}${bar('tool line', 350, 550, '#9298A0', 'fade in')}${bar('first words', 600, 900, '#E8EAED', 'steady reveal')}
  <h2 style="margin-top:14px">Reply text: steady reveal</h2><p>Arriving text goes into a buffer. A frame loop shows it at a steady pace: rate = max(60 chars/s, backlog ÷ 0.35 s), capped at 600 chars/s, on word boundaries (never half a word). A slow feed drips at 60/s instead of stalling and bursting. When the stream ends, any backlog drains in ≤ 300 ms (never a jump). The open block stays plain text, and the closed formatting must not change line breaks (same font, same width). Scroll follows by setting the offset each frame, never by animating per chunk. If you scrolled up: no follow, Jump to latest pill (150 ms fade, as today).</p></div></div>
  <div class="cols"><div class="card2" style="flex:1"><h3>Sheets</h3><p>In: spring above, scrim 0→.45 over 240 ms. Out: 240 ms in-out, no bounce. Drag to dismiss follows the finger; release past 40% or faster than 800 pt/s closes. On iOS use the native sheet; do not rebuild it. Desktop and Frame panels: fade + scale .98→1, 160 ms out, scrim 160.</p></div><div class="card2" style="flex:1"><h3>Lists</h3><p>Insert: height 0→full 200 ms out, content fades in after 60 ms. Delete: row fades and slides 24 pt, 200 ms, neighbours close up 220 ms in-out. Reorder (a bot moves up on a new message): 320 ms in-out, one move. Use LayoutAnimation for all three.</p></div><div class="card2" style="flex:1"><h3>Reduce Motion</h3><p>No rise, scale, slide, spring or reorder travel: everything cross-fades in 120 ms. Streaming keeps the steady reveal, whole words, no per-word fade. Spinner already stops (BotSprite and Spinner check it); the live tool line shows a static “…” instead. Haptics still fire.</p></div></div></div>`);

// ================= 7. haptics sheet =================
const H = (t, s) => `<span class="pill ${s}">${t}</span>`;
desktop('f7-haptics--sheet', `<div class="sheetpg"><h1>Haptics: only a few taps buzz, and each buzz means one thing</h1><div class="cols"><div style="flex:2.6"><table class="tbl"><tr><th>Tap</th><th>Buzz</th><th>expo-haptics call</th><th>Fires</th></tr>
 <tr><td>Send</td><td>${H('light', 's')}</td><td class="k">impactAsync(Light)</td><td class="k">when the message is accepted</td></tr>
 <tr><td>Stop</td><td>${H('medium', 's')}</td><td class="k">impactAsync(Medium)</td><td class="k">on tap</td></tr>
 <tr><td>Approve (once, in this chat, always)</td><td>${H('success', 's')}</td><td class="k">notificationAsync(Success)</td><td class="k">on send</td></tr>
 <tr><td>Deny</td><td>${H('medium', 's')}</td><td class="k">impactAsync(Medium)</td><td class="k">a choice, so not “error”</td></tr>
 <tr><td>Long-press a message</td><td>${H('medium', 's')}</td><td class="k">impactAsync(Medium)</td><td class="k">at 350 ms, as the menu opens</td></tr>
 <tr><td>Copy (any copy action)</td><td>${H('light', 's')}</td><td class="k">impactAsync(Light)</td><td class="k">with a “Copied” toast</td></tr>
 <tr><td>Mic: hold starts, release</td><td>${H('light', 's')}</td><td class="k">impactAsync(Light) ×2</td><td class="k">at 0.4 s, and on release</td></tr>
 <tr><td>A bot needs you (app open, that chat on screen)</td><td>${H('warning', 's')}</td><td class="k">notificationAsync(Warning)</td><td class="k">when the card appears</td></tr>
 <tr><td>A turn fails (that chat on screen)</td><td>${H('error', 's')}</td><td class="k">notificationAsync(Error)</td><td class="k">when the error card appears</td></tr>
 <tr><td>Pick a chat, a chip, a model</td><td>${H('selection', 's')}</td><td class="k">selectionAsync()</td><td class="k">on change</td></tr>
 <tr><td>Switches, pull to refresh, sheet drag</td><td>${H('system', 'n')}</td><td class="k">none from us</td><td class="k">iOS already does it</td></tr></table></div>
 <div style="flex:1;display:flex;flex-direction:column;gap:14px"><div class="card2"><h3>Never buzz</h3><p>Streaming text, scrolling, typing, back, opening or closing a sheet, a reply finishing, a routine card, anything on a timer. A reply that ends is silent: the text stopping is the signal.</p></div><div class="card2"><h3>Rules</h3><ul style="padding-left:18px"><li>One buzz per action; none within 150 ms of another.</li><li>iPhone and Duo only. Desktop: none. Frame: none for now (controller haptics through WebXR are not designed).</li><li>Follows the system Haptics switch (expo-haptics does). No setting of our own.</li><li>Buzz paired with an on-screen change, never alone.</li></ul></div><div class="card2" style="border:1px solid #3a2f1a"><h3 style="color:#f0b36a">Needs a build</h3><p>expo-haptics is not in package.json today. It is a native module: a new TestFlight build, so Brennan’s call on timing.</p></div></div></div></div>`);

// ================= 0. teardown sheet =================
desktop('f0-teardown--sheet', `<div class="sheetpg"><h1>Teardown: how Dork Bot feels today vs the big apps</h1><p style="color:${DIM}">Left: Dork Bot as built, read from the code on main (file:line in SPEC). Middle: what ChatGPT, Claude and Grok do, from public use; nothing copied. Grok is the first reference; Brennan’s Grok recordings are not on #111 yet, so the middle column is provisional until they land.</p>
<table class="tbl"><tr><th style="width:150px">Moment</th><th style="width:370px">Dork Bot today</th><th style="width:370px">Big apps (provisional, public use)</th><th>Target (this spec)</th></tr>
 <tr><td>Send</td><td class="k">Bubble appears; no entry motion (only animation in chat is the 150 ms Jump pill)</td><td class="k">Your message rises in, list glides to it</td><td class="k">Rise + fade 200 ms, list scroll 240 ms, light buzz</td></tr>
 <tr><td>Streaming</td><td class="k">Text renders as each chunk lands, whole chunk at once (Markdown.tsx:37)</td><td class="k">Text flows at an even pace; no visible chunks</td><td class="k">Steady reveal: buffered, paced, words only</td></tr>
 <tr><td>Tool steps</td><td class="k">Pill “Used Trello · 2 steps ›” with fill, one per run (ChatStatus.tsx:107)</td><td class="k">One quiet line, e.g. “Thought for 12 s”, expands on tap</td><td class="k">“Worked for 40 s · 6 steps ›”, text only</td></tr>
 <tr><td>Haptics</td><td class="k">None (expo-haptics is not a dependency)</td><td class="k">Few, on send/stop and long-press</td><td class="k">The map on f7</td></tr>
 <tr><td>Chrome</td><td class="k">Ringed ⋯, Chats icon, model line, bordered field, filled pills, chevrons on rows</td><td class="k">Bare header, one accent, almost no boxes</td><td class="k">Quiet header, one accent, fewer boxes (SPEC §3)</td></tr>
 <tr><td>Launch</td><td class="k">Opens the bot list; a chat shows a centered spinner while history loads (ChatView.tsx:75, 560); transcripts are not cached on device</td><td class="k">Opens straight into the last conversation, already filled</td><td class="k">Last chat from cache, no spinner, silent reconnect</td></tr>
 <tr><td>Per-message actions</td><td class="k">Long-press: Copy, Select Text (MessageMenu.tsx). No edit, regenerate, share, read aloud per message, or search</td><td class="k">Row under the latest reply: copy, read aloud, regenerate, share; edit on your message; search</td><td class="k">f3 and f4</td></tr></table>
 <p>Dork Bot screens for “before” are the locked comps already in this folder’s parent (04-working-long--iphone, 04-working--desktop, 07-transcript--iphone, 03-composer--iphone). I did not run the live app for this; the iPhone 393x852 and desktop 1280x800 comps are the same renders Mobile built to.</p></div>`);

// ================= 8. bot characters (section 10 of SPEC.md) =================
// Portraits are rendered from the VR office's 3D bots (node docs/design/comps/feel/src/bots-render.mjs stills). Colours and characters are example data.
const BC = { chief: '#F25F5C', design: '#5AB0F2', assistant: '#4CC38A', mobile: '#F2A65A', schedules: '#D9DCE3', homelab: '#3FC1C9', scout: '#F06A9A' };
const bv = (bot, s, st = 'idle') => `<div class="bv" style="--s:${s}px;background:${mix(BC[bot], 0.18)}"><img src="../bots/${bot}-${st}.png" alt=""></div>`;
const nm = (b) => (b === 'assistant' ? JN : b);
const rowB = (o) => `<div class="row bx ${o.sel ? 'sel' : ''}">${bv(o.bot, 52, o.st)}<div class="body"><div class="l1"><div class="name">${nm(o.bot)}</div><div class="time">${o.time}</div><span class="chev">›</span></div><div style="display:flex;gap:8px;align-items:flex-start"><div class="pv ${o.kind ?? ''}" style="flex:1">${o.pv}</div>${o.badge ? `<span class="badge" style="margin-top:1px">${o.badge}</span>` : ''}</div></div></div>`;
const drowB = (o) => `<div class="drow ${o.sel ? 'sel' : ''}">${bv(o.bot, 40, o.st)}<div class="m"><div class="l1"><div class="n">${nm(o.bot)}</div><div class="tm">${o.time}</div></div><div style="display:flex;gap:6px;align-items:center"><div class="p ${o.kind ?? ''}" style="flex:1">${o.pv}</div>${o.badge ? `<span class="badge sm">${o.badge}</span>` : ''}</div></div></div>`;
const ptile = (o) => `<div class="ptile" style="background:linear-gradient(120deg, ${mix(BC[o.bot], 0.16)} 0%, var(--card) 62%)">${bv(o.bot, o.s ?? 88, o.st)}<div style="min-width:0;flex:1"><div class="n">${o.bot}</div><div class="j">Chief of staff</div><div class="p ${o.kind ?? ''}">${o.pv}</div></div><div class="tm">${o.time}</div></div>`;
const lline = (bot, st, txt, o = {}) => `<div class="lline ${o.bad ? 'bad' : ''}">${bv(bot, o.s ?? 36, st)}<span>${txt}</span>${o.cur ? `<span class="cur">· ${o.cur}</span>` : ''}${o.d ? `<span class="d">${o.d}</span>` : ''}</div>`;
const qnB = (st) => `<div class="qnav"><div class="back" style="width:78px">${I.back}<span>Bots</span></div><div class="grow" style="flex:1;display:flex;justify-content:center;min-width:0"><div class="ttl">${bv(J, 28, st)}<div><div class="t1">${JN}</div></div></div></div><div class="ibtn more" style="width:78px;justify-content:flex-end;padding-right:6px">${I.dots}</div></div>`;
const qdB = (st) => `<div class="qnav"><div class="dib" style="color:${DIM};width:40px;height:40px">${I.sidebar}</div><div class="ttl" style="margin-left:4px">${bv(J, 32, st)}<div><div class="t1">${JN}</div></div></div><div style="flex:1"></div><div class="dib more" style="color:${DIM};width:40px;height:40px">${I.dots}</div></div>`;
const CHIEF = { ...ROS[0], bot: 'chief' };
const LIST = [{ ...ROS[1], st: 'thinking' }, { ...ROS[2], st: 'needsYou' }, { ...ROS[3], st: 'idle' }, { ...ROS[4], st: 'idle' }, { ...ROS[5], st: 'error' }, { ...ROS[6], st: 'idle' }];
const sideB = (rows, tile) => `<div class="side"><div class="sidehd"><div class="t">Dork Bot</div><div class="dib" style="color:${DIM}">${I.more}</div><div class="dib" style="color:${TEXT}">${I.compose}</div></div>${tile}<div style="display:flex;flex-direction:column;gap:2px">${rows.map(drowB).join('')}</div></div>`;

iphone('f8-list--iphone', `${listNav()}${ptile({ ...CHIEF, st: 'idle' })}<div class="rows">${LIST.map(rowB).join('')}</div>`,
  ann(16, 150, 'pinned main bot tile: 88 pt bust on a 112 tall card, character looks at you. Replaces its row; same tap target') +
  ann(16, 300, 'rows: 52 pt disc, bust pops out of the top edge. State shown on the bot, not by a dot') +
  ann(16, 392, 'design: thinking (hand on chin, dots). Jeeves: needs you (arm up, red !). homelab: error (slumped, smoke)'));

iphone('f8-chat-live--iphone', `${qnB('working')}<div class="transcript">${PRIOR}${MINE_Q}${lline('assistant', 'working', 'Trello: read card', { d: '9 s' })}</div>${cmp({ ph: `Message ${JN}`, stop: true })}${safe}`,
  ann(14, 64, 'header: 28 pt bust shows the state; no model line') +
  ann(16, 500, 'live status line: 36 pt bust + the tool event label we already show (section 5). Text is dim; the bot is the spinner') +
  ann(16, 560, 'one line, no pill, no fill. Bot animates only while this chat is on screen'));

iphone('f8-chat-done--iphone', `${qnB('done')}<div class="transcript">${PRIOR}${MINE_Q}${tl('Worked for 40 s · 6 steps')}${REPLY()}${lline('assistant', 'done', '', { s: 36 })}</div>${cmp({ ph: `Message ${JN}` })}${safe}`,
  ann(16, 596, 'done: plays once (2.6 s) when the run ends, then the line goes away and the header bot is idle') +
  ann(14, 64, 'header bot plays the same state'));

desktop('f8-list--desktop', `<div class="dwin">${sideB(LIST, ptile({ ...CHIEF, s: 64, st: 'idle', pv: 'Card 18 is with Design. I’ll merge the UI fixes once the comps are locked.' }))}<div class="main">${qdB('working')}<div class="transcript dcol">${PRIOR}${MINE_Q}${lline('assistant', 'working', 'Trello: read card', { d: '9 s' })}</div><div class="dcomp dcol quiet">${composer(J, { ph: `Message ${JN}`, stop: true })}</div></div></div>`,
  ann(24, 52, 'sidebar: pinned tile 92 tall, 64 pt bust; rows 40 pt discs (Frame: 8 between rows, 40 targets)') +
  ann(334, 62, 'header bust 32; status line bust 36 under the last message'));

// the state table
const SROWS = [
  ['idle', 'Idle', 'No run in progress', 'Breathes (3.4 s). Blinks every 2.8 to 4.6 s, one in three a double blink. Every 4.5 s there is a 60% chance of one small fidget: glance aside, head tilt, shoulder stretch, little wave. When a message lands, eyes go to it in 180 ms and the head follows, holds 1.9 s, returns.', 'none'],
  ['thinking', 'Thinking', 'Run started, no tool and no text yet', 'Head tilts, eyes up and to the side, hand on chin.', 'three dots light in turn, 0.4 s each'],
  ['working', 'Working', 'A tool event is running', 'Head down at a small console, both hands tapping (0.42 s), eyes scan along a line.', 'tool sparks orbit the head'],
  ['talking', 'Talking', 'Reply text is streaming', 'Faces you. Mouth opens with each word the steady reveal (section 2) shows, so it stops when the text stops. Small nods, one hand gestures.', 'none'],
  ['done', 'Done', 'Run ended well (once, 2.6 s)', 'Crouch, jump with both arms up, squint-smile, land, settle. Plays once if the chat is on screen, then idle.', 'stars burst out and fade'],
  ['needsYou', 'Needs you', 'Approval or question waiting', 'Sits up, looks at you, arm up and waving, small bounce. Loops until you answer.', 'red “!” bounces above the head'],
  ['error', 'Error', 'Run failed', 'Slumps, eyes small, mouth flat, a shiver for 0.55 s every 1.8 s. Rests slumped after 30 s.', 'grey smoke puffs, “!” flashes'],
  ['asleep', 'Asleep', 'Held, offline or key rejected', 'Eyes shut, head down, slow breathing.', '“z” drifts up'],
];
desktop('f8-bots--sheet', `<div class="sheetpg"><h1>Bot characters: eight states</h1><p style="margin-top:-8px">The same characters as the VR office, each in its own colour. Stills here; the loop for each state is in <code>comps/feel/anim/f8-&lt;state&gt;.gif</code>. Reduce Motion holds the first frame of the state (the dots, “!” and “z” still show), no hop, no shake.</p>
  <table class="tbl"><tr><th></th><th>State</th><th>When</th><th>Motion</th><th>Effect</th></tr>${SROWS.map(([k, n, w, m, f]) => `<tr><td style="padding:14px 10px 4px">${bv('chief', 44, k)}</td><td>${n}</td><td class="k" style="white-space:normal;width:190px">${w}</td><td class="k" style="white-space:normal">${m}</td><td class="k" style="white-space:normal;width:190px">${f}</td></tr>`).join('')}</table></div>`);

// where they live + sizes
const ladder = (bot, items) => items.map(([s, label, st]) => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding-top:${Math.round(s * 0.46)}px"><div style="height:${s}px;display:flex">${bv(bot, s, st)}</div><div style="font:600 13px/16px var(--font);text-align:center">${label}</div><div class="fxn" style="text-align:center;max-width:150px">${s} pt</div></div>`).join('');
desktop('f8-bots-where--sheet', `<div class="sheetpg"><h1>Where the bots live</h1>
  <div class="cols" style="gap:36px;align-items:flex-end">${ladder('chief', [[88, 'Main bot tile', 'idle'], [52, 'Bot row (iPhone)', 'thinking'], [40, 'Bot row (desktop, Frame)', 'idle'], [36, 'Live status line', 'working'], [32, 'Chat header (desktop, Frame)', 'talking'], [28, 'Chat header (iPhone)', 'idle'], [96, 'Look sheet (all 8 states on tap)', 'done']])}</div>
  <div class="cols" style="margin-top:6px"><div class="card2" style="flex:1"><h3>Rules</h3><ul style="padding-left:18px"><li>Same character, look and colour everywhere for one bot: the Look sheet picks it, as today (<code>lib/sprites.ts</code> looks, 8 characters, 17 looks).</li><li>The disc tint stays 18% of the bot colour. The bust pops out of the top edge; nothing else leaves the disc.</li><li>Only what is on screen animates, at most 8 at once (nearest the top first); the rest hold their idle frame. Scrolling fast, backgrounded app, Low Power Mode and Reduce Motion: hold the frame.</li><li>The pinned main bot is the one the user pins (first bot until they do). Pin and unpin from the row menu. That is a decision for Chief (section 8).</li></ul></div>
  <div class="card2" style="flex:1"><h3>One world with the VR office</h3><ul style="padding-left:18px"><li>The portraits and loops here are rendered from the office bots (<code>docs/design/vr-office-set/bots/*.glb</code>) by <code>comps/feel/src/bots-life.mjs</code>.</li><li>The VR glTF has 5 clips today (idle, working, talking, needsYou, listening); thinking, done, error and asleep are aliases. <code>bots-life.mjs</code> is the reference for the missing four, plus blinks and fidgets, so the office bots get the same personality.</li><li>State names and colour slots (BODY, BODY_LIGHT, BODY_DARK) are shared between app and VR.</li><li>Notification avatars (<code>docs/NOTIFICATION-AVATARS.md</code>) use the idle or needs-you portrait as a still.</li></ul></div></div></div>`);

// technology
const T = (a) => `<tr><td>${a[0]}</td>${a.slice(1).map((x) => `<td class="k" style="white-space:normal">${x}</td>`).join('')}</tr>`;
desktop('f8-tech--sheet', `<div class="sheetpg"><h1>How to build it: pick Rive, with a gate</h1>
  <table class="tbl"><tr><th></th><th>Rive (pick)</th><th>Lottie</th><th>3D render (three.js / r3f)</th></tr>${[
    ['State logic', 'State machine with inputs. One input per state, plus look-at and word-open numbers. Fits the eight states directly.', 'No state machine in the classic player: Mobile hand-plays segments by marker and fades between them.', 'Free: it is code (this folder’s bots-life.mjs is the behaviour).'],
    ['Size', 'About 30 to 80 KB a character (est.), vector.', 'JSON, probably 100s of KB each with this much motion (est.).', 'About 130 KB a GLB, plus three.js.'],
    ['iPhone', '@rive-app/react-native (Nitro), Expo SDK 53+, iOS 15.1+; we are on 58. Native module: development build and a TestFlight build, not Expo Go.', 'lottie-react-native (native, mature).', 'expo-gl. One GL context per list item is too heavy; one shared overlay canvas must track scrolling.'],
    ['Desktop and Frame', 'Rive web runtime (canvas, WASM) in the Chromium panel.', 'lottie-web.', 'WebGL in Chromium; GPU on the Frame’s arm64 Linux is unmeasured.'],
    ['7 to 20 bots at 60 fps', 'Cheap per instance; gate: spike on the iPhone and the Frame with 20 running.', 'Fine for a few; 20 animating is heavier.', 'Risky (see above).'],
    ['Reduce Motion', 'Pause the state machine at frame 0 per state.', 'Same.', 'Hold time 0.'],
    ['Same as the VR bots', 'Re-drawn in 2D from the 3D set, same proportions, slots and state names. Not the same mesh.', 'Same (drawn in After Effects).', 'The same GLBs. Best match.'],
    ['Authoring', 'Rive editor: 8 characters x 17 looks as one rig with colour slots. Needs an editor seat; money is Brennan’s call.', 'After Effects.', 'None; all code.'],
  ].map(T).join('')}</table>
  <div class="cols"><div class="card2" style="flex:1"><h3>Why Rive</h3><p>It is built for this: one small file per character with a state machine, recolour at runtime, and a web runtime for the desktop and Frame builds. Lottie would put the state logic in our code. 3D matches the VR bots exactly but does not fit a list of 20 on a phone.</p></div>
  <div class="card2" style="flex:1"><h3>Gate before any build (Mobile, step 1)</h3><p>A spike with one character and 20 instances: 60 fps on an iPhone and on the Frame while scrolling, Reduce Motion pauses, under 10% CPU idle. If it fails: keep 3D as the master and ship baked flipbooks (frames rendered from the GLBs by this folder’s script, recoloured in a shader) for lists, animated bust only in the header, tile and status line.</p></div></div>
  <p style="color:#9298A0;font-size:13px">I could not run Rive here. Everything shown in the previews is the 3D set under my behaviour script, so it shows personality and timing, not Rive output or Rive performance.</p></div>`);

const css = document.createElement('style');
css.textContent = `.fl .drow .tm, .fl .drow .p, .fl .ttl .t2, .fl .sbtn, .fl .reply code { font-size: 14px; } .fl .dib { width: 40px; height: 40px; } .frame.desktop .qnav { border-bottom: 0; }`;
document.head.appendChild(css);
document.body.innerHTML = frames.join('\n').replace(/LOCKED 2026-11-12/g, 'PROPOSED 2026-12-18 · #111').replace(/class="frame desktop"/g, 'class="frame desktop fl"');
