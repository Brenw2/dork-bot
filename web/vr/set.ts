// @ts-nocheck
// The Scranton-branch-style office set (issue #100, step 1 of #99): Design's geometry (docs/design/vr-office-set/src/office.mjs),
// procedural textures, built from the plan (plan.ts) and shipped in Design's BUDGET look (SPEC.md section 5):
// Lambert materials only, no real-time lights, no shadow maps, no environment map; contact-shadow decals and light pools
// stand in for baked shading; and `mergeStatic` folds the whole room into a handful of draw calls.
// Untyped like Design's reference. The plan and the budget are pinned by test/vrPlan.test.ts and scripts/vr-set-check.mjs.
// No bots are built here (step 2): the set returns where each bot sits and the live parts (monitor, lamp, desk sign).
// Coordinates: design plane (x right, z away from the entrance), y up. put() flips z for three.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CEILING_H as H, DESK, seatName, seatId } from './plan';
import * as T from './tex';

const DIM = { seat: 0.46 }; // chair seat height (SPEC section 2); the bot rig (step 2) sits 0.03 m above it

const cache = new Map();
/** Lambert material for a set of options. roughness and metalness are Design's PBR comp values: dropped in the budget look. */
const lam = (o) => {
  const { roughness, metalness, ...rest } = o;
  return new THREE.MeshLambertMaterial(rest);
};
export function M(color, o = {}) {
  const key = color + JSON.stringify(o, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (!cache.has(key)) cache.set(key, lam({ color, ...o }));
  return cache.get(key);
}
const rep = (t, rx, ry) => {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
};

// Textures, made once.
let TX;
function textures() {
  if (TX) return TX;
  T.reseed(99);
  TX = { carpet: T.carpet(), ceiling: T.ceiling(), wall: T.wall(), laminate: T.laminate(), veneer: T.veneer(), blinds: T.blinds(), sky: T.sky(), vinyl: T.vinyl(), concrete: T.concrete(), cardboard: T.cardboard(), blob: T.blob() };
  return TX;
}

const yawFace = (dx, dz) => Math.atan2(dx, -dz); // object front is +z in three; face a design-plane direction
const BLOBS = []; // contact-shadow decals for the budget look: [x, z, w, d]

/** Add a mesh at design-plane (x, z), y centre. uv: scale a box's texture to its real size in metres per `unit`. */
function put(parent, geom, mat, x, y, z, yaw = 0) {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x, y, -z);
  m.rotation.y = yaw;
  parent.add(m);
  return m;
}
function boxGeo(w, h, d, unit = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (unit) {
    // faces: +x, -x (d x h), +y, -y (w x d), +z, -z (w x h)
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0]) / unit, (uv.getY(k) * dims[f][1]) / unit);
    }
  }
  return g;
}
const box = (p, w, h, d, mat, x, y, z, yaw = 0, unit = 0) => put(p, boxGeo(w, h, d, unit), mat, x, y, z, yaw);
const cylM = (p, r0, r1, h, mat, x, y, z, seg = 10) => put(p, new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const ball = (p, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 8) => {
  const m = put(p, new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2)), mat, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
};
const plane = (p, w, h, mat, x, y, z, yaw = 0) => put(p, new THREE.PlaneGeometry(w, h), mat, x, y, z, yaw);

const C = {
  alu: () => M('#c5c9ce', { roughness: 0.4, metalness: 0.45 }),
  steel: () => M('#7e8389', { roughness: 0.45, metalness: 0.5 }),
  black: () => M('#23252a', { roughness: 0.6 }),
  chair: () => M('#2f4a54', { roughness: 0.85 }),
  paper: () => M('#f4f2ea', { roughness: 0.9 }),
  base: () => M('#2b2c2e', { roughness: 0.8 }),
  glass: () => M('#cfe3ee', { roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  plantG: () => [M('#3f7d4c'), M('#2f6a40'), M('#4f9358')],
  pot: () => M('#8b5e3c', { roughness: 0.8 }),
  white: () => M('#e9e7e0', { roughness: 0.55 }),
  door: () => M('#8a6544', { roughness: 0.6 }),
};

/** A straight wall run along x or z (design plane). `gaps` and `windows` are [a, b] spans along the wall. */
function wallRun(p, { a, b, fixed, axis, h = H, t = 0.12, mat, gaps = [], windows = [], sill = 0.9, head = 2.45, unit = 2, wy = 0 }) {
  const along = (s0, s1, y0, y1, m = mat) => {
    if (s1 - s0 < 0.001 || y1 - y0 < 0.001) return;
    const len = s1 - s0;
    const mid = (s0 + s1) / 2;
    if (axis === 'x') box(p, len, y1 - y0, t, m, mid, (y0 + y1) / 2, fixed, 0, unit);
    else box(p, t, y1 - y0, len, m, fixed, (y0 + y1) / 2, mid, 0, unit);
  };
  const cuts = [...gaps.map((g) => ({ g, type: 'gap' })), ...windows.map((g) => ({ g, type: 'win' }))].sort((u, v) => u.g[0] - v.g[0]);
  let cur = a;
  for (const { g, type } of cuts) {
    along(cur, g[0], 0, h);
    if (type === 'gap') along(g[0], g[1], head + 0.2, h);
    else {
      along(g[0], g[1], 0, sill);
      along(g[0], g[1], head, h);
    }
    cur = g[1];
  }
  along(cur, b, 0, h);
  // rubber base
  const baseM = C.base();
  let c2 = a;
  for (const { g, type } of cuts.filter((c) => c.type === 'gap').map((c) => ({ g: c.g }))) {
    if (axis === 'x') box(p, g[0] - c2, 0.1, t + 0.02, baseM, (c2 + g[0]) / 2, 0.05, fixed);
    else box(p, t + 0.02, 0.1, g[0] - c2, baseM, fixed, 0.05, (c2 + g[0]) / 2);
    c2 = g[1];
  }
  if (axis === 'x') box(p, b - c2, 0.1, t + 0.02, baseM, (c2 + b) / 2, 0.05, fixed);
  else box(p, t + 0.02, 0.1, b - c2, baseM, fixed, 0.05, (c2 + b) / 2);
}

/** A window opening's contents: sky behind, frame, and a blind lowered by `drop` (0..1 of the opening). `n` = outward normal sign along the other axis. */
function windowFill(p, { axis, fixed, a, b, sill = 0.9, head = 2.45, drop = 0.55, inward }) {
  const tx = textures();
  const w = b - a;
  const mid = (a + b) / 2;
  const hh = head - sill;
  const off = -inward * 0.25; // the sky sits 0.25 m outside
  const skyM = new THREE.MeshBasicMaterial({ map: tx.sky, toneMapped: false });
  const yaw = axis === 'x' ? (inward > 0 ? 0 : Math.PI) : inward > 0 ? Math.PI / 2 : -Math.PI / 2;
  // plane facing inward: for axis x (wall along x), inward is +z design (into room) => three -z... use yaw: plane front +z(three)=design -z
  const face = axis === 'x' ? (inward > 0 ? Math.PI : 0) : inward > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (axis === 'x') put(p, new THREE.PlaneGeometry(w, hh), skyM, mid, sill + hh / 2, fixed + off, face);
  else put(p, new THREE.PlaneGeometry(w, hh), skyM, fixed + off, sill + hh / 2, mid, face);
  // frame + mullions every ~1.1 m
  const alu = C.alu();
  const n = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i <= n; i++) {
    const s = a + (w * i) / n;
    if (axis === 'x') box(p, 0.05, hh, 0.1, alu, s, sill + hh / 2, fixed);
    else box(p, 0.1, hh, 0.05, alu, fixed, sill + hh / 2, s);
  }
  for (const y of [sill, head]) {
    if (axis === 'x') box(p, w, 0.05, 0.1, alu, mid, y, fixed);
    else box(p, 0.1, 0.05, w, alu, fixed, y, mid);
  }
  // blind: textured quad hanging from the head
  const bh = hh * drop;
  const bm = lam({ map: rep(tx.blinds, w, bh), roughness: 0.8, side: THREE.DoubleSide });
  const bo = inward * 0.09;
  if (axis === 'x') {
    put(p, new THREE.PlaneGeometry(w - 0.1, bh), bm, mid, head - bh / 2, fixed + bo, 0);
    box(p, w - 0.1, 0.03, 0.04, M('#8d8778'), mid, head - bh, fixed + bo);
  } else {
    put(p, new THREE.PlaneGeometry(w - 0.1, bh), bm, fixed + bo, head - bh / 2, mid, Math.PI / 2);
    box(p, 0.04, 0.03, w - 0.1, M('#8d8778'), fixed + bo, head - bh, mid);
  }
}

/** Glass partition along x or z with a door gap, a frame and (optionally) half-lowered blinds on the room side. */
function glassWall(p, { axis, fixed, a, b, gap = null, blindSide = 0, drop = 0.55, top = 2.6 }) {
  const alu = C.alu();
  const spans = gap ? [[a, gap[0]], [gap[1], b]] : [[a, b]];
  const tx = textures();
  for (const [s0, s1] of spans) {
    if (s1 - s0 < 0.05) continue;
    const len = s1 - s0, mid = (s0 + s1) / 2;
    const n = Math.max(1, Math.round(len / 1.2));
    if (axis === 'x') {
      box(p, len, top - 0.05, 0.03, C.glass(), mid, (top + 0.05) / 2, fixed);
      for (const y of [0.04, top]) box(p, len, 0.06, 0.07, alu, mid, y, fixed);
      for (let i = 0; i <= n; i++) box(p, 0.05, top, 0.07, alu, s0 + (len * i) / n, top / 2, fixed);
    } else {
      box(p, 0.03, top - 0.05, len, C.glass(), fixed, (top + 0.05) / 2, mid);
      for (const y of [0.04, top]) box(p, 0.07, 0.06, len, alu, fixed, y, mid);
      for (let i = 0; i <= n; i++) box(p, 0.07, top, 0.05, alu, fixed, top / 2, s0 + (len * i) / n);
    }
    if (blindSide) {
      const bh = (top - 0.4) * drop;
      const bm = lam({ map: rep(tx.blinds, len, bh), roughness: 0.8, side: THREE.DoubleSide });
      if (axis === 'x') put(p, new THREE.PlaneGeometry(len - 0.06, bh), bm, mid, top - 0.1 - bh / 2, fixed + blindSide * 0.07, 0);
      else put(p, new THREE.PlaneGeometry(len - 0.06, bh), bm, fixed + blindSide * 0.07, top - 0.1 - bh / 2, mid, Math.PI / 2);
    }
  }
  // header above glass
  const hm = M('#d2c6a8', { map: rep(tx.wall, 1, 1) });
  if (axis === 'x') box(p, b - a, H - top, 0.1, hm, (a + b) / 2, (H + top) / 2, fixed, 0, 2);
  else box(p, 0.1, H - top, b - a, hm, fixed, (H + top) / 2, (a + b) / 2, 0, 2);
  if (gap) {
    const g0 = gap[0], g1 = gap[1];
    if (axis === 'x') box(p, g1 - g0, H - top, 0.1, hm, (g0 + g1) / 2, (H + top) / 2, fixed, 0, 2);
    else box(p, 0.1, H - top, g1 - g0, hm, fixed, (H + top) / 2, (g0 + g1) / 2, 0, 2);
  }
}

// ---------- furniture
function plant(p, x, y, z, s = 1) {
  const g = C.plantG();
  cylM(p, 0.13 * s, 0.1 * s, 0.22 * s, C.pot(), x, y + 0.11 * s, z, 10);
  cylM(p, 0.12 * s, 0.12 * s, 0.01, M('#3a2b20'), x, y + 0.22 * s, z, 10);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = (0.07 + (i % 3) * 0.035) * s;
    const l = ball(p, 0.1 * s, g[i % 3], x + Math.cos(a) * r, y + (0.3 + (i % 4) * 0.07) * s, z + Math.sin(a) * r, 0.6, 1.5, 0.4, 6);
    l.rotation.z = Math.cos(a) * 0.5;
    l.rotation.x = Math.sin(a) * 0.5;
  }
}
function tallPlant(p, x, z) {
  const g = C.plantG();
  cylM(p, 0.22, 0.17, 0.4, M('#5a5f66', { roughness: 0.5 }), x, 0.2, z, 12);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const l = ball(p, 0.18, g[i % 3], x + Math.cos(a) * 0.2, 0.7 + (i % 6) * 0.2, z + Math.sin(a) * 0.2, 0.5, 1.8, 0.35, 6);
    l.rotation.z = Math.cos(a) * 0.6;
    l.rotation.x = Math.sin(a) * 0.6;
  }
}
function mug(p, x, y, z, c = '#f0eee8') {
  cylM(p, 0.04, 0.035, 0.09, M(c, { roughness: 0.35 }), x, y + 0.045, z, 10);
  cylM(p, 0.034, 0.034, 0.005, M('#3b2a1c'), x, y + 0.088, z, 10);
  box(p, 0.012, 0.05, 0.03, M(c, { roughness: 0.35 }), x + 0.05, y + 0.045, z);
}
function papers(p, x, y, z, n = 4, yaw = 0, w = 0.3) {
  for (let i = 0; i < n; i++) box(p, w, 0.012, w * 1.3, C.paper(), x + (i % 2) * 0.004, y + 0.006 + i * 0.012, z, yaw + (i - 1.5) * 0.04);
  // a folder under the stack
  box(p, w * 1.05, 0.01, w * 1.35, M('#b9c9a6', { roughness: 0.8 }), x, y + 0.004, z, yaw);
}
function phone(p, x, y, z, yaw = 0) {
  box(p, 0.2, 0.06, 0.24, C.black(), x, y + 0.03, z, yaw);
  box(p, 0.1, 0.02, 0.18, M('#444850'), x, y + 0.07, z, yaw);
  box(p, 0.16, 0.025, 0.05, M('#2d2f34'), x, y + 0.075, z - 0.04 * Math.cos(yaw), yaw);
}
function keyboard(p, x, y, z, yaw = 0) {
  box(p, 0.42, 0.02, 0.15, M('#d7d6d2', { roughness: 0.5 }), x, y + 0.01, z, yaw);
  box(p, 0.38, 0.004, 0.11, M('#9fa1a4'), x, y + 0.022, z, yaw);
}
function monitor(p, x, y, z, yaw, screenTex, live = false) {
  const g = new THREE.Group();
  g.position.set(x, y, -z);
  g.rotation.y = yaw;
  p.add(g);
  box(g, 0.2, 0.015, 0.16, C.black(), 0, 0.008, 0);
  box(g, 0.05, 0.14, 0.04, C.black(), 0, 0.08, -0.02);
  box(g, 0.56, 0.36, 0.035, C.black(), 0, 0.31, 0);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.325), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  s.position.set(0, 0.31, 0.019);
  g.add(s);
  if (live) {
    // the bot's live screen (the Work line) and a status lamp on top of the frame: both stay out of the merge
    s.userData.live = true;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6), new THREE.MeshBasicMaterial({ color: '#777777' }));
    lamp.position.set(0, 0.51, 0);
    lamp.userData.live = true;
    g.add(lamp);
    g.userData.lamp = lamp;
  }
  return g;
}
/** A live canvas texture (monitor screen or desk sign): redrawn by the page, never merged. */
function liveTex(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0F1012';
  ctx.fillRect(0, 0, w, h);
  tex.needsUpdate = true;
  return { canvas, ctx, tex };
}
function officeChair(p, x, z, yaw, seatH = DIM.seat) {
  BLOBS.push([x, z, 0.95, 0.95]);
  const g = new THREE.Group();
  g.position.set(x, 0, -z);
  g.rotation.y = yaw;
  p.add(g);
  const f = C.chair();
  box(g, 0.5, 0.08, 0.48, f, 0, seatH - 0.04, 0);
  const back = box(g, 0.46, 0.46, 0.07, f, 0, seatH + 0.3, -0.25);
  back.rotation.x = -0.1;
  for (const s of [-1, 1]) {
    box(g, 0.04, 0.03, 0.26, C.black(), s * 0.27, seatH + 0.16, -0.03);
    box(g, 0.03, 0.17, 0.04, C.black(), s * 0.27, seatH + 0.07, -0.12);
  }
  cylM(g, 0.035, 0.035, seatH - 0.1, C.steel(), 0, (seatH - 0.1) / 2 + 0.06, 0, 8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(g, 0.3, 0.035, 0.045, C.black(), Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15);
    leg.rotation.y = -a;
    ball(g, 0.03, C.black(), Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3, 1, 1, 1, 6);
  }
  return g;
}

function deskUnit(p, { x, z, face, tx, hasMonitor, screenTex, monitorSpec, chairYaw, bot, spare, label }) {
  BLOBS.push([x, z, DESK.w + 0.5, DESK.d + 0.5]);
  // desk top (laminate), modesty panel, pedestal drawers on the outer end, steel legs
  const tops = M('#ffffff', { map: rep(tx.laminate, 1, 1), roughness: 0.55 });
  box(p, DESK.w, 0.035, DESK.d, tops, x, DESK.h - 0.0175, z, 0, 1.2);
  box(p, DESK.w - 0.1, 0.4, 0.02, M('#a8977a'), x, DESK.h - 0.24, z + face * (DESK.d / 2 - 0.02)); // modesty panel (far side)
  for (const s of [-1, 1]) box(p, 0.04, DESK.h - 0.035, DESK.d - 0.1, C.steel(), x + s * (DESK.w / 2 - 0.05), (DESK.h - 0.035) / 2, z);
  box(p, 0.4, 0.55, DESK.d - 0.12, M('#b09f82'), x - 0.55, 0.3, z); // drawer pedestal
  for (let i = 0; i < 3; i++) box(p, 0.3, 0.005, 0.01, C.steel(), x - 0.55, 0.12 + i * 0.17, z - face * (DESK.d / 2 - 0.05));
  // clutter, kept off the keyboard area
  keyboard(p, x + 0.05, DESK.h, z - face * 0.12, 0);
  phone(p, x - 0.6, DESK.h, z + face * 0.15, face > 0 ? 0 : Math.PI);
  papers(p, x + 0.62, DESK.h, z - face * 0.05, 3 + ((x * 7) | 0) % 3, 0.2);
  mug(p, x + 0.3, DESK.h, z + face * 0.22, ['#f0eee8', '#d9e4ee', '#e9d8d2'][((x * 3 + z) | 0) & 1 ? 0 : 1]);
  plant(p, x - 0.7, DESK.h, z + face * 0.25, 0.7);
  if (label) {
    // name plate with the set desk's name (Dwight, Jim, Desk 13...): a small wedge facing the aisle, on empty desks too
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.055), new THREE.MeshBasicMaterial({ map: T.plate(label, { w: 512, h: 128, bg: '#1e2228', fg: '#f4f2ea', font: '600 70px Inter, sans-serif', edge: bot ? bot.color : '#6b7280' }), toneMapped: false }));
    pl.position.set(x + 0.25, DESK.h + 0.03, -(z - face * 0.3));
    pl.rotation.set(-0.3, face > 0 ? Math.PI : 0, 0);
    p.add(pl);
  }
  let live = null;
  if (hasMonitor) {
    const mon = liveTex(640, 400);
    const g = monitor(p, monitorSpec.x, DESK.h, monitorSpec.z, monitorSpec.yaw, mon.tex, true);
    live = { monitorTex: mon, lamp: g.userData.lamp };
  }
  if (spare) {
    // a spare desk: tidy, a plant and a stack of boxes of paper
    box(p, 0.3, 0.12, 0.4, M('#a98a63'), x + 0.2, DESK.h + 0.06, z);
  }
  // footrest under the desk where a bot sits
  if (bot) box(p, 0.4, 0.17, 0.3, M('#3a3d42', { roughness: 0.9 }), x, 0.085, z - face * 0.3);
  return live;
}

function fileCabinet(p, x, z, yaw = 0, n = 4) {
  const g = new THREE.Group();
  g.position.set(x, 0, -z);
  g.rotation.y = yaw;
  p.add(g);
  box(g, 0.46, 0.13 * n + 0.02, 0.6, M('#9ea3a8', { roughness: 0.45, metalness: 0.35 }), 0, (0.13 * n + 0.02) / 2, 0);
  for (let i = 0; i < n; i++) {
    box(g, 0.4, 0.11, 0.01, M('#b3b8bd', { roughness: 0.4, metalness: 0.3 }), 0, 0.07 + i * 0.13, 0.305);
    box(g, 0.14, 0.02, 0.02, C.black(), 0, 0.09 + i * 0.13, 0.32);
  }
}

function pictureOnWall(p, kind, x, y, z, yaw, w = 0.5, h = 0.75) {
  const frame = M('#2d2a26', { roughness: 0.5 });
  const g = new THREE.Group();
  g.position.set(x, y, -z);
  g.rotation.y = yaw;
  p.add(g);
  box(g, w + 0.05, h + 0.05, 0.03, frame, 0, 0, 0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: T.poster(kind, 256, Math.round((256 * h) / w)), roughness: 0.4 }));
  m.position.z = 0.017;
  g.add(m);
}

// ---------- rooms
function buildConference(p, plan, ctx) {
  const { conf } = plan;
  const tx = textures();
  const tl = conf.tableL;
  const cx = (conf.x0 + conf.x1) / 2;
  const cz = (conf.z0 + conf.z1) / 2;
  const veneer = M('#ffffff', { map: rep(tx.veneer, tl / 2, 1), roughness: 0.4 });
  box(p, tl, 0.05, 1.2, veneer, cx, 0.74, cz);
  box(p, tl - 0.4, 0.08, 0.5, M('#3a2a1e'), cx, 0.66, cz);
  for (const s of [-1, 1]) box(p, 0.08, 0.66, 0.9, M('#3a2a1e'), cx + s * (tl / 2 - 0.3), 0.33, cz);
  // phone in the middle
  phone(p, cx, 0.765, cz);
  // chairs: seats on both long sides, heads at the ends if there is more than one seat per side
  const seats = [];
  const perSide = Math.floor((tl - 0.5) / 0.62 + 0.001);
  for (let i = 0; i < perSide; i++) {
    const sx = cx - ((perSide - 1) * 0.62) / 2 + i * 0.62;
    seats.push({ x: sx, z: cz - 0.95, face: 1, i }, { x: sx, z: cz + 0.95, face: -1, i });
  }
  seats.push({ x: cx - tl / 2 - 0.5, z: cz, face: 0, head: -1 }, { x: cx + tl / 2 + 0.5, z: cz, face: 0, head: 1 });
  seats.forEach((s) => {
    const yaw = s.head ? (s.head < 0 ? Math.PI / 2 : -Math.PI / 2) : s.face > 0 ? Math.PI : 0;
    officeChair(p, s.x, s.z, yaw, DIM.seat);
  });
  // whiteboard + blinds on the exterior wall side are in the room shell; whiteboard on the back wall
  const wb = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), lam({ map: T.poster('whiteboard', 512, 313), roughness: 0.25 }));
  wb.position.set(cx, 1.6, -(conf.z1 - 0.07));
  wb.rotation.y = Math.PI;
  p.add(wb);
  box(p, 1.9, 0.05, 0.04, C.alu(), cx, 1.04, conf.z1 - 0.08 > 0 ? -(conf.z1 - 0.08) : 0);
  // credenza with a plant and a pitcher
  box(p, 1.4, 0.8, 0.45, M('#6a4630', { roughness: 0.5 }), conf.x0 + 1.2, 0.4, conf.z0 + 0.35);
  plant(p, conf.x0 + 0.7, 0.8, conf.z0 + 0.35, 1);
  cylM(p, 0.05, 0.05, 0.2, M('#bfd0da', { roughness: 0.1, transparent: true, opacity: 0.7 }), conf.x0 + 1.5, 0.9, conf.z0 + 0.35, 8);
  // wall clock above the door side
  const clk = cylM(p, 0.17, 0.17, 0.03, M('#f4f2ea'), conf.x0 + 0.5, 2.3, conf.z1 - 0.1, 24);
  clk.rotation.x = Math.PI / 2;
  ctx.seatsConf = seats.map((s) => ({ ...s }));
  ctx.tableTop = 0.765;
}

function buildManager(p, plan, ctx) {
  const m = plan.manager;
  const tx = textures();
  // rug under the desk
  const rug = plane(p, 3.0, 2.4, M('#46526a', { roughness: 1 }), m.x0 + 2.2, 0.012, m.z1 - 2.2);
  rug.rotation.x = -Math.PI / 2;
  const dx = m.x0 + 2.4;
  const dz = m.z1 - 1.35; // the manager's desk, facing the door (toward -z, the entrance side... the door faces the floor on +x/-z)
  const vm = M('#ffffff', { map: rep(tx.veneer, 1.2, 1), roughness: 0.4 });
  box(p, 1.9, 0.05, 0.9, vm, dx, 0.75, dz);
  box(p, 0.5, 0.7, 0.8, M('#4a3223'), dx + 0.7, 0.35, dz);
  box(p, 0.5, 0.7, 0.8, M('#4a3223'), dx - 0.7, 0.35, dz);
  keyboard(p, dx, 0.775, dz - 0.15);
  papers(p, dx - 0.6, 0.775, dz + 0.1, 5, 0.1);
  mug(p, dx + 0.55, 0.775, dz + 0.1, '#f4f2ea');
  // nameplate: plain text
  const np = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.08), new THREE.MeshBasicMaterial({ map: T.plate('Regional Manager', { w: 512, h: 120, bg: '#2a2c30', fg: '#e8e6df', font: '600 52px Inter, sans-serif' }), toneMapped: false }));
  np.position.set(dx - 0.2, 0.83, -(dz - 0.38));
  np.rotation.set(-0.4, Math.PI, 0);
  p.add(np);
  // the manager's chair (taller, leather) behind the desk, facing the door
  officeChair(p, dx, dz + 0.78, 0, DIM.seat);
  // Chief's live screen, turned toward the pad just inside the door (the visitor side)
  {
    const mx = dx + 0.62;
    const mz = dz - 0.2;
    const pad = plan.managerDesk.pad;
    const mon = liveTex(640, 400);
    const g = monitor(p, mx, 0.775, mz, yawFace(pad.x - mx, pad.z - mz), mon.tex, true);
    ctx.live.chief = { ...ctx.live.chief, monitorTex: mon, lamp: g.userData.lamp };
  }
  // visitor chairs
  officeChair(p, dx - 0.55, dz - 0.95, Math.PI, 0.45);
  officeChair(p, dx + 0.55, dz - 0.95, Math.PI, 0.45);
  // couch on the left wall
  const cz = m.z0 + 1.7;
  const cm = M('#5b6470', { roughness: 0.95 });
  box(p, 0.85, 0.4, 1.9, cm, m.x0 + 0.55, 0.3, cz);
  box(p, 0.2, 0.5, 1.9, cm, m.x0 + 0.2, 0.55, cz);
  for (const s of [-1, 1]) box(p, 0.85, 0.3, 0.2, cm, m.x0 + 0.55, 0.55, cz + s * 0.85);
  // bookshelf on the back wall + credenza + plant
  box(p, 1.5, 1.9, 0.35, M('#7a5336', { roughness: 0.6 }), m.x0 + 2.4 - 1.2, 0.95, m.z1 - 0.2 > 0 ? m.z1 - 0.25 : 0);
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 7; k++) box(p, 0.05 + (k % 3) * 0.015, 0.22 + (k % 2) * 0.06, 0.24, M(['#2f5a8a', '#8a3b3b', '#d8d2c0', '#3e6a4a', '#6a5a8a'][(k + i) % 5]), m.x0 + 1.5 - 0.62 + k * 0.17 - 0.0, 0.52 + i * 0.4, m.z1 - 0.28);
  }
  tallPlant(p, m.x1 - 0.5, m.z1 - 0.5);
  // framed art + wall clock
  pictureOnWall(p, 'mountain', m.x0 + 0.1, 1.7, m.z0 + 1.7, Math.PI / 2, 0.6, 0.85);
  ctx.managerDesk = { x: dx, z: dz };
}

function buildKitchen(p, plan, ctx) {
  const k = plan.kitchen;
  const tx = textures();
  const vf = plane(p, k.x1 - k.x0, k.z1 - k.z0, lam({ map: rep(tx.vinyl, (k.x1 - k.x0) / 2, (k.z1 - k.z0) / 2), roughness: 0.5 }), (k.x0 + k.x1) / 2, 0.006, (k.z0 + k.z1) / 2);
  vf.rotation.x = -Math.PI / 2;
  // counter + cabinets along the right wall
  const cab = M('#8f7556', { roughness: 0.6 });
  const top = M('#3d4146', { roughness: 0.4 });
  box(p, 0.65, 0.88, k.z1 - k.z0 - 1.4, cab, k.x1 - 0.36, 0.44, (k.z0 + k.z1) / 2 + 0.4);
  box(p, 0.7, 0.04, k.z1 - k.z0 - 1.4, top, k.x1 - 0.36, 0.9, (k.z0 + k.z1) / 2 + 0.4);
  box(p, 0.35, 0.6, 1.4, cab, k.x1 - 0.2, 1.8, k.z0 + 2.9);
  // sink + faucet
  const sz = k.z0 + 1.6;
  box(p, 0.45, 0.02, 0.6, C.steel(), k.x1 - 0.38, 0.92, sz);
  cylM(p, 0.015, 0.015, 0.28, C.steel(), k.x1 - 0.1, 1.06, sz, 6);
  // coffee maker + mugs + microwave
  box(p, 0.22, 0.34, 0.26, C.black(), k.x1 - 0.42, 1.09, k.z0 + 2.7);
  cylM(p, 0.05, 0.05, 0.14, M('#d8dde2', { transparent: true, opacity: 0.8 }), k.x1 - 0.38, 1.0, k.z0 + 2.7, 8);
  box(p, 0.5, 0.3, 0.38, M('#cfd2d6', { roughness: 0.35, metalness: 0.4 }), k.x1 - 0.42, 1.07, k.z0 + 3.35, -Math.PI / 2);
  mug(p, k.x1 - 0.5, 0.92, k.z0 + 2.3, '#c9d6e2');
  mug(p, k.x1 - 0.55, 0.92, k.z0 + 2.4, '#e8d3cf');
  // fridge at the back of the kitchen
  box(p, 0.78, 1.75, 0.75, M('#dfe2e4', { roughness: 0.3, metalness: 0.3 }), k.x1 - 0.5, 0.875, k.z1 - 0.45);
  box(p, 0.03, 0.5, 0.04, C.steel(), k.x1 - 0.9, 1.25, k.z1 - 0.7);
  // vending machine on the left of the doorway wall (blue body, lit front)
  const vm = new THREE.Group();
  vm.position.set(k.x0 + 0.6, 0, -(k.z1 - 0.55));
  p.add(vm);
  box(vm, 0.9, 1.8, 0.8, M('#2e5f9a', { roughness: 0.4 }), 0, 0.9, 0);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.1), new THREE.MeshBasicMaterial({ color: '#f4f1e6', toneMapped: false }));
  glow.position.set(0, 1.1, 0.41);
  vm.add(glow);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) box(vm, 0.1, 0.12, 0.02, M(['#c0392b', '#2c7a4b', '#d8d2c0', '#3b6aa8'][(r + c) % 4], { emissive: new THREE.Color('#222'), emissiveIntensity: 0.1 }), -0.22 + c * 0.15, 1.55 - r * 0.2, 0.43);
  vm.rotation.y = 0;
  // round table + four chairs, a bulletin board
  const tz = (k.z0 + k.z1) / 2 - 0.2;
  const tcx = k.x0 + 1.9;
  cylM(p, 0.55, 0.55, 0.04, M('#d8d2c2', { roughness: 0.4 }), tcx, 0.74, tz, 20);
  cylM(p, 0.05, 0.08, 0.7, C.steel(), tcx, 0.37, tz, 10);
  cylM(p, 0.3, 0.3, 0.03, C.steel(), tcx, 0.015, tz, 14);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    officeChair(p, tcx + Math.cos(a) * 0.95, tz + Math.sin(a) * 0.95, yawFace(-Math.cos(a), -Math.sin(a)), 0.45);
  }
  mug(p, tcx + 0.2, 0.76, tz + 0.1, '#e9d8d2');
  papers(p, tcx - 0.2, 0.76, tz - 0.1, 2, 0.4, 0.2);
  pictureOnWall(p, 'cork', k.x0 + 1.5, 1.6, k.z0 + 0.12, Math.PI, 0.9, 0.6);
  ctx.kitchenStand = { x: k.x1 - 1.4, z: k.z0 + 2.3 };
  ctx.kitchenTable = { x: tcx, z: tz };
}

function buildAnnex(p, plan) {
  const a = plan.annex;
  // copier + filing + a supply shelf: the Annex is where the printing happens
  box(p, 0.85, 0.95, 0.7, M('#d5d7da', { roughness: 0.4 }), a.x1 - 0.55, 0.475, a.z0 + 0.7);
  box(p, 0.8, 0.12, 0.6, M('#9ba0a6'), a.x1 - 0.55, 1.0, a.z0 + 0.7);
  box(p, 0.5, 0.01, 0.35, C.paper(), a.x1 - 0.45, 1.065, a.z0 + 0.7);
  for (let i = 0; i < 3; i++) fileCabinet(p, a.x0 + 0.6 + i * 0.5, a.z1 - 0.4, Math.PI);
  box(p, 1.2, 1.8, 0.4, M('#9a8564', { roughness: 0.6 }), a.x1 - 0.3, 0.9, a.z1 - 0.3);
  for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) box(p, 0.22, 0.2, 0.3, M('#d6cdb8'), a.x1 - 0.6 + k * 0.28 - 0.1, 0.35 + i * 0.35, a.z1 - 0.3);
}

function buildWarehouse(p, plan, ctx) {
  const w = plan.warehouse;
  const tx = textures();
  const fl = plane(p, w.x1 - w.x0, w.z1 - w.z0, lam({ map: rep(tx.concrete, (w.x1 - w.x0) / 2, (w.z1 - w.z0) / 2), roughness: 0.8 }), (w.x0 + w.x1) / 2, 0.006, (w.z0 + w.z1) / 2);
  fl.rotation.x = -Math.PI / 2;
  // pallet racks along the right wall: blue uprights, orange-free (no yellow), steel-grey beams, boxes on top
  const bays = plan.rackBays;
  const upr = M('#2a5d9c', { roughness: 0.5, metalness: 0.2 });
  const beam = M('#9aa0a6', { roughness: 0.5, metalness: 0.3 });
  const z0 = w.z0 + 0.6;
  const cb = M('#ffffff', { map: tx.cardboard, roughness: 0.9 });
  for (let i = 0; i <= bays; i++) for (const s of [0, 1]) box(p, 0.07, 2.5, 0.07, upr, w.x1 - 0.2 - s * 0.9, 1.25, z0 + i * 1.1);
  for (let i = 0; i < bays; i++) {
    for (let l = 0; l < 3; l++) {
      for (const s of [0, 1]) box(p, 0.05, 0.1, 1.1, beam, w.x1 - 0.2 - s * 0.9, 0.35 + l * 0.8, z0 + i * 1.1 + 0.55);
      box(p, 0.9, 0.03, 1.05, M('#8a7a5e'), w.x1 - 0.65, 0.4 + l * 0.8, z0 + i * 1.1 + 0.55);
      const n = (i * 7 + l * 3) % 3;
      for (let k = 0; k <= n; k++) box(p, 0.4, 0.3 + (k % 2) * 0.1, 0.45, cb, w.x1 - 0.45 - (k % 2) * 0.2, 0.55 + l * 0.8 + (k % 2) * 0.05, z0 + i * 1.1 + 0.3 + k * 0.3, (k - 1) * 0.03);
    }
  }
  // pallets with stacked boxes by the left side, a hand truck, the roll-up door on the back wall
  for (let i = 0; i < 2; i++) {
    box(p, 1.1, 0.12, 1.1, M('#a68b5f', { roughness: 0.9 }), w.x0 + 0.9 + i * 1.3, 0.06, w.z1 - 1.2);
    for (let k = 0; k < 3; k++) box(p, 0.5, 0.35, 0.5, cb, w.x0 + 0.7 + i * 1.3 + (k % 2) * 0.3, 0.3 + (k > 1 ? 0.35 : 0), w.z1 - 1.1 - (k > 1 ? 0 : (k % 2) * 0.25), k * 0.05);
  }
  const door = M('#cfd2d6', { roughness: 0.45, metalness: 0.4 });
  box(p, 2.4, 2.4, 0.05, door, (w.x0 + w.x1) / 2 - 0.2, 1.2, w.z1 - 0.1);
  for (let s = 0; s < 12; s++) box(p, 2.4, 0.01, 0.06, M('#8d9298'), (w.x0 + w.x1) / 2 - 0.2, 0.1 + s * 0.2, w.z1 - 0.12);
  // a stool and a step ladder
  cylM(p, 0.2, 0.2, 0.04, C.black(), w.x0 + 0.6, 0.62, w.z0 + 1.5, 10);
  cylM(p, 0.03, 0.03, 0.6, C.steel(), w.x0 + 0.6, 0.3, w.z0 + 1.5, 6);
  // exposed ductwork overhead
  const duct = M('#aeb3b8', { roughness: 0.4, metalness: 0.5 });
  const dz = (w.z0 + w.z1) / 2;
  cylM(p, 0.18, 0.18, w.x1 - w.x0, duct, (w.x0 + w.x1) / 2, H - 0.3, dz, 14).rotation.z = Math.PI / 2;
}

function buildReception(p, plan, ctx) {
  const r = plan.reception;
  const tx = textures();
  const lam = M('#ffffff', { map: rep(tx.laminate, 1.4, 1), roughness: 0.5 });
  // transaction counter (front) and the work desk behind it, facing the door
  box(p, r.w, 1.05, 0.35, M('#a8977a', { roughness: 0.6 }), r.x, 0.525, r.z - 0.18);
  box(p, r.w + 0.06, 0.045, 0.42, lam, r.x, 1.07, r.z - 0.18, 0, 1.2);
  box(p, r.w, 0.035, 0.7, lam, r.x, 0.74, r.z + 0.4, 0, 1.2);
  box(p, 0.04, 0.72, 0.7, C.steel(), r.x - r.w / 2 + 0.05, 0.37, r.z + 0.4);
  box(p, 0.04, 0.72, 0.7, C.steel(), r.x + r.w / 2 - 0.05, 0.37, r.z + 0.4);
  box(p, r.w, 0.7, 0.03, M('#a8977a'), r.x, 0.36, r.z + 0.74);
  phone(p, r.x - 0.85, 1.095, r.z - 0.18);
  phone(p, r.x + 0.4, 0.755, r.z + 0.4, Math.PI);
  keyboard(p, r.x - 0.2, 0.755, r.z + 0.35, Math.PI);
  mug(p, r.x + 0.8, 1.095, r.z - 0.2, '#c9d6e2');
  plant(p, r.x + 0.5, 1.095, r.z - 0.18, 0.9);
  // a candy dish and a visitor sign-in clipboard on the counter
  cylM(p, 0.09, 0.07, 0.05, M('#bfd0da', { transparent: true, opacity: 0.8 }), r.x - 0.55, 1.12, r.z - 0.18, 10);
  box(p, 0.22, 0.01, 0.3, M('#8a6a3f'), r.x - 0.33, 1.1, r.z - 0.22, 0.2);
  box(p, 0.19, 0.005, 0.26, C.paper(), r.x - 0.33, 1.108, r.z - 0.22, 0.2);
  // Pam's live screen stands on the counter, facing the visitor pad (the Work line is for the person standing there)
  {
    const mon = liveTex(640, 400);
    const g = monitor(p, r.x + 0.1, 1.0925, r.z - 0.18, 0, mon.tex, true);
    ctx.live.assistant = { ...ctx.live.assistant, monitorTex: mon, lamp: g.userData.lamp };
  }
  officeChair(p, r.x + 0.1, r.z + 1.0, 0, DIM.seat);
  ctx.receptionSeat = { x: r.x + 0.1, z: r.z + 1.0 };
  // Pam's desk: the assistant sits here, facing the door, with a name plate on the transaction counter
  const np = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshBasicMaterial({ map: T.plate('Pam', { w: 512, h: 128, bg: '#2a2c30', fg: '#e8e6df', font: '600 70px Inter, sans-serif' }), toneMapped: false }));
  np.position.set(r.x + 0.1, 1.115, -(r.z - 0.3));
  np.rotation.set(-0.5, 0, 0);
  p.add(np);
  // the company sign hangs over the counter and reads from the door (plain text)
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), new THREE.MeshBasicMaterial({ map: T.poster('dunder', 800, 200), toneMapped: false }));
  sg.position.set(r.x, 2.35, -(r.z + 0.2));
  sg.rotation.y = 0;
  p.add(sg);
  for (const s of [-1, 1]) cylM(p, 0.008, 0.008, H - 2.6, C.steel(), r.x + s * 0.9, (H + 2.6) / 2, r.z + 0.2, 4);
}

function buildSalesFloor(p, plan, ctx) {
  const tx = textures();
  const occupied = new Map(plan.desks.map((d) => [d.slot, d]));
  const gap = 0.06;
  plan.pods_.forEach((pod) => {
    // low divider between the two desks of a pod
    box(p, DESK.w - 0.2, 0.3, 0.03, M('#6f7a86', { roughness: 0.95 }), pod.x, DESK.h + 0.15, pod.z);
    for (const seat of [0, 1]) {
      const slot = pod.index * 2 + seat;
      const d = occupied.get(slot);
      const face = seat === 0 ? 1 : -1;
      const z = pod.z + (seat === 0 ? -1 : 1) * ((DESK.d + gap) / 2);
      const side = pod.x > 0 ? -1 : 1;
      const live = deskUnit(p, { x: pod.x, z, face, tx, hasMonitor: !!d, monitorSpec: { x: pod.x + side * 0.5, z: z + face * 0.0, yaw: yawFace(side * Math.sin(0.7), -face * Math.cos(0.7)) }, bot: d ? { id: d.bot } : null, spare: !d, label: seatName(seatId(slot)) });
      if (d) {
        officeChair(p, d.sitX, d.sitZ, yawFace(0, face), DIM.seat);
        ctx.live[d.bot] = { ...live, sit: { x: d.sitX, z: d.sitZ, face } };
      }
    }
  });
  // hanging desk signs over every occupied desk (kept from the locked README: the bot's name, 0.2 m letters). The page
  // draws the name and the talk-target edge on them, so they are live textures.
  const hang = (bot, x, y, z) => {
    const t = liveTex(640, 171);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.24), new THREE.MeshBasicMaterial({ map: t.tex, toneMapped: false, side: THREE.DoubleSide }));
    sg.position.set(x, y, -z);
    sg.userData.live = true;
    sg.material.side = THREE.FrontSide;
    // the back face is its own plane turned round, so the name reads the right way from behind the desk too
    const back = new THREE.Mesh(sg.geometry, sg.material);
    back.rotation.y = Math.PI;
    back.position.z = -0.003;
    sg.add(back);
    p.add(sg);
    for (const s of [-1, 1]) cylM(p, 0.006, 0.006, H - (y - 0.12), C.steel(), x + s * 0.38, (H + (y - 0.12)) / 2, z, 4);
    ctx.live[bot] = { ...ctx.live[bot], signTex: t, sign: sg };
  };
  plan.desks.forEach((d) => hang(d.bot, d.x, 2.28, d.z));
  if (plan.managerDesk.bot) hang(plan.managerDesk.bot, plan.managerDesk.x, 2.28, plan.managerDesk.z);
  if (plan.receptionDesk.bot) hang(plan.receptionDesk.bot, plan.receptionDesk.seatX, 1.95, plan.receptionDesk.seatZ);
  // a few filing cabinets and a plant along the sales floor edges
  const s = plan.sales;
  tallPlant(p, s.x0 + 0.5, s.z1 - 0.3);
  tallPlant(p, s.x1 - 0.5, s.z1 - 0.3);
}

function buildCeiling(p, plan) {
  const tx = textures();
  const r = plan.room;
  // drop ceiling over everything except the warehouse
  // the tile ceiling stops at the warehouse (SPEC section 2): one strip in front of it, one beside it
  const w = plan.warehouse;
  const tiles = (x0, x1, z0, z1) => {
    const c = plane(p, x1 - x0, z1 - z0, lam({ map: rep(tx.ceiling, (x1 - x0) / 1.2, (z1 - z0) / 1.2), roughness: 0.95 }), (x0 + x1) / 2, H, (z0 + z1) / 2);
    c.rotation.x = Math.PI / 2;
    c.name = 'ceiling';
  };
  tiles(r.x0, r.x1, 0, w.z0);
  tiles(r.x0, w.x0, w.z0, r.d);
  // fluorescent troffers on a 2.4 x 1.8 grid, instanced
  const pos = plan.troffers;
  const lens = new THREE.InstancedMesh(new THREE.BoxGeometry(1.14, 0.03, 0.54), lam({ color: '#f6f8fb', emissive: '#f4f8ff', emissiveIntensity: 3.2 }), pos.length);
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1.22, 0.05, 0.62), M('#d9dadc', { roughness: 0.5 }), pos.length);
  const m4 = new THREE.Matrix4();
  pos.forEach(([x, z], i) => {
    m4.makeTranslation(x, H - 0.02, -z);
    lens.setMatrixAt(i, m4);
    m4.makeTranslation(x, H - 0.015, -z);
    frame.setMatrixAt(i, m4);
  });
  lens.name = frame.name = 'ceiling';
  p.add(frame, lens);
  // warehouse: open ceiling. Bare dark deck, two steel beams across it and a round duct along it; no tiles, no troffers.
  const wc = plane(p, w.x1 - w.x0, w.z1 - w.z0, M('#4a4d52', { roughness: 0.9 }), (w.x0 + w.x1) / 2, H, (w.z0 + w.z1) / 2);
  wc.rotation.x = Math.PI / 2;
  wc.name = 'ceiling';
  const deck = M('#5d6066', { roughness: 0.7, metalness: 0.3 });
  for (const f of [0.3, 0.7]) box(p, w.x1 - w.x0, 0.22, 0.12, deck, (w.x0 + w.x1) / 2, H - 0.11, w.z0 + (w.z1 - w.z0) * f).name = 'ceiling';
  const duct = cylM(p, 0.18, 0.18, w.z1 - w.z0, M('#a9adb2', { roughness: 0.5, metalness: 0.4 }), (w.x0 + w.x1) / 2, H - 0.3, (w.z0 + w.z1) / 2, 12);
  duct.rotation.x = Math.PI / 2;
  duct.name = 'ceiling';
  // smoke detector, exit sign over the door
  ctxExit(p, plan);
  return pos.length;
}
function ctxExit(p, plan) {
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.14), new THREE.MeshBasicMaterial({ map: T.plate('EXIT', { w: 256, h: 90, bg: '#1d6b3a', fg: '#ffffff', font: '700 56px Inter, sans-serif' }), toneMapped: false }));
  sg.position.set(0.0, 2.6, -0.12);
  sg.rotation.y = Math.PI;
  sg.name = 'ceiling';
  p.add(sg);
}

/** Build the whole set from a plan (plan.ts planFor). Returns { root, live, ...}: `live[botId]` = that bot's monitorTex, lamp, signTex, sign, sit. */
export function buildSet(plan) {
  BLOBS.length = 0;
  const tx = textures();
  const root = new THREE.Group();
  const ctx = { live: {} };
  const r = plan.room;
  const wallMat = M('#ffffff', { map: tx.wall, roughness: 0.92 });
  // floor
  const fl = plane(root, r.w, r.d, lam({ map: rep(tx.carpet, r.w / 2, r.d / 2), roughness: 1 }), (r.x0 + r.x1) / 2, 0, r.d / 2);
  fl.rotation.x = -Math.PI / 2;
  // outer walls. back wall z=D: windows over the sales floor and the manager's office; left wall x0: conference + manager windows; right wall x1: kitchen window
  const backWin = [];
  const span = plan.sales;
  const nWin = Math.max(2, Math.floor((span.x1 - span.x0) / 1.9));
  for (let i = 0; i < nWin; i++) {
    const w0 = span.x0 + 0.3 + (i * (span.x1 - span.x0 - 0.6)) / nWin;
    backWin.push([w0, w0 + (span.x1 - span.x0 - 0.6) / nWin - 0.35]);
  }
  const mgr = plan.manager;
  backWin.push([mgr.x0 + 0.5, mgr.x1 - 0.5]);
  wallRun(root, { axis: 'x', fixed: r.d, a: r.x0, b: r.x1, mat: wallMat, windows: backWin, t: 0.16 });
  backWin.forEach(([a, b], i) => windowFill(root, { axis: 'x', fixed: r.d, a, b, drop: i % 2 ? 0.35 : 0.6, inward: -1 }));
  const leftWin = [[plan.conf.z0 + 0.4, plan.conf.z1 - 0.4], [mgr.z0 + 0.4, mgr.z1 - 0.4]];
  wallRun(root, { axis: 'z', fixed: r.x0, a: 0, b: r.d, mat: wallMat, windows: leftWin, t: 0.16 });
  leftWin.forEach(([a, b], i) => windowFill(root, { axis: 'z', fixed: r.x0, a, b, drop: i ? 0.4 : 0.6, inward: 1 }));
  const rightWin = [[plan.kitchen.z0 + 1, plan.kitchen.z1 - 1]];
  wallRun(root, { axis: 'z', fixed: r.x1, a: 0, b: r.d, mat: wallMat, windows: rightWin, t: 0.16 });
  windowFill(root, { axis: 'z', fixed: r.x1, a: rightWin[0][0], b: rightWin[0][1], drop: 0.5, inward: -1 });
  // front wall with the entrance (glass double door, 1.8 m)
  wallRun(root, { axis: 'x', fixed: 0, a: r.x0, b: r.x1, mat: wallMat, gaps: [[-0.9, 0.9]], t: 0.16 });
  glassWall(root, { axis: 'x', fixed: 0.0, a: -0.9, b: 0.9, top: 2.45 });
  box(root, 0.06, 2.45, 0.1, C.alu(), 0, 1.225, 0);
  for (const s of [-1, 1]) box(root, 0.03, 0.5, 0.05, C.steel(), s * 0.12, 1.0, 0.08);

  // interior partitions
  const cf = plan.conf;
  // conference: glass wall facing the floor (x = cf.x1), door gap near the front; solid front and back walls
  const doorZ = [cf.z0 + 0.35, cf.z0 + 1.25];
  glassWall(root, { axis: 'z', fixed: cf.x1, a: cf.z0, b: cf.z1, gap: doorZ, blindSide: -1, drop: 0.6 });
  wallRun(root, { axis: 'x', fixed: cf.z0, a: cf.x0, b: cf.x1, mat: wallMat, t: 0.1 });
  wallRun(root, { axis: 'x', fixed: cf.z1, a: cf.x0, b: cf.x1, mat: wallMat, t: 0.1 });
  // between the conference and the manager's office: closet wall + the left band corridor stays open
  wallRun(root, { axis: 'z', fixed: cf.x1, a: cf.z1, b: mgr.z0, mat: wallMat, t: 0.1, gaps: [] });
  // manager: glass toward the floor (x1) and the entrance side (z0), door in the z0 side facing the floor
  glassWall(root, { axis: 'z', fixed: mgr.x1, a: mgr.z0, b: mgr.z1, blindSide: -1, drop: 0.45 });
  glassWall(root, { axis: 'x', fixed: mgr.z0, a: mgr.x0, b: mgr.x1, gap: [mgr.x1 - 1.5, mgr.x1 - 0.65], blindSide: 1, drop: 0.5 });
  // the open door slab swung into the office
  const dm = new THREE.Group();
  dm.position.set(mgr.x1 - 1.5, 0, -mgr.z0);
  root.add(dm);
  box(dm, 0.85, 2.05, 0.04, C.door(), 0.42, 1.025, 0).parent.rotation.y = 0;
  dm.rotation.y = Math.PI / 2 - 0.15;
  dm.position.z -= 0;
  // kitchen / annex / warehouse: solid walls with doorways toward the floor
  const kit = plan.kitchen, ann = plan.annex, wh = plan.warehouse;
  wallRun(root, { axis: 'z', fixed: kit.x0, a: kit.z0, b: kit.z1, mat: wallMat, t: 0.1, gaps: [[kit.z0 + 1.0, kit.z0 + 2.4]] });
  wallRun(root, { axis: 'x', fixed: kit.z1, a: kit.x0, b: kit.x1, mat: wallMat, t: 0.1 });
  wallRun(root, { axis: 'x', fixed: kit.z0, a: kit.x0, b: kit.x1, mat: wallMat, t: 0.1 });
  wallRun(root, { axis: 'x', fixed: ann.z0, a: ann.x0, b: ann.x1, mat: wallMat, t: 0.1 });
  wallRun(root, { axis: 'z', fixed: ann.x0, a: ann.z0, b: ann.z1, mat: wallMat, t: 0.1, gaps: [[ann.z0 + 0.4, ann.z0 + 1.5]] });
  wallRun(root, { axis: 'x', fixed: ann.z1, a: ann.x0, b: ann.x1, mat: wallMat, t: 0.1 });
  const conc = M('#ffffff', { map: tx.concrete, roughness: 0.9 });
  wallRun(root, { axis: 'z', fixed: wh.x0, a: wh.z0, b: wh.z1, mat: conc, t: 0.1, gaps: [[wh.z0 + 0.5, wh.z0 + 3.4]], unit: 2 });
  wallRun(root, { axis: 'x', fixed: wh.z0, a: wh.x0, b: wh.x1, mat: conc, t: 0.1, unit: 2 });
  // the two outer walls are office greige: face them with concrete inside the warehouse (back wall z = D, right wall x = x1)
  box(root, wh.x1 - wh.x0, H, 0.02, conc, (wh.x0 + wh.x1) / 2, H / 2, r.d - 0.09, 0, 2);
  box(root, 0.02, H, wh.z1 - wh.z0, conc, r.x1 - 0.09, H / 2, (wh.z0 + wh.z1) / 2, 0, 2);


  buildReception(root, plan, ctx);
  buildSalesFloor(root, plan, ctx);
  buildConference(root, plan, ctx);
  buildManager(root, plan, ctx);
  buildKitchen(root, plan, ctx);
  buildAnnex(root, plan);
  buildWarehouse(root, plan, ctx);
  if (plan.managerDesk.bot) ctx.live[plan.managerDesk.bot].sit = { x: plan.managerDesk.seatX, z: plan.managerDesk.seatZ, face: -1 };
  if (plan.receptionDesk.bot) ctx.live[plan.receptionDesk.bot].sit = { x: plan.receptionDesk.seatX, z: plan.receptionDesk.seatZ, face: -1 };
  const panels = buildCeiling(root, plan);

  // area signs on the walls (plain text on plates)
  const sign = (text, x, y, z, yaw) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: T.plate(text, { w: 512, h: 128, bg: '#1d2430', fg: '#f4f2ea', font: '600 62px Inter, sans-serif' }), toneMapped: false }));
    m.position.set(x, y, -z);
    m.rotation.y = yaw;
    root.add(m);
  };
  sign('Conference Room', cf.x1 + 0.1, 2.75, cf.z0 + 1.85, Math.PI / 2);
  sign('Kitchen', kit.x0 - 0.07, 2.7, kit.z0 + 1.7, -Math.PI / 2);
  sign('Annex', ann.x0 - 0.07, 2.7, ann.z0 + 0.95, -Math.PI / 2);
  sign('Warehouse', wh.x0 - 0.07, 2.7, wh.z0 + 1.95, -Math.PI / 2);
  sign('Reception', plan.reception.x + 0.9, 2.7, 0.2, Math.PI);
  // wall art on the long solid walls and a few notices
  pictureOnWall(root, 'teamwork', cf.x1 + 0.08, 1.7, cf.z1 + 0.9, Math.PI / 2, 0.5, 0.7);
  pictureOnWall(root, 'evac', kit.x0 - 0.06, 1.6, kit.z1 - 0.5, -Math.PI / 2, 0.4, 0.55);
  pictureOnWall(root, 'calendar', cf.x1 + 0.08, 1.6, (cf.z1 + mgr.z0) / 2, Math.PI / 2, 0.4, 0.55);
  // file cabinets on the closet wall
  for (let i = 0; i < 3; i++) fileCabinet(root, cf.x1 + 0.35, cf.z1 + 0.5 + i * 0.5 > mgr.z0 - 0.4 ? cf.z1 + 0.3 : cf.z1 + 0.5 + i * 0.5, Math.PI / 2);

  // baked-look layers (SPEC section 5): a soft contact shadow under every chair, desk, table and couch...
  const blobMat = new THREE.MeshBasicMaterial({ map: tx.blob, transparent: true, depthWrite: false, opacity: 0.9 });
  const list = [...BLOBS];
  list.push([cf.x0 + (cf.x1 - cf.x0) / 2, (cf.z0 + cf.z1) / 2, cf.tableL + 0.7, 1.9]);
  for (const [x, z, w, d] of list) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, d * 1.25), blobMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.012, -z);
    root.add(m);
  }
  // ...and a faint pool of light on the floor under every troffer
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.16, toneMapped: false });
  for (const [x, z] of plan.troffers) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), poolMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.016, -z);
    root.add(m);
  }

  const before = stats(root);
  mergeStatic(root);
  ctx.root = root;
  ctx.panels = panels;
  ctx.before = before;
  ctx.after = stats(root);
  // lights: no real-time shadows, no environment map: a hemisphere fill and one directional fill (the whole lighting budget)
  const hemi = new THREE.HemisphereLight('#f6f2ea', '#bdb7a8', 2.0);
  const fill = new THREE.DirectionalLight('#fff8ee', 1.0);
  fill.position.set((r.x0 + r.x1) / 2 + 2.5, 14, -r.d / 2 + 3);
  root.add(hemi, fill);
  return ctx;
}

/** A soft white oval for the light pools. */
let POOL;
function poolTex() {
  if (POOL) return POOL;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,250,235,1)');
  g.addColorStop(0.55, 'rgba(255,250,235,0.35)');
  g.addColorStop(1, 'rgba(255,250,235,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  POOL = new THREE.CanvasTexture(c);
  POOL.colorSpace = THREE.SRGBColorSpace;
  return POOL;
}

/**
 * Fold every static mesh of the set into as few draw calls as possible (SPEC section 5, "merge by material").
 * - Opaque untextured Lambert meshes share ONE vertex-coloured material: each colour is baked into the vertices, so
 *   the 200-odd flat colours of the comps cost one draw call.
 * - Textured meshes merge per texture image; the repeat of each mesh's own texture clone is baked into its UVs.
 * - Plain colour meshes with glass/emissive/double-sided settings merge per setting.
 * Live parts (monitor screens, lamps, desk signs: `userData.live`) and instanced troffers stay separate.
 */
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const doomed = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.live) return;
    const m = o.material;
    const em = m.emissive ? m.emissive.getHex() : 0;
    const plain = m.isMeshLambertMaterial && !m.map && !m.transparent && em === 0 && m.side === THREE.FrontSide;
    const key = plain
      ? 'vertex-colours'
      : `${m.type}:${m.map ? m.map.source.uuid : '-'}:${m.color.getHex()}:${em}:${m.emissiveIntensity}:${m.transparent}:${m.opacity}:${m.side}:${m.depthWrite}:${m.blending}`;
    let grp = groups.get(key);
    if (!grp) groups.set(key, (grp = { plain, mat: m, geoms: [] }));
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (m.map && (m.map.repeat.x !== 1 || m.map.repeat.y !== 1)) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * m.map.repeat.x, uv.getY(i) * m.map.repeat.y);
    }
    if (plain) {
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < g.attributes.position.count; i++) col.set([m.color.r, m.color.g, m.color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    grp.geoms.push(g);
    doomed.push(o);
  });
  for (const o of doomed) {
    o.parent.remove(o);
    o.geometry.dispose();
  }
  for (const grp of groups.values()) {
    const merged = mergeGeometries(grp.geoms, false);
    grp.geoms.forEach((g) => g.dispose());
    if (!merged) continue;
    let mat;
    if (grp.plain) mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    else {
      mat = grp.mat.clone();
      if (mat.map) {
        mat.map = mat.map.clone();
        mat.map.repeat.set(1, 1);
        mat.map.needsUpdate = true;
      }
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = grp.plain ? 'static:colours' : 'static';
    root.add(mesh);
  }
}

/** Triangles, draw calls and textures of a built set (what the budget in SPEC.md section 5 is measured against). */
export function stats(root) {
  let tris = 0, drawCalls = 0, meshes = 0, inst = 0;
  const mats = new Set();
  const tex = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    tris += n * (o.isInstancedMesh ? o.count : 1);
    drawCalls++;
    meshes++;
    if (o.isInstancedMesh) inst++;
    mats.add(o.material.uuid);
    for (const k of ['map', 'emissiveMap']) if (o.material[k]) tex.add(o.material[k].image);
  });
  let texPx = 0;
  tex.forEach((im) => { if (im) texPx += im.width * im.height; });
  return { tris: Math.round(tris), drawCalls, meshes, instanced: inst, materials: mats.size, textures: tex.size, texMB: Math.round((texPx * 4) / 1048576 * 10) / 10 };
}
