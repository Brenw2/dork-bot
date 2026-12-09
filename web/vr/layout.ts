// The VR office's floor plan and the pure rules around it. Since #99 step 1 the numbers come from Design's resizable
// plan (docs/design/vr-office-set/SPEC.md section 2, ported to plan.ts); the page still builds the seven bots of the
// app today, with the seats Brennan set (Chief at Michael, assistant at Pam, Design at Dwight) and Chief's ruling for
// the rest (mobile Jim, schedules Phyllis, systems Oscar, homelab Angela). Step 3 builds the plan from the live bot
// list and adds the seat picker.
// Design's plan uses x to the right and z away from the entrance; Three.js looks down -z, so `world()` flips z.
// Everything here is plain data and functions (unit-tested in test/vrOffice.test.ts); main.ts draws it.
import { DESK, planFor } from './plan';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface DeskSlot {
  bot: string;
  /** Desk centre, design coordinates. */
  x: number;
  z: number;
  row: 'pod' | 'manager' | 'reception';
  /** Desk size when it is not the standard pod desk (the manager's desk and the reception counter). */
  w?: number;
  d?: number;
  /** The named seat of the set ('michael', 'pam', 'dwight', 'jim'...): where the bot sits, stored per bot. */
  seatId: string;
  /** Where the bot's hip point is (design plane) and which way it faces (+1 away from the entrance, -1 toward it). */
  seat: { x: number; z: number; face: 1 | -1 };
}

/** The bots of the app today, in desk order. The room is built for these seven until step 3 (live bot list). */
export const DEFAULT_BOTS = ['chief', 'assistant', 'design', 'mobile', 'schedules', 'systems', 'homelab'];
/** Chief's ruling for the four bots without a fixed seat (#99 comment, 2026-12-08). Brennan changes them with the seat picker (step 3). */
export const DEFAULT_SEATS: Record<string, string> = { mobile: 'jim', schedules: 'phyllis', systems: 'oscar', homelab: 'angela' };

export const PLAN = planFor(DEFAULT_BOTS, { seats: DEFAULT_SEATS });

export const DESK_SIZE = { w: DESK.w, d: DESK.d, h: DESK.h };
export const FLOOR: Rect = { x0: PLAN.room.x0, x1: PLAN.room.x1, z0: 0, z1: PLAN.room.d };
export const CEILING_H = PLAN.room.h;

/** One desk for each real bot, and only real bots: the pod desks, Chief's corner office and Pam's reception desk. */
export const DESKS: DeskSlot[] = [
  ...PLAN.desks.map((d: any): DeskSlot => ({ bot: d.bot, x: d.x, z: d.z, row: 'pod', seatId: d.seatId, seat: { x: d.sitX, z: d.sitZ, face: d.face } })),
  { bot: PLAN.managerDesk.bot, x: PLAN.managerDesk.x, z: PLAN.managerDesk.z, row: 'manager', w: PLAN.managerDesk.w, d: PLAN.managerDesk.d, seatId: 'michael', seat: { x: PLAN.managerDesk.seatX, z: PLAN.managerDesk.seatZ, face: -1 } },
  { bot: PLAN.receptionDesk.bot, x: PLAN.reception.x, z: PLAN.reception.z + 0.4, row: 'reception', w: PLAN.reception.w, d: 0.7, seatId: 'pam', seat: { x: PLAN.receptionDesk.seatX, z: PLAN.receptionDesk.seatZ, face: -1 } },
];

export const ROOMS: Record<'manager' | 'conference' | 'break' | 'warehouse' | 'reception' | 'annex', Rect & { sign: string }> = {
  manager: { ...PLAN.manager, sign: 'Regional Manager' },
  conference: { x0: PLAN.conf.x0, x1: PLAN.conf.x1, z0: PLAN.conf.z0, z1: PLAN.conf.z1, sign: 'Conference Room' },
  break: { ...PLAN.kitchen, sign: 'Kitchen' },
  annex: { ...PLAN.annex, sign: 'Annex' },
  warehouse: { ...PLAN.warehouse, sign: 'Warehouse' },
  reception: { x0: PLAN.reception.x - PLAN.reception.w / 2, x1: PLAN.reception.x + PLAN.reception.w / 2, z0: PLAN.reception.z - 0.4, z1: PLAN.reception.z + 0.4, sign: 'Reception' },
};

export interface Pad {
  id: string;
  x: number;
  z: number;
  /** Which way you face on arrival, as a design-plane direction (0, 1) = away from the entrance. */
  face: { x: number; z: number };
  /** The bot whose desk this is, if any. */
  bot?: string;
  label: string;
}

const conf = PLAN.conf;
const kit = PLAN.kitchen;
const wh = PLAN.warehouse;
export const PADS: Pad[] = [
  { id: 'entrance', x: 0, z: 0.9, face: { x: 0, z: 1 }, label: 'the entrance' },
  ...PLAN.desks.map((d: any): Pad => ({ id: `desk:${d.bot}`, x: d.pad.x, z: d.pad.z, face: d.pad.face, bot: d.bot, label: `${d.bot}'s desk` })),
  { id: `desk:${PLAN.managerDesk.bot}`, x: PLAN.managerDesk.pad.x, z: PLAN.managerDesk.pad.z, face: PLAN.managerDesk.pad.face, bot: PLAN.managerDesk.bot, label: `${PLAN.managerDesk.bot}'s desk` },
  { id: `desk:${PLAN.receptionDesk.bot}`, x: PLAN.receptionDesk.pad.x, z: PLAN.receptionDesk.pad.z, face: PLAN.receptionDesk.pad.face, bot: PLAN.receptionDesk.bot, label: `${PLAN.receptionDesk.bot}'s desk` },
  // just inside the conference room's door gap, looking into the room
  { id: 'conference', x: conf.x1 - 0.9, z: conf.z0 + 0.8, face: { x: -1, z: 0 }, label: 'the conference room' },
  // the kitchen ('break' since the first lock): by the counter, looking at it
  { id: 'break', x: kit.x1 - 1.3, z: kit.z0 + 3.3, face: { x: 1, z: 0 }, label: 'the kitchen' },
  { id: 'warehouse', x: wh.x0 + 1.4, z: wh.z0 + 2.2, face: { x: 1, z: 0 }, label: 'the warehouse' },
];

/** Where you start: the entrance (z = 0, x = 0), looking into the office. */
export const START = { x: 0, z: 0.3 };

/** Three.js world position for a design-plane point. */
export const world = (x: number, z: number) => ({ x, z: -z });

/** The y-rotation that points the camera rig (which looks down -z at yaw 0) along a design-plane direction. */
export function yawToward(dir: { x: number; z: number }): number {
  return Math.atan2(-dir.x, dir.z);
}

/** The desk slot for a bot, or null when the bot has none (more than 7 bots: Chief rules, Design section 11). */
export function deskFor(bot: string): DeskSlot | null {
  return DESKS.find((d) => d.bot === bot) ?? null;
}

/** Bots on Hermes that get a desk now (only the seven real ones), in desk order. */
export function seated(profiles: string[]): DeskSlot[] {
  const have = new Set(profiles);
  return DESKS.filter((d) => have.has(d.bot));
}

/** Profiles that are on Hermes but have no desk yet. Said out loud in the page, never hidden. */
export function unseated(profiles: string[]): string[] {
  const names = new Set(DESKS.map((d) => d.bot));
  return profiles.filter((p) => !names.has(p) && p !== 'default');
}

export interface Where {
  x: number;
  z: number;
}

const dist = (a: Where, b: Where) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Who a push-to-talk goes to when you did not say a name (Design section 4):
 * standing on a desk's pad = that desk's bot; else the nearest bot within 2.5 m; else nobody.
 * `at` is where you stand (design plane). `facing` bots win over merely near ones when given.
 */
export function targetAt(at: Where, bots: string[], facing: string | null = null): string | null {
  const onPad = PADS.find((p) => p.bot && bots.includes(p.bot) && dist(at, p) < 0.5);
  if (onPad?.bot) return onPad.bot;
  if (facing && bots.includes(facing)) return facing;
  let best: { bot: string; d: number } | null = null;
  for (const d of DESKS) {
    if (!bots.includes(d.bot)) continue;
    const dd = dist(at, d.seat);
    if (dd <= 2.5 && (!best || dd < best.d)) best = { bot: d.bot, d: dd };
  }
  return best?.bot ?? null;
}

/**
 * Saying a bot's name first overrides the target ("design, where are the comps?" or "hey design ...").
 * Case-insensitive, whole word, first word only (after an optional "hey"/"hi"/"ok"), so a name inside a
 * sentence never re-routes. The name stays in the text. `names` maps a spoken name to the bot id.
 */
export function routeByName(text: string, names: Record<string, string>): string | null {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, ' ').split(/\s+/).filter(Boolean);
  let first = words[0];
  if (first && ['hey', 'hi', 'hello', 'ok', 'okay'].includes(first)) first = words[1];
  if (!first) return null;
  for (const [spoken, bot] of Object.entries(names)) if (spoken.toLowerCase() === first) return bot;
  return null;
}

/** True when two rectangles overlap (used to keep furniture out of each other in the tests). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export function deskRect(d: DeskSlot): Rect {
  const w = d.w ?? DESK_SIZE.w;
  const dd = d.d ?? DESK_SIZE.d;
  return { x0: d.x - w / 2, x1: d.x + w / 2, z0: d.z - dd / 2, z1: d.z + dd / 2 };
}

/** Angular size in degrees of something `size` metres tall at `distance` metres (Design section 9). */
export const degrees = (size: number, distance: number) => (2 * Math.atan(size / 2 / distance) * 180) / Math.PI;
/** Metres for an angle at a distance: size = distance x tan(angle). */
export const sizeFor = (angle: number, distance: number) => distance * Math.tan((angle * Math.PI) / 180);
