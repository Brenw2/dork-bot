// The office's furniture and rooms as Three.js meshes (docs/design/vr-workspace/README.md, section 1).
// Flat-shaded and evenly lit on purpose: nothing animates in the walls, floor or lights, and it is cheap
// enough for the Frame's GPU. Positions come from layout.ts; z is flipped by world().
import * as THREE from 'three';
import { CEILING_H, DESKS, DESK_SIZE, FLOOR, PADS, ROOMS, world, type DeskSlot, type Pad } from './layout';

export const PAL = { carpet: '#4A453C', wall: '#6a6a72', ceiling: '#55555c', panel: '#c9d4e0', desk: '#8a6a4a', deskDark: '#6d5239', divider: '#7a7a82', trim: '#8B7CF6', chair: '#2f3036', glass: '#9fc6d8', concrete: '#6b6b6b', vinyl: '#8f9aa3', wood: '#7a5c3e' };

const mat = (c: string | number, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: c, ...extra });

export interface CanvasTex {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
}

export function canvasTex(w: number, h: number): CanvasTex {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx: canvas.getContext('2d')!, tex };
}

export const plane = (w: number, h: number, tex: THREE.Texture, transparent = false) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent }));

export interface DeskParts {
  slot: DeskSlot;
  monitor: THREE.Mesh;
  monitorTex: CanvasTex;
  lamp: THREE.Mesh;
  sign: THREE.Mesh;
  signTex: CanvasTex;
  /** Where the bot's sprite stands (world). */
  sprite: THREE.Vector3;
}

export interface Office {
  group: THREE.Group;
  desks: Map<string, DeskParts>;
  padMeshes: { pad: Pad; ring: THREE.Mesh; hit: THREE.Mesh }[];
}

function box(g: THREE.Group, w: number, h: number, d: number, color: string, x: number, y: number, zDesign: number, opts: THREE.MeshBasicMaterialParameters = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  const p = world(x, zDesign);
  m.position.set(p.x, y, p.z);
  g.add(m);
  return m;
}

/** A wall along x or z between two design-plane points, with optional door gaps. */
function wall(g: THREE.Group, a: { x: number; z: number }, b: { x: number; z: number }, h: number, color: string, opts: { glass?: boolean; gaps?: [number, number][] } = {}) {
  const alongX = a.z === b.z;
  const [lo, hi] = alongX ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.z, b.z), Math.max(a.z, b.z)];
  const gaps = [...(opts.gaps ?? [])].sort((p, q) => p[0] - q[0]);
  const spans: [number, number][] = [];
  let cur = lo;
  for (const [g0, g1] of gaps) {
    if (g0 > cur) spans.push([cur, g0]);
    cur = Math.max(cur, g1);
  }
  if (cur < hi) spans.push([cur, hi]);
  const style: THREE.MeshBasicMaterialParameters = opts.glass ? { transparent: true, opacity: 0.18, depthWrite: false } : {};
  for (const [s0, s1] of spans) {
    const len = s1 - s0;
    const mid = (s0 + s1) / 2;
    if (alongX) box(g, len, h, 0.06, opts.glass ? PAL.glass : color, mid, h / 2, a.z, style);
    else box(g, 0.06, h, len, opts.glass ? PAL.glass : color, a.x, h / 2, mid, style);
    if (opts.glass) {
      // a frame top and bottom so glass reads as glass, and a door-post at each gap end
      if (alongX) {
        box(g, len, 0.05, 0.08, '#d8d8de', mid, h, a.z);
        box(g, len, 0.05, 0.08, '#d8d8de', mid, 0.025, a.z);
      } else {
        box(g, 0.08, 0.05, len, '#d8d8de', a.x, h, mid);
        box(g, 0.08, 0.05, len, '#d8d8de', a.x, 0.025, mid);
      }
    }
  }
}

export function signCard(text: string, w = 1.6, h = 0.4, color = '#8B7CF6') {
  const t = canvasTex(640, Math.round((640 * h) / w));
  const { ctx, canvas } = t;
  ctx.fillStyle = '#F4F1E8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = color;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
  ctx.fillStyle = '#16161a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = Math.round(canvas.height * 0.62); // letters 0.25 m on a 0.4 m card (Design: 1.6 degrees at 8.9 m)
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  while (ctx.measureText(text).width > canvas.width - 50 && size > 24) {
    size -= 4;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
  }
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  t.tex.needsUpdate = true;
  return { mesh: plane(w, h, t.tex), tex: t };
}

export function drawSign(t: CanvasTex, text: string, color: string, target: boolean) {
  const { ctx, canvas } = t;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#F4F1E8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = color;
  ctx.lineWidth = target ? 30 : 12; // the target gets a thick accent edge (Design section 4)
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, canvas.width - ctx.lineWidth, canvas.height - ctx.lineWidth);
  ctx.fillStyle = '#16161a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = Math.round(canvas.height * 0.62);
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  while (ctx.measureText(text).width > canvas.width - 60 && size > 24) {
    size -= 4;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
  }
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  t.tex.needsUpdate = true;
}

function buildDesk(g: THREE.Group, d: DeskSlot): DeskParts {
  const { w, d: dd, h } = DESK_SIZE;
  box(g, w, 0.05, dd, PAL.desk, d.x, h - 0.025, d.z);
  box(g, 0.06, h - 0.05, dd - 0.1, PAL.deskDark, d.x - w / 2 + 0.05, (h - 0.05) / 2, d.z);
  box(g, 0.06, h - 0.05, dd - 0.1, PAL.deskDark, d.x + w / 2 - 0.05, (h - 0.05) / 2, d.z);
  box(g, 0.45, 0.02, 0.15, '#333', d.x - 0.35, h + 0.01, d.z - 0.2); // keyboard
  box(g, 0.08, 0.08, 0.08, '#d8d8d8', d.x + 0.6, h + 0.04, d.z - 0.15); // mug
  box(g, 0.3, 0.04, 0.22, '#b8b0a0', d.x + 0.3, h + 0.02, d.z - 0.15); // paper tray
  box(g, 0.45, 0.05, 0.45, PAL.chair, d.x + 0.45, 0.45, d.z + 0.75); // chair seat
  box(g, 0.45, 0.5, 0.05, PAL.chair, d.x + 0.45, 0.7, d.z + 1.0); // chair back
  if (d.row !== 'manager') {
    // cubicle dividers, 1.15 m, at each side
    box(g, 0.04, 1.15, 1.2, PAL.divider, d.x - w / 2 - 0.1, 0.575, d.z + 0.2);
    box(g, 0.04, 1.15, 1.2, PAL.divider, d.x + w / 2 + 0.1, 0.575, d.z + 0.2);
  }

  const mon = canvasTex(640, 400);
  const monitor = plane(0.8, 0.5, mon.tex);
  const mp = world(d.x - 0.35, d.z + 0.1);
  monitor.position.set(mp.x, h + 0.3, mp.z);
  g.add(monitor);
  box(g, 0.06, 0.28, 0.06, '#222', d.x - 0.35, h + 0.14, d.z + 0.15);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), mat('#777'));
  lamp.position.set(mp.x, h + 0.3 + 0.25 + 0.06, mp.z);
  g.add(lamp);

  const sg = signCard(d.bot, 1.4, 0.4);
  const sp = world(d.x, d.z + 0.4);
  const hang = d.row === 'front' ? 1.9 : d.row === 'back' ? 2.45 : 2.2;
  sg.mesh.position.set(sp.x, hang, sp.z);
  g.add(sg.mesh);
  for (const dx of [-0.6, 0.6]) box(g, 0.015, CEILING_H - hang, 0.015, '#aaa', d.x + dx, hang + (CEILING_H - hang) / 2, d.z + 0.4);

  const spr = world(d.x + 0.45, d.z + 0.6);
  return { slot: d, monitor, monitorTex: mon, lamp, sign: sg.mesh, signTex: sg.tex, sprite: new THREE.Vector3(spr.x, 1.05, spr.z) };
}

export function buildOffice(): Office {
  const g = new THREE.Group();
  const { x0, x1, z0, z1 } = FLOOR;
  const W = x1 - x0;
  const D = z1 - z0;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(PAL.carpet));
  floor.rotation.x = -Math.PI / 2;
  const fc = world((x0 + x1) / 2, (z0 + z1) / 2);
  floor.position.set(fc.x, 0, fc.z);
  g.add(floor);
  // carpet tiles: 2 m grid lines, a quiet two-tone
  for (let x = x0 + 2; x < x1; x += 2) box(g, 0.02, 0.003, D, '#444036', x, 0.002, (z0 + z1) / 2);
  for (let z = z0 + 2; z < z1; z += 2) box(g, W, 0.003, 0.02, '#444036', (x0 + x1) / 2, 0.002, z);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(PAL.ceiling));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(fc.x, CEILING_H, fc.z);
  g.add(ceil);
  for (let x = x0 + 2; x < x1; x += 4) for (let z = z0 + 2; z < z1; z += 3) box(g, 1.2, 0.02, 0.6, PAL.panel, x, CEILING_H - 0.012, z); // fluorescent panels

  // outer walls
  wall(g, { x: x0, z: z0 }, { x: x1, z: z0 }, CEILING_H, PAL.wall, { gaps: [[-0.9, 0.9]] }); // entrance wall, door gap
  wall(g, { x: x0, z: z1 }, { x: x1, z: z1 }, CEILING_H, PAL.wall);
  wall(g, { x: x0, z: z0 }, { x: x0, z: z1 }, CEILING_H, PAL.wall);
  wall(g, { x: x1, z: z0 }, { x: x1, z: z1 }, CEILING_H, PAL.wall);

  // manager office (glass, door gap 0.8 m on the aisle side) and conference room (glass)
  const m = ROOMS.manager;
  wall(g, { x: m.x1, z: m.z0 }, { x: m.x1, z: m.z1 }, 2.6, PAL.wall, { glass: true, gaps: [[9.6, 10.4]] });
  wall(g, { x: m.x0, z: m.z0 }, { x: m.x1, z: m.z0 }, 2.6, PAL.wall, { glass: true });
  box(g, m.x1 - m.x0 - 0.6, 0.01, m.z1 - m.z0 - 0.6, '#5b3f3f', (m.x0 + m.x1) / 2, 0.006, (m.z0 + m.z1) / 2); // rug
  const c = ROOMS.conference;
  wall(g, { x: c.x1, z: c.z0 }, { x: c.x1, z: c.z1 }, 2.6, PAL.wall, { glass: true, gaps: [[2.9, 3.7]] });
  wall(g, { x: c.x0, z: c.z0 }, { x: c.x1, z: c.z0 }, 2.6, PAL.wall, { glass: true });
  wall(g, { x: c.x0, z: c.z1 }, { x: c.x1, z: c.z1 }, 2.6, PAL.wall, { glass: true });
  box(g, 3, 0.05, 1.1, PAL.desk, -5.9, 0.72, 4.0); // table
  box(g, 0.1, 0.7, 0.9, PAL.deskDark, -7.2, 0.35, 4.0);
  box(g, 0.1, 0.7, 0.9, PAL.deskDark, -4.6, 0.35, 4.0);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) box(g, 0.42, 0.05, 0.42, PAL.chair, -7.0 + i * 0.7 + 0.1, 0.45, 4.0 + side * 0.95);

  // break room (half wall, doorway) and warehouse (low wall, wide opening)
  const b = ROOMS.break;
  box(g, b.x1 - b.x0, 0.01, b.z1 - b.z0, PAL.vinyl, (b.x0 + b.x1) / 2, 0.006, (b.z0 + b.z1) / 2);
  wall(g, { x: b.x0, z: b.z0 }, { x: b.x0, z: b.z1 }, 1.1, '#807a70', { gaps: [[2.6, 3.8]] });
  wall(g, { x: b.x0, z: b.z1 }, { x: b.x1, z: b.z1 }, 1.1, '#807a70');
  box(g, 2.4, 0.9, 0.6, '#9a9488', 6.5, 0.45, 1.4); // counter
  box(g, 0.25, 0.3, 0.25, '#222', 6.0, 1.05, 1.4); // coffee maker
  box(g, 0.7, 1.7, 0.7, '#cfd2d6', 7.6, 0.85, 1.5); // fridge
  box(g, 1.1, 0.05, 1.1, PAL.wood, 6.6, 0.72, 4.2);
  const w = ROOMS.warehouse;
  box(g, w.x1 - w.x0, 0.01, w.z1 - w.z0, PAL.concrete, (w.x0 + w.x1) / 2, 0.006, (w.z0 + w.z1) / 2);
  wall(g, { x: w.x0, z: w.z0 }, { x: w.x0, z: w.z1 }, 1.1, '#5a5a5a', { gaps: [[8.4, 10.4]] });
  for (const z of [7.4, 8.2, 11.0]) {
    box(g, 2.6, 2.0, 0.5, '#59514a', 7.4, 1.0, z); // pallet rack
    for (let i = 0; i < 3; i++) box(g, 0.5, 0.4, 0.4, '#a98a62', 6.6 + i * 0.7, 0.55 + (i % 2) * 0.9, z);
  }
  box(g, 0.4, 0.45, 0.4, PAL.chair, 6.0, 0.22, 9.4 + 0.8); // stool

  // reception: counter, chair, plant
  box(g, 2.2, 1.05, 0.5, '#9a9488', 1.6, 0.525, 2.7);
  box(g, 0.1, 0.1, 0.1, '#d8d8d8', 2.4, 1.1, 2.7);
  box(g, 0.45, 0.05, 0.45, PAL.chair, 1.6, 0.45, 3.4);
  // plants and a water cooler in the open plan
  for (const [px, pz] of [[-4, 4.4], [4.3, 5], [-3.6, 9.6], [-0.5, 10.5]]) {
    box(g, 0.3, 0.3, 0.3, '#6a4a3a', px, 0.15, pz);
    box(g, 0.45, 0.5, 0.45, '#3f7a4f', px, 0.55, pz);
  }
  box(g, 0.35, 1.0, 0.35, '#b8c8d8', 4.0, 0.5, 6.7);

  // area signs hang at 2.85 m, read from the aisle
  for (const [key, x, z, ry] of [['conference', -5.9, 5.55, 0], ['manager', -6.2, 8.15, 0], ['break', 6.3, 1.1, 0], ['warehouse', 6.3, 6.75, 0], ['reception', 1.6, 2.4, 0]] as const) {
    const s = signCard(ROOMS[key].sign, 1.6, 0.4);
    const p = world(x, z);
    s.mesh.position.set(p.x, 2.85, p.z);
    s.mesh.rotation.y = ry;
    g.add(s.mesh);
  }

  const desks = new Map<string, DeskParts>();
  for (const d of DESKS) desks.set(d.bot, buildDesk(g, d));

  // teleport pads: floor rings, 0.76 m across, with a larger invisible hit disc
  const padMeshes: Office['padMeshes'] = [];
  for (const pad of PADS) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.38, 32), mat(PAL.trim, { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    ring.rotation.x = -Math.PI / 2;
    const p = world(pad.x, pad.z);
    ring.position.set(p.x, 0.02, p.z);
    const hit = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), mat('#000', { visible: false, side: THREE.DoubleSide }));
    ring.add(hit);
    g.add(ring);
    padMeshes.push({ pad, ring, hit });
  }
  return { group: g, desks, padMeshes };
}
