#!/usr/bin/env node
// node src/check-plan.mjs : checks the resize rules for 1..24 bots (no overlaps, everything inside the shell, doors and aisles clear).
import { planFor, DESK, POD_W, POD_D } from './plan.mjs';

const names = ['chief', 'assistant', 'design', 'homelab', 'mobile', 'schedules', 'systems', ...Array.from({ length: 30 }, (_, i) => `bot${i + 8}`)];
const inside = (r, R) => r.x0 >= R.x0 - 1e-9 && r.x1 <= R.x1 + 1e-9 && r.z0 >= R.z0 - 1e-9 && r.z1 <= R.z1 + 1e-9;
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const deskRect = (d) => ({ x0: d.x - DESK.w / 2, x1: d.x + DESK.w / 2, z0: d.z - DESK.d / 2, z1: d.z + DESK.d / 2 });
let fail = 0;
const must = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };

for (let n = 1; n <= 24; n++) {
  const p = planFor(names.slice(0, n));
  const R = p.room;
  const rooms = { conf: p.conf, manager: p.manager, kitchen: p.kitchen, annex: p.annex, warehouse: p.warehouse };
  for (const [k, r] of Object.entries(rooms)) must(inside(r, R), `N=${n} ${k} outside the shell`);
  const keys = Object.keys(rooms);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) must(!hit(rooms[keys[i]], rooms[keys[j]]), `N=${n} ${keys[i]} overlaps ${keys[j]}`);
  const rects = p.desks.map(deskRect);
  p.desks.forEach((d, i) => {
    must(inside(rects[i], p.sales), `N=${n} ${d.bot} desk outside the sales floor`);
    for (const [k, r] of Object.entries(rooms)) must(!hit(rects[i], r), `N=${n} ${d.bot} desk inside ${k}`);
    for (let j = i + 1; j < rects.length; j++) must(!hit(rects[i], rects[j]), `N=${n} desks ${d.bot} and ${p.desks[j].bot} overlap`);
    must(Math.abs(d.pad.z - d.z) < 1e-9, `N=${n} ${d.bot} pad not level with the desk`);
    must(Math.abs(d.pad.x) <= Math.abs(d.x) + 1e-9, `N=${n} ${d.bot} pad is not on the aisle that faces the centre line`);
    must(d.pad.x > R.x0 && d.pad.x < R.x1, `N=${n} ${d.bot} pad outside`);
    must(!Object.values(rooms).some((r) => d.pad.x > r.x0 && d.pad.x < r.x1 && d.pad.z > r.z0 && d.pad.z < r.z1), `N=${n} ${d.bot} pad inside a room`);
  });
  // entrance aisle: nothing in x -0.8..0.8 for z 0..sales end
  const aisle = { x0: -0.8, x1: 0.8, z0: 0, z1: p.sales.z1 };
  rects.forEach((r, i) => must(!hit(r, aisle), `N=${n} ${p.desks[i].bot} desk blocks the entrance aisle`));
  must(!hit({ x0: p.reception.x - p.reception.w / 2 + 1e-6, x1: p.reception.x + p.reception.w / 2, z0: p.reception.z - 0.4, z1: p.reception.z + 1.3 }, aisle), `N=${n} reception blocks the entrance aisle`);
  // seats: one bot per slot, no two bots share a seat, pod cells hold their desks
  const slots = new Set(p.desks.map((d) => d.slot));
  must(slots.size === p.desks.length, `N=${n} duplicate slots`);
  p.desks.forEach((d) => {
    const pod = p.pods_[d.pod];
    must(Math.abs(d.x - pod.x) < 1e-9 && Math.abs(d.z - pod.z) <= (DESK.d + 0.06) / 2 + 1e-9, `N=${n} ${d.bot} desk not in its pod`);
    must(d.sitZ > p.sales.z0 - 0.5 && d.sitZ < p.sales.z1 + 0.5, `N=${n} ${d.bot} seat outside the floor`);
  });
  // conference seats: seats per side * 2 + 2 heads >= bots at the table for N <= 18
  const perSide = Math.floor((p.conf.tableL - 0.5) / 0.62 + 0.001);
  if (n <= 18) must(perSide * 2 + 2 >= p.n, `N=${n} conference table has ${perSide * 2 + 2} seats for ${p.n}`);
  must(p.conf.tableL <= p.conf.x1 - p.conf.x0 - 2.0, `N=${n} table too long for its room`);
  {
    const md = p.managerDesk;
    const dr = { x0: md.x - md.w / 2, x1: md.x + md.w / 2, z0: md.z - md.d / 2, z1: md.z + md.d / 2 };
    must(inside(dr, p.manager), `N=${n} manager desk outside the office`);
    must(md.seatZ > p.manager.z0 && md.seatZ < p.manager.z1, `N=${n} manager seat outside the office`);
    must(md.pad.x > p.manager.x0 && md.pad.x < p.manager.x1 && md.pad.z > p.manager.z0 && md.pad.z < p.manager.z1, `N=${n} manager pad outside the office`);
    must(!(md.pad.x > dr.x0 && md.pad.x < dr.x1 && md.pad.z > dr.z0 && md.pad.z < dr.z1), `N=${n} manager pad on the desk`);
  }
  must(p.troffers.length > 0 && p.troffers.every(([x, z]) => x > p.room.x0 && x < p.room.x1 && z > 0 && z < p.room.d), `N=${n} troffers outside the shell`);
}

// stable slots: removing a bot never moves the others; a new bot takes the lowest free slot
{
  const a = planFor(names.slice(0, 9));
  const slots = Object.fromEntries(a.desks.map((d) => [d.bot, d.slot]));
  const without = names.slice(0, 9).filter((b) => b !== 'design');
  const b = planFor(without, { slots });
  b.desks.forEach((d) => must(d.slot === slots[d.bot], `slot of ${d.bot} moved`));
  const c = planFor([...without, 'newbot'], { slots });
  must(c.desks.find((d) => d.bot === 'newbot').slot === slots.design, 'a new bot does not take the freed slot');
  // trailing slots empty shrinks the room
  const last = a.desks[a.desks.length - 1].bot;
  const shrunk = planFor(names.slice(0, 9).filter((x) => x !== last), { slots });
  must(shrunk.pods <= a.pods, 'room did not shrink when the last slot freed');
}
console.log(fail ? `${fail} checks failed` : 'plan checks: all passed for 1 to 24 bots');
process.exit(fail ? 1 : 0);
