// VR workspace comps. Every shot is a flat render of a CSS 3D scene: panels sit on a sphere around the eye
// (azimuth, elevation, radius), so what you measure in a PNG is what an angular spec means.
// All names, messages, times and work titles are EXAMPLE DATA (the same roster as the locked comps).
const M = 380;                       // world px per metre
const RAD = Math.PI / 180;
const EYE_H = 1.5 * M;               // eye height; the floor is this far below the eye
const R_BOT = 2.4 * M, R_BOARD = 1.8 * M, R_LOFT = 3.0 * M, R_INSPECT = 2.0 * M;
const px = (deg, R) => Math.round(R * Math.tan(deg * RAD));   // size of `deg` degrees at radius R
const wide = (deg, R) => Math.round(2 * R * Math.tan(deg / 2 * RAD));
const T = window.VRTHEMES, B = window.VRBOTS;
const mixc = (a, b, p) => `color-mix(in srgb, ${a} ${p}%, ${b})`;

// ---- theme skin: tokens come from lib/themes.ts (dumped to themes.js); the room itself stays dark in every theme
const SKIN = {
  classic: { ui: "Inter, sans-serif", label: 'Inter, sans-serif', caps: 'none', r: 16, rs: 16, depth: 0, user: 'bubble', title: "Inter, sans-serif", dimmer: 1 },
  terminal: { ui: 'JBM, monospace', label: 'JBM, monospace', caps: 'none', r: 0, rs: 0, depth: 0, user: 'rule', title: 'JBM, monospace', dimmer: 1, lower: true },
  paper: { ui: 'Inter, sans-serif', label: 'Inter, sans-serif', caps: 'none', r: 22, rs: 22, depth: 0, user: 'bubble', title: "ISerif, serif", dimmer: 0.86 },
  arcade: { ui: 'SG, sans-serif', label: 'Pix, monospace', caps: 'uppercase', r: 18, rs: 14, depth: 3, user: 'bubble', title: 'Pix, monospace', dimmer: 1 },
};
function themeVars(id) {
  const t = T[id], c = t.colors, s = SKIN[id];
  // Paper is a light theme. The room stays on Classic's dark background (it never fills the view with white) and
  // Paper's panels are capped at 86% brightness; see README "Theme behavior".
  const bg = id === 'paper' ? T.classic.colors.bg : c.bg;
  const border = id === 'paper' ? '#2A2D33' : c.border;
  return `--bg:${bg};--card:${c.card};--border:${c.border};--room-border:${border};--text:${c.text};--dim:${c.dim};--faint:${c.faint};--accent:${c.accent};--raised:${c.raised};--ok:${c.ok};--bad:${c.bad};--warn:${c.warn};` +
    `--ui:${s.ui};--label:${s.label};--caps:${s.caps};--r:${s.r}px;--rs:${s.rs}px;--depth:${s.depth}px;--depthc:${c.depth || 'transparent'};` +
    `--user:${c.user};--usert:${c.userText};--need:${c.needsYou || c.bad};--needt:${c.badgeText};--title:${s.title};`;
}

// ---- small pieces
const icon = {
  mic: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`,
  spk: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>`,
  hf: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"><path d="M4 12v4M8 8v8M12 5v14M16 8v8M20 11v2"/></svg>`,
  kb: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/></svg>`,
  dots: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${col}"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`,
  stop: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${col}"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>`,
  x: (s, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};
const spr = (bot, mood = 'idle', frame = 0, size = 100) => {
  const set = B[bot].svg[mood] || B[bot].svg.idle;
  return `<div class="spr" style="width:${size}px;height:${size}px">${set[frame % set.length]}</div>`;
};
const bcol = (bot) => B[bot].color;
const badge = (bot, size, mood = 'idle') => `<div style="flex:none;width:${size}px;height:${size}px;border-radius:var(--av,50%);background:${mixc(bcol(bot), 'var(--card)', 22)};display:grid;place-items:center"><div style="width:${size * 0.82}px;height:${size * 0.82}px">${spr(bot, mood, 0, size * 0.82)}</div></div>`;
const bars = (n, h, col, hi = []) => `<span style="display:inline-flex;gap:${Math.round(h / 8)}px;align-items:center;height:${h}px">${Array.from({ length: n }, (_, i) => `<i style="display:block;width:${Math.round(h / 6)}px;height:${Math.round(h * (hi[i] ?? 0.4))}px;background:${col};border-radius:2px"></i>`).join('')}</span>`;

// ---- placement on the sphere around the eye
function place(az, el, R, w, h, inner, { cls = '', style = '', z = 0 } = {}) {
  return `<div class="plane ${cls}" style="width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;transform:rotateY(${-az}deg) rotateX(${-el}deg) translateZ(${-R + z}px);${style}">${inner}</div>`;
}
function project(az, el, R, yaw, persp, W, H) {
  const a = (az - yaw) * RAD, e = el * RAD;
  const x = R * Math.cos(e) * Math.sin(a), y = -R * Math.sin(e), z = R * Math.cos(e) * Math.cos(a);
  return [W / 2 + x * persp / z, H / 2 + y * persp / z];
}
const onFloor = (x, z, w, h, inner, cls = '', style = '') =>
  `<div class="plane ${cls}" style="width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;transform:translate3d(${x}px,${EYE_H}px,${z}px) rotateX(90deg);${style}">${inner}</div>`;

// ---- the bots: slots fill outward from the centre in bot-list order, then the loft
const ROSTER = [
  { id: 'chief', status: 'idle' }, { id: 'design', status: 'idle' }, { id: 'assistant', status: 'idle' }, { id: 'mobile', status: 'idle' },
  { id: 'schedules', status: 'idle' }, { id: 'homelab', status: 'idle' }, { id: 'scout', status: 'idle' },
];
const FRONT = [-32, 32, -47, 47, -62, 62];       // azimuths, front arc, R 2.4 m, elevation -4
const LOFT = [-12, 12, -36, 36];                 // azimuths, loft, R 3.0 m, elevation +12
function slotOf(i) { return i < FRONT.length ? { az: FRONT[i], el: -4, R: R_BOT, size: 0.44 * M, loft: false } : { az: LOFT[i - FRONT.length], el: 12, R: R_LOFT, size: 0.44 * M * 3.0 / 2.4, loft: true }; }
const STATUS_WORD = { idle: 'Idle', thinking: 'Thinking', working: 'Working', talking: 'Speaking', done: 'Done', error: 'Error', sleeping: 'Asleep', needs: 'Needs you', listening: 'Listening' };

// opts: {mood, status, ring:'hover'|'target'|'member', dim:0..1, label:true, needs, caption:{text, lines}, listening, frame}
function bot(b, i, o = {}) {
  const s = slotOf(i), R = s.R, name = px(2.2, R), small = px(1.7, R), sz = Math.round(s.size);
  const mood = o.mood || 'idle';
  const status = o.status || STATUS_WORD[mood];
  const w = Math.round(px(17, R) * 1.35), hh = sz + name * 3.6;
  const tone = o.needs ? 'var(--need)' : mood === 'working' ? bcol(b.id) : mood === 'error' ? 'var(--bad)' : 'var(--dim)';
  const ring = o.ring ? `<div class="ring-t" style="left:${(w - sz) / 2 - 14}px;top:${-14}px;width:${sz + 28}px;height:${sz + 28}px;${o.ring === 'member' ? 'border-width:3px;opacity:.8;' : ''}${o.ring === 'target' ? 'box-shadow:0 0 0 3px var(--bg);' : ''}"></div>` : '';
  const need = '';
  const html = `<div style="position:relative;width:100%;height:100%;opacity:${o.dim ?? 1}">
    ${ring}${need}
    <div style="position:absolute;left:${(w - sz) / 2}px;top:0;width:${sz}px;height:${sz}px">${spr(b.id, mood, o.frame || 0, sz)}</div>
    <div style="position:absolute;left:0;right:0;top:${sz + 10}px;text-align:center">
      <div style="font:600 ${name}px/1.15 var(--ui);text-transform:var(--caps);${SKIN[o.theme || 'classic'].lower ? 'text-transform:lowercase;' : ''}">${b.id}</div>
      <div style="font:600 ${small}px/1.25 var(--ui);color:${tone};display:flex;justify-content:center;align-items:center;gap:${small * 0.3}px">${o.listening ? bars(4, small, 'var(--accent)', [0.4, 0.9, 0.6, 1]) : ''}${o.needs ? `<span class="pill" style="background:var(--need);color:var(--needt)">${status}</span>` : status}</div>
    </div></div>`;
  const out = [];
  // floor disc under the bot (loft bots get none: they stand on a shelf)
  if (!s.loft) {
    const x = R * Math.sin(s.az * RAD), z = -R * Math.cos(s.az * RAD), d = sz * 0.95;
    out.push(onFloor(x, z, d, d, '', 'disc', `--c:${bcol(b.id)};opacity:${o.dim ?? 1}`));
  }
  out.push(place(s.az, s.el + (s.loft ? 0 : 0), R, w, hh, html, { style: '' }));
  return out.join('');
}

function caption(i, text, o = {}) {
  const s = slotOf(i), R = s.R - 40, fs = px(2.0, R), w = wide(26, R);
  const speaker = o.speaking ? `<span style="display:inline-flex;vertical-align:-3px;margin-right:6px;color:${bcol(o.id)}">${icon.spk(Math.round(fs * 0.95))}</span>` : '';
  const html = `<div class="pnl" style="padding:${fs * 0.55}px ${fs * 0.75}px;font:500 ${fs}px/1.35 var(--ui);border-color:${bcol(o.id)};border-radius:var(--r)">${speaker}${text}${o.more ? `<div class="dim" style="font-size:${px(1.6, R)}px;margin-top:6px">More on the Board</div>` : ''}</div>`;
  return `<div class="plane" style="width:${w}px;left:${-w / 2}px;top:${-px(1, R)}px;transform:rotateY(${-s.az}deg) rotateX(${-(s.el + (s.loft ? 8 : 9))}deg) translateZ(${-R}px) translateY(-100%);">${html}</div>`;
}

// ---- the Board (the shared transcript, the composer and the controls)
const BW = 50, BH = 30, BEL = -12;
function bubbleMine(text, to, fs) {
  const rule = SKIN[window.__theme].user === 'rule';
  if (rule) return `<div style="font:500 ${fs}px/1.35 var(--ui);border-left:4px solid var(--accent);padding:2px 0 2px 12px;color:var(--usert)"><span class="dim">› </span>${to ? `<span style="color:var(--accent)">@${to}</span> ` : ''}${text}</div>`;
  return `<div style="align-self:flex-end;max-width:84%;background:var(--user);color:var(--usert);padding:${fs * 0.35}px ${fs * 0.7}px;border-radius:${SKIN[window.__theme].r}px;font:500 ${fs}px/1.35 var(--ui)">${to ? `<span style="font-weight:700">@${to}</span> ` : ''}${text}</div>`;
}
function msgBot(id, time, text, fs, speaking) {
  const sm = px(1.6, R_BOARD);
  return `<div style="display:flex;gap:10px;align-items:flex-start">${badge(id, fs * 1.6, speaking ? 'talking' : 'idle')}<div><div style="font:600 ${sm}px/1.2 var(--ui);color:${bcol(id)}">${id} <span class="dim" style="font-weight:400">${time}</span>${speaking ? `<span style="margin-left:8px;color:var(--dim);display:inline-flex;vertical-align:-3px">${icon.spk(sm)}</span>` : ''}</div><div style="font:400 ${fs}px/1.35 var(--ui)">${text}</div></div></div>`;
}
function board(o) {
  const w = wide(BW, R_BOARD), h = wide(BH, R_BOARD), fs = px(2.0, R_BOARD), sm = px(1.6, R_BOARD), tt = px(2.6, R_BOARD), btn = px(3.6, R_BOARD);
  const who = o.room ? 'Ops room' : o.bot;
  const sub = o.room ? 'chief, design, mobile, schedules' : (o.sub || 'gemma4:31b · Dork');
  const head = `<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1.5px solid var(--border);height:${btn + 20}px">
    ${o.room ? roomStack(['chief', 'design', 'mobile'], btn) : badge(o.bot, btn, o.mood || 'idle')}
    <div style="flex:1;min-width:0"><div style="font:${o.titleItalic ? 'italic ' : ''}600 ${tt}px/1.1 var(--title);text-transform:var(--caps);${SKIN[window.__theme].lower ? 'text-transform:lowercase' : ''}">${who}</div><div class="dim" style="font:400 ${sm}px/1.2 var(--ui);white-space:nowrap;overflow:hidden">${sub}</div></div>
    ${ctl(icon.spk(Math.round(btn * 0.5)), btn, o.speaker, 'speaker')}${ctl(icon.hf(Math.round(btn * 0.5)), btn, o.hands, 'hands-free')}${ctl(icon.dots(Math.round(btn * 0.5)), btn)}</div>`;
  const body = `<div style="flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:${fs * 0.5}px;padding:12px 16px">${o.msgs}</div>`;
  const strip = o.strip ? `<div style="display:flex;align-items:center;gap:12px;padding:6px 14px;border-top:1.5px solid var(--border);font:500 ${sm}px/1 var(--ui)">${o.strip}</div>` : '';
  const mic = o.listening
    ? `<div class="btn" style="width:${btn * 1.1}px;height:${btn * 1.1}px;background:var(--accent);border-color:var(--accent);color:var(--bg)">${icon.mic(btn * 0.55)}</div>`
    : `<div class="btn" style="width:${btn * 1.1}px;height:${btn * 1.1}px">${icon.mic(btn * 0.55)}</div>`;
  const field = o.listening
    ? `<div style="flex:1;height:${btn * 1.1}px;border-radius:${SKIN[window.__theme].r}px;border:2px solid var(--accent);display:flex;align-items:center;gap:14px;padding:0 16px;font:500 ${fs}px/1 var(--ui)">${bars(18, fs * 1.3, 'var(--accent)', [.3, .5, .8, .4, .9, .6, .35, .7, 1, .55, .4, .8, .5, .3, .6, .9, .4, .3])}<span style="margin-left:auto" class="dim">${o.listening}</span></div>`
    : `<div style="flex:1;height:${btn * 1.1}px;border-radius:${SKIN[window.__theme].r}px;border:1.5px solid var(--border);background:var(--raised);display:flex;align-items:center;padding:0 16px;font:400 ${fs}px/1 var(--ui)" class="faint">${o.placeholder || 'Message ' + who}</div>`;
  const comp = `<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1.5px solid var(--border)">${mic}${field}${ctl(icon.kb(Math.round(btn * 0.5)), btn)}</div>`;
  return place(0, BEL, R_BOARD, w, h, `<div class="pnl" style="width:100%;height:100%;display:flex;flex-direction:column;opacity:${o.dim ?? 1};filter:brightness(${SKIN[window.__theme].dimmer})">${head}${body}${strip}${comp}</div>${o.target ? targetChip(o.target, btn, sm) : ''}`);
}
function ctl(ic, s, on, label) {
  return `<div class="btn" style="width:${s}px;height:${s}px;${on ? 'background:color-mix(in srgb,var(--accent) 22%,var(--card));border-color:var(--accent);color:var(--accent)' : 'color:var(--dim)'}">${ic}</div>`;
}
function roomStack(ids, s) {
  return `<div style="position:relative;width:${s}px;height:${s}px;flex:none">${ids.map((id, i) => `<div style="position:absolute;left:${[s * .22, 0, s * .44][i]}px;top:${[0, s * .44, s * .44][i]}px">${badge(id, s * .56)}</div>`).join('')}</div>`;
}
function targetChip(t, btn, sm) {
  return `<div style="position:absolute;left:50%;top:-${btn * 0.78}px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:6px 16px 6px 8px;border-radius:999px;background:var(--card);border:2px solid ${t.color || 'var(--accent)'};font:600 ${sm * 1.15}px/1 var(--ui);white-space:nowrap;color:var(--text)">${t.id ? badge(t.id, btn * 0.8) : roomStack(['chief', 'design', 'mobile'], btn * 0.8)}<span><span class="dim" style="font-weight:400">Talking to</span> ${t.label}</span></div>`;
}

// ---- the inspect (status) panel
function work(title, status, outcome, meta, color, fs, sm) {
  const tone = status === 'Working' ? color : status === 'Failed' ? 'var(--bad)' : 'var(--dim)';
  const ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  return `<div style="padding:${fs * .4}px ${fs * .6}px;border:1.5px solid var(--border);border-radius:calc(var(--r) * .75);background:var(--raised);display:flex;flex-direction:column;gap:${fs * .1}px">
    <div style="display:flex;gap:12px;align-items:baseline"><div style="flex:1;font:600 ${fs}px/1.25 var(--ui);${ell}">${title}</div><div style="font:600 ${sm}px/1 var(--ui);color:${tone}">${status}</div></div>
    ${outcome ? `<div class="dim" style="font:400 ${sm}px/1.25 var(--ui);${ell}">${outcome}</div>` : ''}<div class="faint" style="font:400 ${sm}px/1.2 var(--ui)">${meta}</div></div>`;
}
function inspect(i, o) {
  const s = slotOf(i), R = R_INSPECT, w = wide(34, R), fs = px(2.0, R), sm = px(1.6, R), tt = px(2.6, R), btn = px(3.6, R), id = o.id;
  const rows = o.rows.map((r) => work(r[0], r[1], r[2], r[3], bcol(id), fs, sm)).join('');
  const dep = SKIN[window.__theme].depth ? 'box-shadow:0 3px 0 var(--depthc);' : '';
  const btns = `<div style="display:flex;gap:12px;padding:10px 14px;border-top:1.5px solid var(--border)">
    <div class="btn" style="flex:1;height:${btn}px;white-space:nowrap;font:600 ${fs}px/1 var(--ui);background:var(--accent);border-color:var(--accent);color:var(--bg);${dep}">Open work</div>
    <div class="btn" style="flex:1.3;height:${btn}px;white-space:nowrap;font:600 ${fs}px/1 var(--ui)">Talk to ${id}</div>
    <div class="btn" style="width:${btn}px;height:${btn}px">${icon.x(btn * .45)}</div></div>`;
  const html = `<div class="pnl" style="width:100%;filter:brightness(${SKIN[window.__theme].dimmer})">
    <div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1.5px solid var(--border)">${badge(id, btn, 'working')}<div style="flex:1;min-width:0"><div style="font:600 ${tt}px/1.1 var(--title);text-transform:var(--caps)">${id}</div><div style="font:600 ${sm}px/1.2 var(--ui);color:${bcol(id)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Working on: ${o.rows[0][0]}</div></div></div>
    <div style="display:flex;flex-direction:column;gap:${fs * .35}px;padding:10px 14px">${rows}</div>${o.note ? `<div class="dim" style="padding:0 14px 10px;font:400 ${sm}px/1.3 var(--ui)">${o.note}</div>` : ''}${btns}</div>`;
  return `<div class="plane" style="width:${w}px;left:${-w / 2}px;top:0;transform:rotateY(${-s.az}deg) rotateX(${-(s.el + 1)}deg) translateZ(${-R}px) translateY(-50%);">${html}</div>`;
}

// ---- scene shell
function shot(id, theme, { W = 1600, H = 900, persp = 900, yaw = 0, content = "", hud = "", anns = [], label = "", reticle = true, stamp = true }) {
  window.__theme = theme;
  const sec = document.createElement('section');
  sec.className = 'shot' + (SKIN[theme].r === 0 ? ' sq' : '');
  sec.id = id; sec.style.cssText = `width:${W}px;height:${H}px;${themeVars(theme)}`;
  const ringR = R_BOT, floor = `<div class="plane floor" style="transform:translate3d(0,${EYE_H}px,-1500px) rotateX(90deg);border-color:var(--room-border)"></div>`;
  const arc = onFloor(0, 0, ringR * 2, ringR * 2, '', 'ring');
  const arc2 = onFloor(0, 0, R_BOARD * 2, R_BOARD * 2, '', 'ring', 'opacity:.35');
  sec.innerHTML = `<div class="sky"></div><div class="scene" style="perspective:${persp}px"><div class="world" style="transform:translateZ(${persp}px) rotateY(${yaw}deg)">${floor}${arc}${arc2}${content}</div></div>
    <div class="hud">${reticle ? `<svg viewBox="0 0 ${W} ${H}"><circle cx="${W / 2}" cy="${H / 2}" r="9" fill="none" stroke="#E8EAED" stroke-width="2.5" opacity=".9"/><circle cx="${W / 2}" cy="${H / 2}" r="2.5" fill="#E8EAED"/></svg>` : ''}${hud}</div>
    ${anns.map(([n, x, y]) => `<div class="ann" style="left:${Math.round(x - 15)}px;top:${Math.round(y - 15)}px"><b>${n}</b></div>`).join('')}
    <div class="stamp" style="${stamp ? '' : 'display:none'}">LOCKED 2026-12-02 · ${label || id} · EXAMPLE DATA · ${T[theme].name} theme</div>`;
  document.body.appendChild(sec);
  return { W, H, persp, yaw };
}
const P = (cam, az, el, R) => project(az, el, R, cam.yaw, cam.persp, cam.W, cam.H);
function line(x1, y1, x2, y2, col = '#E8EAED', dash = '') { return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="3" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`; }

// ============ the room, in bot-list order
function roomBots(theme, over = {}) {
  return ROSTER.map((b, i) => bot(b, i, { theme, ...(over[b.id] || {}) })).join('');
}

window.COMPS = { shot, roomBots, board, bot, caption, inspect, bubbleMine, msgBot, place, P, line, project, ROSTER, slotOf, icon, bars, px, wide, SKIN, ids: Object.keys(SKIN), R_BOT, R_BOARD, R_LOFT, R_INSPECT, M, T, B, badge, spr, bcol, work };
