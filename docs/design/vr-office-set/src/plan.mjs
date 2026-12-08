// The resizable office floor plan (issue #100). Pure data and rules, no browser, no three.js.
// Metres. x right, z away from the entrance (same plane as web/vr/layout.ts). y up. Entrance at x = 0, z = 0.
// Mobile ports this file to web/vr/layout.ts; `node src/plan.mjs` prints the table in SPEC.md.

export const CEILING_H = 3.0;
export const POD_W = 3.2; // one pod cell: two 1.6 m desks, 0.8 m free on each side (neighbouring pods share a 1.6 m aisle)
export const POD_D = 3.6; // two 0.75 m desks face to face, a chair behind each (0.75 m), 0.5 m of passing room
export const DESK = { w: 1.6, d: 0.75, h: 0.74 };
export const SALES_Z0 = 3.9; // the sales floor starts here (reception sits in front of it)
export const CONF_Z0 = 1.2;
export const CONF_D = 4.2;
export const MANAGER = { w: 4.4, d: 4.2 };
export const BAND_GAP = 0.4; // passing room between the outer pods and the side rooms
export const RIGHT_W = 4.0; // kitchen, annex, warehouse width
export const SEAT_PITCH = 0.62; // conference table length per seat along one side
export const TABLE_MAX = 6.0;
export const TABLE_W = 1.2;

/** pods across the sales floor for a number of pods (rows grow after that) */
export const colsFor = (pods) => (pods <= 1 ? 1 : pods <= 4 ? 2 : pods <= 9 ? 3 : 4);

/** pod columns, filled from the centre aisle out, right side first: x of the pod centre */
export function colCentres(cols) {
  // right of the aisle first, then left, then further right, further left
  const out = [];
  let r = 0;
  let l = 0;
  while (out.length < cols) {
    if (out.length % 2 === 0) out.push(POD_W / 2 + POD_W * r++);
    else out.push(-(POD_W / 2 + POD_W * l++));
  }
  return out;
}

// ---- Seats (issue #100, Brennan 2026-12-08). Every bot has a named seat, stored per bot (never a position in a list).
// Fixed: Chief at Michael's desk (the corner glass office), the assistant at Pam's (reception), Design at Dwight's.
export const FIXED_SEATS = { chief: 'michael', assistant: 'pam', design: 'dwight' };
// The set's pod desks in order. Pairs share a pod and face each other (Dwight and Jim first). Seat index = slot.
export const POD_SEATS = ['dwight', 'jim', 'phyllis', 'stanley', 'angela', 'oscar', 'kevin', 'ryan', 'kelly', 'toby', 'creed', 'meredith'];
export const SEAT_NAMES = { michael: 'Michael', pam: 'Pam', dwight: 'Dwight', jim: 'Jim', phyllis: 'Phyllis', stanley: 'Stanley', angela: 'Angela', oscar: 'Oscar', kevin: 'Kevin', ryan: 'Ryan', kelly: 'Kelly', toby: 'Toby', creed: 'Creed', meredith: 'Meredith' };
// Beyond the set: desks in the same style, named "Desk 13", "Desk 14", ...
export const seatId = (slot) => POD_SEATS[slot] ?? `desk-${slot + 1}`;
export const slotOfSeat = (id) => {
  const i = POD_SEATS.indexOf(id);
  if (i >= 0) return i;
  const m = /^desk-(\d+)$/.exec(id || '');
  return m && +m[1] > POD_SEATS.length ? +m[1] - 1 : -1;
};
export const seatName = (id) => SEAT_NAMES[id] ?? `Desk ${String(id).replace('desk-', '')}`;
/** PROPOSED for the other bots, NOT assigned: Brennan picks. Used only in the comps and SPEC; the plan never applies it. */
export const PROPOSED_SEATS = { mobile: 'jim', schedules: 'phyllis', systems: 'oscar', homelab: 'angela' };

/** Number of seats at the conference table for a bot count (everyone in the room, at least 2). */
export const confSeats = (n) => Math.max(2, n);

/** Table length from seats: seats on the two long sides, heads at the ends once the table is long enough. */
export function tableLength(n) {
  const perSide = Math.ceil(confSeats(n) / 2);
  return Math.min(TABLE_MAX, Math.max(2.4, perSide * SEAT_PITCH + 0.5));
}

/**
 * The whole office for a list of bot ids.
 * `seats` (optional) is {botId: seatId}: saved seats, stored per bot (e.g. {mobile: 'jim'}). A bot with no saved seat takes the next free desk.
 * `chief` (default 'chief') sits at Michael's desk in the corner office; 'assistant' sits at Pam's (reception). Neither is in a pod.
 */
export function planFor(bots, { seats = {}, chief = 'chief' } = {}) {
  const hasChief = bots.includes(chief);
  const assistant = bots.includes('assistant') ? 'assistant' : null;
  const desk = bots.filter((b) => b !== chief && b !== assistant && b !== 'default');
  const used = new Set();
  const slotOf = {};
  // Dwight's desk belongs to Design even while Design is away: nobody else takes it
  const reserved = new Set(Object.values(FIXED_SEATS).map(slotOfSeat).filter((s) => s >= 0));
  const claim = (b, s) => { used.add(s); slotOf[b] = s; };
  // 1. fixed seats, 2. the bot's saved seat, 3. the next free desk
  for (const b of desk) { const s = slotOfSeat(FIXED_SEATS[b]); if (s >= 0) claim(b, s); }
  for (const b of desk) {
    if (slotOf[b] != null) continue;
    const s = slotOfSeat(seats[b]);
    if (s >= 0 && !used.has(s) && !reserved.has(s)) claim(b, s);
  }
  for (const b of desk) {
    if (slotOf[b] != null) continue;
    let s = 0;
    while (used.has(s) || reserved.has(s)) s++;
    claim(b, s);
  }
  const top = desk.length ? Math.max(...Object.values(slotOf)) + 1 : 0;
  const pods = Math.ceil(top / 2);
  const cols = colsFor(pods);
  const rows = Math.max(1, Math.ceil(pods / cols));
  const cx = colCentres(cols);
  const leftCols = cx.filter((x) => x < 0).length;
  const rightCols = cols - leftCols;
  const xmin = -leftCols * POD_W;
  const xmax = Math.max(1, rightCols) * POD_W;

  const n = bots.filter((b) => b !== 'default').length;
  const tableL = tableLength(n);
  const confW = Math.max(4.4, tableL + 2.2);
  const leftW = Math.max(confW, MANAGER.w);
  const L1 = xmin - BAND_GAP;
  const L0 = L1 - leftW;
  const R0 = xmax + BAND_GAP;
  const R1 = R0 + RIGHT_W;
  const salesEnd = SALES_Z0 + rows * POD_D;
  const D = Math.max(12, salesEnd + 1.0, CONF_Z0 + CONF_D + 0.8 + MANAGER.d);

  const podList = [];
  for (let p = 0; p < pods; p++) {
    const row = Math.floor(p / cols);
    const col = p % cols;
    podList.push({ index: p, row, col, x: cx[col], z: SALES_Z0 + POD_D / 2 + row * POD_D });
  }
  // Desks. Seat 0 is the near desk (its bot sits on the -z side and faces +z), seat 1 the far desk (faces -z).
  const gap = 0.06;
  const desks = desk
    .map((bot) => {
      const s = slotOf[bot];
      const pod = podList[Math.floor(s / 2)];
      const seat = s % 2;
      const dz = (DESK.d + gap) / 2;
      const z = pod.z + (seat === 0 ? -dz : dz);
      const face = seat === 0 ? 1 : -1; // +1 = looking away from the entrance
      const side = pod.x > 0 ? -1 : 1; // pads stand in the aisle that faces the centre aisle (middle column: right)
      const padX = pod.x + side * (DESK.w / 2 + 0.8);
      return {
        bot,
        slot: s,
        seatId: seatId(s),
        pod: pod.index,
        seat,
        x: pod.x,
        z,
        face,
        // bot sits at the desk's outer long edge, 0.28 m from it (chair tucked in)
        sitX: pod.x,
        sitZ: z - face * (DESK.d / 2 + 0.28),
        // monitor on the aisle-side corner, turned 40 degrees toward the aisle
        monitor: { x: pod.x + side * 0.45, z: z + face * 0.0, yaw: side * 40 },
        pad: { x: padX, z, face: { x: -side, z: 0 } },
      };
    })
    .sort((a, b) => a.slot - b.slot);

  const manager = { x0: L0, x1: L0 + MANAGER.w, z0: D - MANAGER.d, z1: D };
  const mdx = manager.x0 + 2.4;
  const mdz = manager.z1 - 1.35;
  const managerDesk = { bot: hasChief ? chief : null, seatId: 'michael', x: mdx, z: mdz, w: 1.9, d: 0.9, seatX: mdx, seatZ: mdz + 0.78, face: -1, pad: { x: manager.x1 - 1.1, z: manager.z0 + 1.0, face: { x: 0, z: 1 } } };
  const conf = { x0: L0, x1: L0 + confW, z0: CONF_Z0, z1: CONF_Z0 + CONF_D, tableL, seats: confSeats(n) };
  const kitchen = { x0: R0, x1: R1, z0: 1.0, z1: 5.0 };
  const annex = { x0: R0, x1: R1, z0: 5.4, z1: 7.4 };
  const warehouse = { x0: R0, x1: R1, z0: 7.8, z1: D };
  const rackBays = Math.max(2, Math.floor((D - 7.8 - 0.6) / 1.1));
  const troffers = [];
  for (let x = L0 + 1.2; x < R1 - 0.6; x += 2.4) for (let z = 1.2; z < D - 0.6; z += 1.8) if (!(x > warehouse.x0 && z > warehouse.z0)) troffers.push([x, z]);
  return {
    n,
    hasChief,
    pods,
    cols,
    rows,
    room: { x0: L0, x1: R1, z0: 0, z1: D, w: R1 - L0, d: D, h: CEILING_H },
    sales: { x0: xmin, x1: xmax, z0: SALES_Z0, z1: salesEnd },
    pods_: podList,
    desks,
    manager,
    managerDesk,
    conf,
    kitchen,
    annex,
    warehouse,
    rackBays,
    reception: { x: 1.9, z: 2.6, w: 2.2, d: 0.7 },
    // Pam's desk: the bot sits behind the counter facing the door; the pad is on the visitor side
    receptionDesk: { bot: assistant, seatId: 'pam', seatX: 2.0, seatZ: 3.6, face: -1, pad: { x: 2.1, z: 1.5, face: { x: 0, z: 1 } } },
    emptySeats: pods * 2 - desk.length,
    // troffers: 1.2 x 0.6 m on a 2.4 x 1.8 m grid, none over the warehouse (exposed ceiling there)
    troffers,
    panels: troffers.length,
  };
}

/** Floor area in square metres of the shell (what the carpet, ceiling and light budget scale with). */
export const areaOf = (p) => p.room.w * p.room.d;

// ---- table for SPEC.md
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const names = ['chief', 'assistant', 'design', 'homelab', 'mobile', 'schedules', 'systems', 'b8', 'b9', 'b10', 'b11', 'b12', 'b13', 'b14', 'b15', 'b16', 'b17', 'b18', 'b19', 'b20'];
  console.log('bots | desk bots | pods (cols x rows) | empty seats | room W x D (m) | area | table | conf room W | panels');
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 20]) {
    const p = planFor(names.slice(0, n));
    console.log(
      `${n} | ${p.desks.length} | ${p.pods} (${p.cols} x ${p.rows}) | ${p.emptySeats} | ${p.room.w.toFixed(1)} x ${p.room.d.toFixed(1)} | ${areaOf(p).toFixed(0)} m2 | ${p.conf.tableL.toFixed(1)} m, ${p.conf.seats} seats | ${(p.conf.x1 - p.conf.x0).toFixed(1)} | ${p.panels}`
    );
  }
}
