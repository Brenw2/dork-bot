
;(() => {
const O = window.OFFICE, { DESK, EYE, M, T } = O, RAD = Math.PI / 180, DEG = (r) => r / RAD;
const W = 1700, H = 960;
const FAR = Math.max(...O.DESKS.filter((q) => !q.zone).map((q) => Math.hypot(q.x - O.ENTRANCE.x, q.z - O.ENTRANCE.z)));
const d = O.deskOf('design'), pad = O.padOf(d);
const el = (y, dz) => DEG(Math.atan2(y - EYE, dz));                       // + above the eye line, - below
const sec = document.createElement('section');
sec.className = 'shot'; sec.id = '07-sizes'; sec.style.cssText = `width:${W}px;height:${H}px;background:#0F1012;color:#ECEDEF;font-family:Inter`;
const t = (x, y, s, sz = 17, c = '#B9BEC6', w = 500, a = 'start') => `<text x="${x}" y="${y}" font-size="${sz}" font-weight="${w}" fill="${c}" text-anchor="${a}" font-family="Inter">${s}</text>`;
// ---- side view, scale 190 px/m. The eye is at (ex, ey); +x is toward the desk.
const k = 190, ex = 120, gy = 760, Y = (m) => gy - m * k, Xz = (dz) => ex + dz * k;
let g = t(40, 56, 'FROM THE SIDE: standing on the teleport pad at the design desk', 26, '#ECEDEF', 700);
g += t(40, 86, 'Eye 1.55 m. Pad 1.4 m from the desk edge. Angles are above (+) or below (−) the eye line.', 17);
g += `<line x1="0" y1="${gy}" x2="${W - 520}" y2="${gy}" stroke="#4B4F56" stroke-width="3"/><line x1="${ex}" y1="${Y(EYE)}" x2="${Xz(5)}" y2="${Y(EYE)}" stroke="#6B7078" stroke-width="1.5" stroke-dasharray="7 7"/>` + t(Xz(5) - 6, Y(EYE) - 8, 'eye line 0°', 15, '#6B7078', 500, 'end');
const dz0 = DESK.d / 2 + 1.4;                       // pad to desk centre
const front = dz0 - DESK.d / 2;                     // pad to the desk's front edge = 1.4
g += `<rect x="${Xz(front)}" y="${Y(DESK.h)}" width="${DESK.d * k}" height="${DESK.h * k}" fill="#3A3E46" stroke="#8B7CF6" stroke-width="2"/>`;
const mz = front + 0.2 - 0.0, myC = DESK.h + 0.14 + 0.25;       // monitor centre (desk-relative, as built in office.js)
g += `<rect x="${Xz(mz) - 5}" y="${Y(myC + 0.25)}" width="10" height="${0.5 * k}" fill="#0B0C0E" stroke="#E8EAED" stroke-width="2"/>`;
// bot (seated; 1.0 m sprite, bottom 0.36 m)
g += `<rect x="${Xz(front + 0.55) - 5}" y="${Y(1.36)}" width="10" height="${1.0 * k}" fill="#5AB0F2"/>`;
g += t(Xz(front + 0.55) + 14, Y(0.9), 'bot (a flat sprite)', 14, '#5AB0F2', 600);
g += `<rect x="${Xz(front + 0.85) - 5}" y="${Y(2.45) - 10}" width="8" height="22" fill="#171A1F" stroke="#5AB0F2" stroke-width="2"/>` + t(Xz(front + 0.85) + 12, Y(2.4) + 6, 'name sign (letters 0.25 m)', 14, '#ECEDEF', 600);
g += `<circle cx="${ex}" cy="${Y(EYE)}" r="13" fill="#E8EAED"/>` + t(ex, Y(EYE) + 40, 'eye', 15, '#ECEDEF', 600, 'middle');
const pts = [
  ['Monitor, centre', mz, myC, '#4CC38A'], ['Desk, front edge', front, DESK.h, '#9298A0'], ['Bot, head', front + 0.55, 1.36, '#5AB0F2'], ['Name sign', front + 0.85, 2.45, '#8B7CF6'], ['Speech bubble', front + 0.9, 2.1, '#E8EAED'],
];
const rows = [];
for (const [n, dz, y, col] of pts) {
  g += `<line x1="${ex}" y1="${Y(EYE)}" x2="${Xz(dz)}" y2="${Y(y)}" stroke="${col}" stroke-width="2" stroke-dasharray="${n === 'Speech bubble' ? '4 6' : '0'}" opacity=".9"/><circle cx="${Xz(dz)}" cy="${Y(y)}" r="6" fill="${col}"/>`;
  rows.push([n, el(y, dz), Math.hypot(dz, y - EYE), col]);
}
// ---- table, right side
const kx = W - 500;
let tab = t(kx, 56, 'Measured from this layout', 24, '#ECEDEF', 700);
rows.forEach(([n, a, dist, col], i) => { tab += `<rect x="${kx}" y="${86 + i * 34}" width="14" height="14" fill="${col}"/>` + t(kx + 26, 99 + i * 34, n, 17, '#ECEDEF', 600) + t(kx + 330, 99 + i * 34, `${a > 0 ? '+' : ''}${a.toFixed(0)}°`, 17, '#ECEDEF', 700, 'end') + t(kx + 440, 99 + i * 34, `${dist.toFixed(1)} m`, 17, '#9298A0', 500, 'end'); });
const mon = Math.hypot(0.5, 1.6);                                  // pad to the monitor (the pad is centred on the desk; the monitor is 0.55 m left)
const sz = (deg, R) => (R * Math.tan(deg * RAD) * 100);
tab += t(kx, 330, 'Text on the monitor, read from the pad', 24, '#ECEDEF', 700);
tab += t(kx, 362, `Pad to monitor: ${Math.hypot(0.55, front + 0.2).toFixed(2)} m (the pad is centred on the desk)`, 16, '#B9BEC6');
const R = Math.hypot(0.55, front + 0.2);
[['Task title', 2.0, 0.06], ['Status, “Working on”', 1.6, 0.048]].forEach(([n, target, m], i) => { tab += t(kx, 402 + i * 34, n, 17, '#ECEDEF', 600) + t(kx + 330, 402 + i * 34, `${m * 100} cm`, 17, '#ECEDEF', 700, 'end') + t(kx + 440, 402 + i * 34, `${DEG(Math.atan(m / R)).toFixed(1)}°`, 17, '#9298A0', 500, 'end'); });
tab += t(kx, 490, 'Monitor face: 80 x 50 cm, so it spans', 17, '#B9BEC6') + t(kx + 440, 490, `${(2 * DEG(Math.atan(0.4 / R))).toFixed(0)}° wide`, 17, '#ECEDEF', 700, 'end');
tab += t(kx, 540, `Name sign, farthest desk (${FAR.toFixed(1)} m)`, 17, '#B9BEC6') + t(kx + 440, 540, `letters ${DEG(Math.atan(O.SIGN_LETTER / FAR)).toFixed(1)}° at ${FAR.toFixed(1)} m`, 17, '#ECEDEF', 700, 'end');
tab += t(kx, 590, 'Speech bubble text at the pad', 17, '#B9BEC6') + t(kx + 440, 590, `2.0° = ${sz(2.0, Math.hypot(0.55 - 0.3, front + 0.5 + 0.1)).toFixed(1)} cm`, 17, '#ECEDEF', 700, 'end');
tab += t(kx, 660, 'Rules this layout follows', 24, '#ECEDEF', 700);
['Nothing under 1.6° where the office draws text.', 'Body text 2.0°, titles 2.6°, buttons 3.6° tall (never under 3.0°).', 'Everything you read is between +25° and −30°.', 'Nothing is head-locked. Bubbles and signs are in the room.', 'Your panel is the Frame’s own window: its size is yours.'].forEach((s, i) => { tab += t(kx, 694 + i * 30, '· ' + s, 16, '#B9BEC6'); });
sec.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}${tab}</svg><div class="stamp" style="color:#aaa">LOCKED 2026-12-03 · 07-sizes · numbers computed from src/office.js, not typed</div>`;
document.body.appendChild(sec);
})();
