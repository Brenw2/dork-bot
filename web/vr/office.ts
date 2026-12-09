// The office the page shows: Design's faithful office set (set.ts, built from the plan in layout.ts) plus the teleport
// pads. #99 step 1: the set (rooms, materials, lighting, props) at the spec's budget. The bots are still the old pixel
// sprites until step 2 (3D characters), and the room is still built for the seven bots of the app until step 3.
import * as THREE from 'three';
import { DESKS, PADS, PLAN, world, type DeskSlot, type Pad } from './layout';
import { buildSet } from './set';

export const PAL = { trim: '#8B7CF6' };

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

export interface SetStats {
  tris: number;
  drawCalls: number;
  meshes: number;
  instanced: number;
  materials: number;
  textures: number;
  texMB: number;
}

export interface DeskParts {
  slot: DeskSlot;
  monitorTex: CanvasTex;
  lamp: THREE.Mesh;
  sign: THREE.Mesh;
  signTex: CanvasTex;
  /** Where the bot's sprite stands (world). Step 2 replaces the sprite with a seated 3D character at the same seat. */
  sprite: THREE.Vector3;
}

export interface Office {
  group: THREE.Group;
  desks: Map<string, DeskParts>;
  padMeshes: { pad: Pad; ring: THREE.Mesh; hit: THREE.Mesh }[];
  /** Triangles, draw calls and textures before and after the static merge (Design's budget, SPEC section 5). */
  stats: { before: SetStats; after: SetStats };
}

/** The desk sign for a bot: the name, 0.2 m letters, with a thick accent edge when the bot is the talk target (Design section 4). */
export function drawSign(t: CanvasTex, text: string, color: string, target: boolean) {
  const { ctx, canvas } = t;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#20252B';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = color;
  ctx.lineWidth = target ? 30 : 12;
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, canvas.width - ctx.lineWidth, canvas.height - ctx.lineWidth);
  ctx.fillStyle = '#F4F2EA';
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

/** Seated bot's centre, world: the plane's bottom edge rests on the chair seat. */
const SPRITE_Y = 0.46 + 0.5;

export interface LiveParts {
  monitorTex?: CanvasTex;
  lamp?: THREE.Mesh;
  signTex?: CanvasTex;
  sign?: THREE.Mesh;
  sit?: { x: number; z: number; face: number };
}

/** What set.ts (untyped, like Design's reference) hands back. */
interface SetResult {
  root: THREE.Group;
  live: Record<string, LiveParts>;
  before: SetStats;
  after: SetStats;
}

export function buildOffice(): Office {
  const set = buildSet(PLAN) as unknown as SetResult;
  const group = new THREE.Group();
  group.add(set.root);

  const desks = new Map<string, DeskParts>();
  for (const d of DESKS) {
    const live = set.live[d.bot];
    if (!live?.monitorTex || !live.signTex || !live.lamp || !live.sign) continue;
    const p = world(d.seat.x, d.seat.z);
    desks.set(d.bot, { slot: d, monitorTex: live.monitorTex, lamp: live.lamp, sign: live.sign, signTex: live.signTex, sprite: new THREE.Vector3(p.x, SPRITE_Y, p.z) });
  }

  // teleport pads: floor rings, 0.76 m across, with a larger invisible hit disc
  const padMeshes: Office['padMeshes'] = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.trim, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
  const hitMat = new THREE.MeshBasicMaterial({ color: '#000', visible: false, side: THREE.DoubleSide });
  for (const pad of PADS) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.38, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    const p = world(pad.x, pad.z);
    ring.position.set(p.x, 0.02, p.z);
    const hit = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), hitMat);
    ring.add(hit);
    group.add(ring);
    padMeshes.push({ pad, ring, hit });
  }
  return { group, desks, padMeshes, stats: { before: set.before, after: set.after } };
}
