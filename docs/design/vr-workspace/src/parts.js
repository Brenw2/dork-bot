;(() => {
const O = window.OFFICE;
const { M, EYE, px, mixc, DESKS, DESK, TABLE, TABLE_PAD, SKIN, T, B } = O;
const RAD = Math.PI / 180;
const bc = (id) => B[id].color;
const I = (p, s, col = 'currentColor', fill = 'none') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${fill}" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const icon = {
  mic: (s, c) => I('<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', s, c),
  spk: (s, c) => I('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>', s, c),
  hf: (s, c) => I('<path d="M4 12v4M8 8v8M12 5v14M16 8v8M20 11v2"/>', s, c),
  dots: (s, c) => I('<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>', s, c || 'currentColor', c || 'currentColor'),
  x: (s, c) => I('<path d="M6 6l12 12M18 6L6 18"/>', s, c),
};
const sprHtml = (id, mood = 'idle', s) => `<div class="spr" style="width:${s}px;height:${s}px">${(B[id].svg[mood] || B[id].svg.idle)[0]}</div>`;
const av = (id, s, mood = 'idle') => `<div style="flex:none;width:${s}px;height:${s}px;border-radius:var(--av,50%);background:${mixc(bc(id), 'var(--card)', 22)};display:grid;place-items:center">${sprHtml(id, mood, s * 0.82)}</div>`;
const stack = (ids, s) => `<div style="position:relative;width:${s}px;height:${s}px;flex:none">${ids.map((id, i) => `<div style="position:absolute;left:${[s * .22, 0, s * .44][i]}px;top:${[0, s * .44, s * .44][i]}px">${av(id, s * .56)}</div>`).join('')}</div>`;
window.UI = { icon, av, stack, sprHtml, bc, RAD };

// ===== the Dork Bot panel: the app's own desktop layout (bot list hidden) at the Frame's 1280 x 800, native px =====
window.chatPanel = function (th, o) {
  const sk = SKIN[th], rule = sk.user === 'rule', low = sk.lower;
  const micMark = `<span style="display:inline-block;vertical-align:-3px;margin-right:6px;opacity:.7">${icon.mic(16)}</span>`;
  const mine = (t, mic) => rule
    ? `<div style="font:500 16px/24px var(--ui);border-left:4px solid var(--accent);padding:2px 0 2px 14px;color:var(--usert)"><span class="dim">› </span>${mic ? micMark : ''}${t}</div>`
    : `<div style="align-self:flex-end;max-width:70%;background:var(--user);color:var(--usert);padding:10px 16px;border-radius:var(--r);font:500 16px/24px var(--ui)">${mic ? micMark : ''}${t}</div>`;
  const theirs = (id, time, t, speaking) => `<div style="display:flex;gap:12px;align-items:flex-start;max-width:82%">${av(id, 36, speaking ? 'talking' : 'idle')}<div><div style="font:600 14px/20px var(--ui);color:${bc(id)}">${id} <span class="dim" style="font-weight:400">${time}</span>${speaking ? `<span style="margin-left:8px;color:var(--dim);display:inline-flex;vertical-align:-3px">${icon.spk(15)}</span>` : ''}</div><div style="font:400 16px/24px var(--ui)">${t}</div></div></div>`;
  const msgs = o.msgs.map((m) => (m[0] === 'me' ? mine(m[1], m[2]) : theirs(m[1], m[2], m[3], m[4]))).join('');
  const tog = (ic, on) => `<div class="btn" style="width:44px;height:44px;${on ? 'background:color-mix(in srgb,var(--accent) 22%,var(--card));border-color:var(--accent);color:var(--accent)' : 'color:var(--dim)'}">${ic}</div>`;
  const head = `<div style="display:flex;align-items:center;gap:14px;height:64px;padding:0 16px;border-bottom:1.5px solid var(--border)">
    ${o.room ? stack(['chief', 'design', 'mobile'], 40) : av(o.bot, 40)}
    <div style="flex:1;min-width:0"><div style="font:${th === 'paper' ? '400' : '600'} ${th === 'paper' ? 22 : 17}px/22px var(--title);text-transform:${low ? 'lowercase' : 'var(--caps)'}">${o.room ? 'Ops room' : o.bot}</div><div class="dim" style="font:400 14px/18px var(--ui)">${o.sub}</div></div>
    ${tog(icon.spk(22), o.speaker)}${tog(icon.hf(22), o.hands)}${tog(icon.dots(22))}</div>`;
  const strip = o.strip ? `<div style="display:flex;align-items:center;gap:14px;padding:8px 16px;border-top:1.5px solid var(--border);font:500 14px/20px var(--ui)">${o.strip}</div>` : '';
  const mic = o.listening ? `<div class="btn" style="width:44px;height:44px;background:var(--accent);border-color:var(--accent);color:var(--bg)">${icon.mic(22)}</div>` : `<div class="btn" style="width:44px;height:44px">${icon.mic(22)}</div>`;
  const field = `<div style="flex:1;height:44px;border-radius:var(--r);border:1.5px solid var(--border);background:var(--raised);display:flex;align-items:center;padding:0 16px;font:400 16px/1 var(--ui)" class="faint">${o.placeholder}</div>`;
  const comp = `<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:1.5px solid var(--border)">${mic}${field}</div>`;
  return `<div style="width:1280px;height:800px;display:flex;flex-direction:column;background:var(--bg);border:2px solid var(--border);border-radius:var(--r);overflow:hidden;color:var(--text);font-family:var(--ui)">${head}
    <div style="flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:16px;padding:20px 32px 16px">${msgs}</div>${strip}${comp}</div>`;
};
window.appPanel = function (cam, az, R, yUp, wM, inner) {
  const x = cam.x + R * Math.sin(az * RAD), z = cam.z + R * Math.cos(az * RAD), s = wM * M / 1280;
  return `<div class="f" style="width:1280px;height:800px;left:-640px;top:-400px;transform:translate3d(${x * M}px,${(EYE - yUp) * M}px,${-z * M}px) ${O.faceCam(x, z, cam)} scale(${s});box-shadow:0 0 0 6px rgba(0,0,0,.35)">${inner}</div>`;
};

// ===== speech bubble (about 8 s) and the work lens =====
window.bubble = function (id, text, cam, x, z, yUp, wM, o = {}) {
  const R = Math.hypot(x - cam.x, z - cam.z), fs = px(2.0, R) * M, sm = px(1.6, R) * M, bw = Math.max(3, fs * .12);
  const html = `<div style="position:relative;background:var(--card);border:${bw}px solid ${bc(id)};border-radius:calc(var(--r) * .6);padding:${fs * .5}px ${fs * .7}px;font:500 ${fs}px/1.35 var(--ui);color:var(--text);box-shadow:0 var(--depth) 0 var(--depthc)">
    <span style="display:inline-flex;vertical-align:-${fs * .2}px;margin-right:${fs * .3}px;color:${bc(id)}">${icon.spk(Math.round(fs))}</span>${text}${o.more ? `<div class="dim" style="font-size:${sm}px;margin-top:${fs * .25}px">Full reply in your panel</div>` : ''}
    <div style="position:absolute;left:${o.tail ?? 40}%;bottom:-${fs * .55}px;width:${fs * .7}px;height:${fs * .7}px;background:var(--card);border-right:${bw}px solid ${bc(id)};border-bottom:${bw}px solid ${bc(id)};transform:rotate(45deg)"></div></div>`;
  return O.textPlane(x, yUp, z, wM, html, cam);
};
window.lens = function (d, cam, R, rows, note) {
  const mx = d.x - 0.55, mz = d.z - DESK.d / 2 + 0.2;
  const az = Math.atan2(mx - cam.x, mz - cam.z) / RAD;
  const x = cam.x + R * Math.sin(az * RAD), z = cam.z + R * Math.cos(az * RAD), id = d.id;
  const w = 2 * R * Math.tan(22 * RAD), fs = px(2.0, R) * M, sm = px(1.6, R) * M, tt = px(2.6, R) * M, btn = px(3.6, R) * M;
  const ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  const rr = rows.map(([t, s, out, meta]) => {
    const tone = s === 'Working' ? bc(id) : s === 'Failed' ? 'var(--bad)' : 'var(--dim)';
    return `<div style="padding:${fs * .3}px ${fs * .5}px;border:1.5px solid var(--border);border-radius:calc(var(--r) * .75);background:var(--raised);display:flex;flex-direction:column;gap:${fs * .05}px">
      <div style="display:flex;gap:12px;align-items:baseline"><div style="flex:1;font:600 ${fs}px/1.25 var(--ui);${ell}">${t}</div><div style="font:600 ${sm}px/1 var(--ui);color:${tone}">${s}</div></div>
      <div style="display:flex;gap:10px;font:400 ${sm}px/1.25 var(--ui)"><div class="dim" style="flex:1;${ell}">${out}</div><div class="faint" style="white-space:nowrap">${meta}</div></div></div>`;
  }).join('');
  const dep = SKIN[window.__theme].depth ? 'box-shadow:0 3px 0 var(--depthc);' : '';
  const btns = `<div style="display:flex;gap:12px;padding:10px 14px;border-top:1.5px solid var(--border)">
    <div class="btn" style="flex:1;height:${btn}px;white-space:nowrap;font:600 ${fs}px/1 var(--ui);background:var(--accent);border-color:var(--accent);color:var(--bg);${dep}">Open work</div>
    <div class="btn" style="flex:1.3;height:${btn}px;white-space:nowrap;font:600 ${fs}px/1 var(--ui)">Talk to ${id}</div>
    <div class="btn" style="width:${btn}px;height:${btn}px">${icon.x(btn * .45)}</div></div>`;
  const html = `<div class="pnl" style="width:100%">
    <div style="display:flex;align-items:center;gap:12px;padding:8px 12px;border-bottom:1.5px solid var(--border)">${av(id, btn, 'working')}<div style="flex:1;min-width:0"><div style="font:600 ${tt}px/1.1 var(--title);text-transform:var(--caps)">${id}</div><div style="font:600 ${sm}px/1.2 var(--ui);color:${bc(id)};${ell}">Working on: ${rows[0][0]}</div></div></div>
    <div style="display:flex;flex-direction:column;gap:${fs * .25}px;padding:8px 12px">${rr}</div>${note ? `<div class="dim" style="padding:0 14px 10px;font:400 ${sm}px/1.3 var(--ui)">${note}</div>` : ''}${btns}</div>`;
  return O.textPlane(x, 1.25, z, w, html, cam);
};
})();
