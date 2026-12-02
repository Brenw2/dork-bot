;(() => {
const C = window.COMPS, T = C.T, rad = Math.PI / 180;
// ---- 06: the layout, from above and from the side. Everything the README gives in degrees is drawn here.
(function () {
  const W = 1700, H = 1000, th = 'classic';
  const s = document.createElement('section'); s.className = 'shot'; s.id = '06-layout'; s.style.cssText = `width:${W}px;height:${H}px;${(() => { const c = T.classic.colors; return `--bg:${c.bg};--card:${c.card};--border:${c.border};--text:${c.text};--dim:${c.dim};--accent:${c.accent};--ui:Inter,sans-serif;`; })()}`;
  const ox = 520, oy = 860, k = 150; // top-down: eye at (ox, oy), 1 m = 150 px; up = straight ahead
  const pt = (az, R) => [ox + R * k * Math.sin(az * rad), oy - R * k * Math.cos(az * rad)];
  const arc = (R, a0, a1, col, w = 2, dash = '') => { const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R); return `<path d="M${x0} ${y0} A${R * k} ${R * k} 0 0 1 ${x1} ${y1}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`; };
  const wedge = (a0, a1, R, col, op) => { const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R); return `<path d="M${ox} ${oy} L${x0} ${y0} A${R * k} ${R * k} 0 0 1 ${x1} ${y1} Z" fill="${col}" opacity="${op}"/>`; };
  const txt = (x, y, t, sz = 18, col = '#9298A0', anchor = 'middle', wt = 500) => `<text x="${x}" y="${y}" font-family="Inter" font-size="${sz}" font-weight="${wt}" fill="${col}" text-anchor="${anchor}">${t}</text>`;
  let g = '';
  g += wedge(-30, 30, 3.5, '#4CC38A', .10) + wedge(-60, -30, 3.5, '#5AB0F2', .08) + wedge(30, 60, 3.5, '#5AB0F2', .08) + wedge(-90, -60, 3.5, '#8B7CF6', .07) + wedge(60, 90, 3.5, '#8B7CF6', .07);
  for (const R of [1.8, 2.0, 2.4, 3.0]) g += arc(R, -92, 92, '#2A2D33', 2, '6 6');
  for (const a of [-90, -60, -30, 0, 30, 60, 90]) { const [x, y] = pt(a, 3.55); g += `<line x1="${ox}" y1="${oy}" x2="${x}" y2="${y}" stroke="#2A2D33" stroke-width="1.5"/>` + txt(...pt(a, 3.7), `${a > 0 ? '+' : ''}${a}°`, 17, '#6B7078'); }
  // Board: 50 deg chord at 1.8 m
  g += arc(1.8, -25, 25, '#ECEDEF', 10) + txt(ox, oy - 1.8 * k + 34, 'Board · 50° wide · 1.8 m', 17, '#ECEDEF', 'middle', 600);
  // inspect panel arc (example at +47)
  g += arc(2.0, 47 - 17, 47 + 17, '#F2A65A', 7) + txt(...pt(47, 3.3), 'Inspect · 34° · 2.0 m', 16, '#F2A65A', 'middle', 600);
  // bots
  C.ROSTER.forEach((b, i) => {
    const sl = C.slotOf(i), [x, y] = pt(sl.az, sl.loft ? 3.0 : 2.4);
    g += `<circle cx="${x}" cy="${y}" r="${sl.loft ? 16 : 18}" fill="${C.bcol(b.id)}" opacity=".9"/>` + txt(x, y - 26, b.id, 16, '#ECEDEF', 'middle', 600) + txt(x, y + 38, `${sl.az > 0 ? '+' : ''}${sl.az}° · ${sl.loft ? 'loft' : 'front'}`, 14, '#9298A0');
  });
  g += `<circle cx="${ox}" cy="${oy}" r="14" fill="#E8EAED"/>` + txt(ox, oy + 40, 'You: seated or standing, in the middle. The room never moves.', 18, '#ECEDEF', 'middle', 600);
  g += txt(ox, 64, 'FROM ABOVE · eye at the centre · 1 m = 150 px', 20, '#ECEDEF', 'middle', 700);
  g += txt(ox - 330, 150, 'Green: no head turn (±30°). Blue: head turn (±60°). Violet: body turn.', 17, '#9298A0', 'start');
  // side view
  const sx = 920, sy = 420, ks = 190, el = (deg, R) => [sx + R * ks * Math.cos(deg * rad), sy - R * ks * Math.sin(deg * rad)];
  const band = (a0, a1, R0, R1, col, op) => { const p = [el(a0, R0), el(a1, R0), el(a1, R1), el(a0, R1)]; return `<polygon points="${p.map((q) => q.join(',')).join(' ')}" fill="${col}" opacity="${op}"/>`; };
  let v = txt(sx + 330, 64, 'FROM THE SIDE · degrees above (+) or below (−) the eye line', 20, '#ECEDEF', 'middle', 700);
  v += `<line x1="${sx}" y1="${sy}" x2="${sx + 3.3 * ks}" y2="${sy}" stroke="#6B7078" stroke-width="1.5" stroke-dasharray="6 6"/>` + txt(sx + 3.3 * ks, sy - 8, 'eye line 0°', 15, '#6B7078', 'end');
  v += band(-30, 10, 0.2, 3.3, '#4CC38A', .10) + txt(sx + 3.35 * ks, sy + 0.5 * ks * Math.sin(30 * rad) + 4, 'text zone +10° to −30°', 15, '#4CC38A', 'end', 600);
  const legend = [];
  const draw = (a0, a1, R, col, label, w = 12) => { legend.push([col, label]); const [x0, y0] = el(a0, R), [x1, y1] = el(a1, R); return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`; };
  v += draw(-27, 3, 1.8, '#ECEDEF', 'Board: +3° to −27° (30° tall), centre −12°, 1.8 m');
  v += draw(-10, 2, 2.4, '#8B7CF6', 'Front bots: +2° to −10°; name and status to −17°; 2.4 m');
  v += draw(7, 17, 3.0, '#5AB0F2', 'Loft bots: +7° to +17°; 3.0 m');
  v += draw(-17, 17, 2.0, '#F2A65A', 'Inspect panel: ±17° (34°) tall, opens over its bot; 2.0 m', 8);
  legend.forEach(([col, label], i) => { v += `<rect x="${sx - 20}" y="${640 + i * 40}" width="26" height="14" rx="3" fill="${col}"/>` + txt(sx + 20, 653 + i * 40, label, 17, '#ECEDEF', 'start', 500); });
  const [ex, ey] = [sx, sy]; v += `<circle cx="${ex}" cy="${ey}" r="13" fill="#E8EAED"/>` + txt(ex, ey + 38, 'eye', 16, '#ECEDEF');
  v += txt(sx + 300, 880, 'Nothing above +20° or below −40°. No panel is ever head-locked.', 17, '#9298A0');
  s.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#0F1012"/>${g}${v}</svg><div class="stamp">LOCKED 2026-12-02 · 06-layout · EXAMPLE roster · angles are the spec</div>`;
  document.body.appendChild(s);
})();
})();
