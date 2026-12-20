// @ts-nocheck
// Procedural textures for the office set (issue #100, from docs/design/vr-office-set/src/tex.mjs). All drawn in a
// canvas at load, from code: no photos, no screenshots, no show assets.
import * as THREE from 'three';

let seed = 1234567;
export const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const reseed = (s) => (seed = s >>> 0);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, repeat = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.userData.px = c.width * c.height;
  return t;
}
const speckle = (ctx, w, h, n, colors, size = 1.4, alpha = 0.5) => {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + rand() * 0.6);
    ctx.fillStyle = colors[(rand() * colors.length) | 0];
    const s = size * (0.5 + rand());
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  ctx.globalAlpha = 1;
};

/** Low-pile office carpet in 0.5 m tiles: blue-grey, flecked, with the faint tile seams. 2 x 2 m per repeat. */
export function carpet() {
  const [c, x] = canvas(1024, 1024);
  x.fillStyle = '#5a6674';
  x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 16; i++) {
    const tx = (i % 4) * 256;
    const ty = Math.floor(i / 4) * 256;
    x.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '0,0,0'},${0.015 + rand() * 0.03})`;
    x.fillRect(tx, ty, 256, 256);
  }
  speckle(x, 1024, 1024, 26000, ['#3e4853', '#76828f', '#4a5560', '#6a7683', '#2f3841'], 2.2, 0.55);
  x.fillStyle = 'rgba(20,24,30,0.55)';
  for (let k = 0; k <= 4; k++) {
    x.fillRect(k * 256 - 1, 0, 2, 1024);
    x.fillRect(0, k * 256 - 1, 1024, 2);
  }
  // Design's budget look: lift the carpet about 12% (it read darker and bluer than the comp)
  x.fillStyle = 'rgba(255,255,255,0.08)';
  x.fillRect(0, 0, 1024, 1024);
  return tex(c);
}

/** 2 ft ceiling tiles with fissure pits and a thin T-grid; 1.2 x 1.2 m per repeat (2 x 2 tiles). */
export function ceiling() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#e6e4dd';
  x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 5200, ['#bdbab0', '#a9a69b', '#d3d0c6', '#8d8a80'], 2.2, 0.45);
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = 'rgba(120,118,108,0.35)';
    x.lineWidth = 1;
    x.beginPath();
    const px = rand() * 512, py = rand() * 512;
    x.moveTo(px, py);
    x.lineTo(px + (rand() - 0.5) * 22, py + (rand() - 0.5) * 6);
    x.stroke();
  }
  x.fillStyle = '#f3f2ee';
  for (const g of [0, 256]) {
    x.fillRect(g - 2, 0, 4, 512);
    x.fillRect(0, g - 2, 512, 4);
  }
  return tex(c);
}

/** Painted drywall: warm greige with a roller texture. 2 x 2 m per repeat. */
export function wall(base = '#d2c6a8') {
  const [c, x] = canvas(512, 512);
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 14000, ['#c4b794', '#dccfb0', '#bfb28e', '#e2d6b8'], 2.5, 0.22);
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(255,255,255,${0.012 + rand() * 0.02})`;
    x.fillRect(rand() * 512, 0, 2 + rand() * 7, 512);
  }
  return tex(c);
}

/** Laminate desk top, light and slightly warm, with a fine grain. 1.6 m per repeat along the length. */
export function laminate(base = '#bfae8c') {
  const [c, x] = canvas(512, 256);
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 120; i++) {
    x.strokeStyle = `rgba(${rand() < 0.5 ? '90,70,40' : '255,245,220'},${0.04 + rand() * 0.06})`;
    x.lineWidth = 0.6 + rand() * 1.4;
    x.beginPath();
    const y = rand() * 256;
    x.moveTo(0, y);
    x.bezierCurveTo(170, y + (rand() - 0.5) * 8, 340, y + (rand() - 0.5) * 8, 512, y);
    x.stroke();
  }
  return tex(c);
}

/** Darker veneer for the conference table and the manager's desk. */
export function veneer() {
  const [c, x] = canvas(1024, 256);
  x.fillStyle = '#6a4630';
  x.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(${rand() < 0.55 ? '35,20,10' : '150,100,60'},${0.06 + rand() * 0.12})`;
    x.lineWidth = 0.6 + rand() * 1.8;
    x.beginPath();
    const y = rand() * 256;
    x.moveTo(0, y);
    x.bezierCurveTo(340, y + (rand() - 0.5) * 14, 680, y + (rand() - 0.5) * 14, 1024, y);
    x.stroke();
  }
  return tex(c);
}

/** Venetian blind slats (25 mm). 1 m tall per repeat. */
export function blinds(base = '#e3ddcf') {
  const [c, x] = canvas(256, 512);
  const n = 40;
  const h = 512 / n;
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(0, i * h, 0, (i + 1) * h);
    g.addColorStop(0, '#f3efe4');
    g.addColorStop(0.55, base);
    g.addColorStop(1, '#a29c8c');
    x.fillStyle = g;
    x.fillRect(0, i * h, 256, h - 0.5);
    x.fillStyle = 'rgba(0,0,0,0.35)';
    x.fillRect(0, (i + 1) * h - 1.2, 256, 1.2);
  }
  x.fillStyle = 'rgba(90,86,76,0.5)';
  for (const px of [60, 196]) x.fillRect(px, 0, 1.6, 512); // ladder cords
  return tex(c);
}

/** What is outside the windows: soft daylight sky over a low skyline. Emissive, never lit. */
export function sky() {
  const [c, x] = canvas(512, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#9cc3ea');
  g.addColorStop(0.7, '#e3eef8');
  g.addColorStop(1, '#f4f1e6');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 256);
  x.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 6; i++) {
    x.beginPath();
    x.ellipse(40 + i * 90, 60 + rand() * 60, 50, 12, 0, 0, 7);
    x.fill();
  }
  x.fillStyle = '#9aa2a8';
  for (let i = 0; i < 14; i++) x.fillRect(i * 38, 200 - rand() * 36, 30 + rand() * 6, 80);
  x.fillStyle = '#6e7a72';
  x.fillRect(0, 232, 512, 24);
  return tex(c, false);
}

/** Vinyl composition tile for the kitchen: cream with flecks, 2 x 2 m per repeat of 0.3 m tiles. */
export function vinyl() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#d9d4c6';
  x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 3500, ['#a7a395', '#c4bfae', '#8d8a7d'], 3, 0.4);
  x.strokeStyle = 'rgba(70,66,56,0.55)';
  x.lineWidth = 2;
  for (let k = 0; k <= 512; k += 85.3) {
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.stroke();
    x.beginPath(); x.moveTo(0, k); x.lineTo(512, k); x.stroke();
  }
  return tex(c);
}

/** Sealed concrete for the warehouse. */
export function concrete() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#8a8b88';
  x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 14000, ['#74756f', '#9b9c97', '#686963', '#a8a9a3'], 2.4, 0.35);
  x.strokeStyle = 'rgba(40,40,36,0.5)';
  x.lineWidth = 2;
  x.strokeRect(0, 0, 512, 512);
  return tex(c);
}

/** Cardboard. */
export function cardboard() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#a98a63';
  x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, 1500, ['#8c6f4b', '#bc9d74'], 2, 0.35);
  x.fillStyle = '#d8c7a3';
  x.fillRect(0, 118, 256, 20);
  x.strokeStyle = 'rgba(60,40,20,0.5)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, 254, 254);
  return tex(c, false);
}

/** A sign or name plate: text on a flat card. */
export function plate(text, { w = 512, h = 128, bg = '#2d3138', fg = '#f2f0ea', font = '600 64px Inter, system-ui, sans-serif', edge = null, sub = null } = {}) {
  const [c, x] = canvas(w, h);
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  if (edge) {
    x.fillStyle = edge;
    x.fillRect(0, h - 10, w, 10);
  }
  x.fillStyle = fg;
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  while (x.measureText(text).width > w - 36 && size > 12) {
    size -= 2;
    x.font = font.replace(/\d+px/, `${size}px`);
  }
  x.fillText(text, w / 2, sub ? h * 0.42 : h / 2 + 2);
  if (sub) {
    x.font = '500 ' + Math.round(h * 0.2) + 'px Inter, system-ui, sans-serif';
    x.fillStyle = 'rgba(242,240,234,0.7)';
    x.fillText(sub, w / 2, h * 0.78);
  }
  return tex(c, false);
}

/** Monitor screen: status pill and skeleton bars (the app's own text lives in the Work lens, not on the set). */
export function screen(state, color) {
  const [c, x] = canvas(512, 320);
  x.fillStyle = state === 'asleep' ? '#0a0b0d' : '#191c22';
  x.fillRect(0, 0, 512, 320);
  if (state !== 'asleep') {
    x.fillStyle = '#23272f';
    x.fillRect(16, 16, 480, 288);
    const pill = { working: ['Working', color], thinking: ['Thinking', '#6e7684'], idle: ['Idle', '#4d5460'], needs: ['Needs you', '#e5484d'] }[state] || ['Idle', '#4d5460'];
    x.fillStyle = pill[1];
    x.beginPath();
    x.roundRect(36, 36, 190, 56, 28);
    x.fill();
    x.fillStyle = '#fff';
    x.font = '600 32px Inter, system-ui, sans-serif';
    x.textBaseline = 'middle';
    x.fillText(pill[0], 58, 65);
    x.fillStyle = '#3a404b';
    for (const [i, w] of [[0, 380], [1, 300], [2, 340], [3, 220]]) x.fillRect(36, 124 + i * 36, w, 16);
    x.fillStyle = color;
    x.fillRect(36, 124, 120, 16);
  }
  return tex(c, false);
}

/** Wall art. Original abstract posters, calendar, bulletin board, whiteboard, company sign. */
export function poster(kind, w = 256, h = 384) {
  const [c, x] = canvas(w, h);
  x.textAlign = 'center';
  if (kind === 'mountain') {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d2b44'); g.addColorStop(0.7, '#dba27a'); g.addColorStop(1, '#f0d3a8');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1a2233';
    x.beginPath(); x.moveTo(0, h * 0.78); x.lineTo(w * 0.3, h * 0.45); x.lineTo(w * 0.52, h * 0.7); x.lineTo(w * 0.72, h * 0.5); x.lineTo(w, h * 0.76); x.lineTo(w, h * 0.8); x.lineTo(0, h * 0.8); x.fill();
    x.fillStyle = '#fff'; x.font = '700 28px Inter, sans-serif'; x.fillText('PERSISTENCE', w / 2, h * 0.9);
  } else if (kind === 'teamwork') {
    x.fillStyle = '#16365e'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8fc1f2'; x.lineWidth = 6;
    for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(w / 2 + (i - 2) * 26, h * 0.38, 40, 0, 7); x.stroke(); }
    x.fillStyle = '#fff'; x.font = '700 30px Inter, sans-serif'; x.fillText('TEAMWORK', w / 2, h * 0.82);
  } else if (kind === 'evac') {
    x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#2d5d3a'; x.lineWidth = 5; x.strokeRect(24, 56, w - 48, h * 0.55);
    x.beginPath(); x.moveTo(w * 0.2, h * 0.55); x.lineTo(w * 0.8, h * 0.25); x.stroke();
    x.fillStyle = '#2d5d3a'; x.fillRect(0, 0, w, 40); x.fillStyle = '#fff'; x.font = '700 22px Inter, sans-serif'; x.fillText('EXIT ROUTE', w / 2, 27);
  } else if (kind === 'calendar') {
    x.fillStyle = '#f7f5ee'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#9a3b3b'; x.fillRect(0, 0, w, 70);
    x.fillStyle = '#fff'; x.font = '700 30px Inter, sans-serif'; x.fillText('MONTH', w / 2, 46);
    x.strokeStyle = '#c9c6bb'; x.lineWidth = 2;
    for (let i = 0; i <= 7; i++) { x.beginPath(); x.moveTo(12 + i * ((w - 24) / 7), 90); x.lineTo(12 + i * ((w - 24) / 7), h - 14); x.stroke(); }
    for (let j = 0; j <= 5; j++) { x.beginPath(); x.moveTo(12, 90 + j * ((h - 104) / 5)); x.lineTo(w - 12, 90 + j * ((h - 104) / 5)); x.stroke(); }
  } else if (kind === 'cork') {
    x.fillStyle = '#b48a5a'; x.fillRect(0, 0, w, h);
    speckle(x, w, h, 2500, ['#8a6840', '#cda375'], 2, 0.5);
    const cols = ['#f4f1e6', '#cfe3f2', '#f2d3d3', '#dbe9cf', '#ece3c0'];
    for (let i = 0; i < 12; i++) {
      x.save(); x.translate(20 + rand() * (w - 70), 20 + rand() * (h - 70)); x.rotate((rand() - 0.5) * 0.25);
      x.fillStyle = cols[i % 5]; x.fillRect(0, 0, 40 + rand() * 20, 40 + rand() * 24);
      x.fillStyle = 'rgba(0,0,0,0.25)'; for (let l = 0; l < 4; l++) x.fillRect(5, 8 + l * 9, 28, 2);
      x.fillStyle = '#c0392b'; x.beginPath(); x.arc(20, 3, 3, 0, 7); x.fill(); x.restore();
    }
  } else if (kind === 'whiteboard') {
    x.fillStyle = '#f5f6f4'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#2c5f9e'; x.lineWidth = 4; x.beginPath(); x.moveTo(24, h * 0.8); x.lineTo(w * 0.25, h * 0.6); x.lineTo(w * 0.5, h * 0.66); x.lineTo(w * 0.75, h * 0.34); x.lineTo(w - 24, h * 0.22); x.stroke();
    x.strokeStyle = '#444'; x.lineWidth = 2; x.beginPath(); x.moveTo(24, 24); x.lineTo(24, h * 0.82); x.lineTo(w - 24, h * 0.82); x.stroke();
  } else if (kind === 'dunder') {
    x.fillStyle = '#183a63'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f4f1e6'; x.textBaseline = 'middle';
    x.font = '700 ' + Math.round(h * 0.34) + 'px Inter, sans-serif'; x.fillText('Dunder Mifflin', w / 2, h * 0.42);
    x.font = '500 ' + Math.round(h * 0.17) + 'px Inter, sans-serif'; x.fillStyle = '#b8c8dc'; x.fillText('Scranton Branch', w / 2, h * 0.78);
  }
  return tex(c, false);
}

/** Soft blob: the baked contact shadow decal under furniture. */
export function blob() {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return tex(c, false);
}
