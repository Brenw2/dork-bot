// The VR office's floor plan and the pure rules around it (docs/design/vr-workspace/README.md, LOCKED).
// Design's plan uses x to the right and z away from the entrance; Three.js looks down -z, so `world()` flips z.
// Everything here is plain data and functions (unit-tested in test/vrOffice.test.ts); main.ts draws it.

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
  row: 'front' | 'back' | 'manager';
}

/** One desk for each real bot, and only real bots (Design section 1). Positions are fixed. */
export const DESKS: DeskSlot[] = [
  { bot: 'schedules', x: -2.6, z: 5.2, row: 'front' },
  { bot: 'homelab', x: -0.4, z: 5.2, row: 'front' },
  { bot: 'systems', x: 1.8, z: 5.2, row: 'front' },
  { bot: 'design', x: -1.5, z: 8.4, row: 'back' },
  { bot: 'mobile', x: 0.7, z: 8.4, row: 'back' },
  { bot: 'assistant', x: 2.9, z: 8.4, row: 'back' },
  { bot: 'chief', x: -6.2, z: 10.6, row: 'manager' },
];

export const DESK_SIZE = { w: 1.8, d: 0.8, h: 0.74 };
export const FLOOR: Rect = { x0: -8, x1: 8, z0: 0, z1: 12 };
export const CEILING_H = 3;
export const ROOMS: Record<'manager' | 'conference' | 'break' | 'warehouse' | 'reception', Rect & { sign: string }> = {
  manager: { x0: -8, x1: -4.4, z0: 8.2, z1: 12, sign: 'Manager' },
  conference: { x0: -8, x1: -3.8, z0: 1.4, z1: 5.6, sign: 'Conference' },
  break: { x0: 4.6, x1: 8, z0: 1, z1: 5.4, sign: 'Break room' },
  warehouse: { x0: 4.6, x1: 8, z0: 6.8, z1: 12, sign: 'Warehouse' },
  reception: { x0: 0.5, x1: 2.7, z0: 2.55, z1: 2.85, sign: 'Reception' },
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

/** Pad: a floor ring 1.4 m in front of the desk's front edge, centred on the desk (Design section 3). */
export function deskPad(d: DeskSlot): Pad {
  return { id: `desk:${d.bot}`, x: d.x, z: d.z - DESK_SIZE.d / 2 - 1.4, face: { x: 0, z: 1 }, bot: d.bot, label: `${d.bot}'s desk` };
}

export const PADS: Pad[] = [
  { id: 'entrance', x: 0, z: 0.9, face: { x: 0, z: 1 }, label: 'the entrance' },
  ...DESKS.map(deskPad),
  { id: 'conference', x: -5.9, z: 2.3, face: { x: 0, z: 1 }, label: 'the conference room' },
  { id: 'break', x: 6.3, z: 3.2, face: { x: -1, z: 0 }, label: 'the break room' },
  { id: 'warehouse', x: 6.3, z: 9.4, face: { x: -1, z: 0 }, label: 'the warehouse' },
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
    const dd = dist(at, { x: d.x, z: d.z + 0.6 });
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
  return { x0: d.x - DESK_SIZE.w / 2, x1: d.x + DESK_SIZE.w / 2, z0: d.z - DESK_SIZE.d / 2, z1: d.z + DESK_SIZE.d / 2 };
}

/** Angular size in degrees of something `size` metres tall at `distance` metres (Design section 9). */
export const degrees = (size: number, distance: number) => (2 * Math.atan(size / 2 / distance) * 180) / Math.PI;
/** Metres for an angle at a distance: size = distance x tan(angle). */
export const sizeFor = (angle: number, distance: number) => distance * Math.tan((angle * Math.PI) / 180);
