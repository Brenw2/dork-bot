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

// seats: fixed, per bot, stable, next free desk
{
  const all = names.slice(0, 9);
  const a = planFor(all);
  const seatOf = (p, bot) => p.desks.find((d) => d.bot === bot)?.seatId;
  must(seatOf(a, 'design') === 'dwight' && a.desks.find((d) => d.bot === 'design').slot === 0, 'design is not at Dwight');
  must(a.managerDesk.bot === 'chief' && a.managerDesk.seatId === 'michael', 'chief is not at Michael');
  must(a.receptionDesk.bot === 'assistant' && a.receptionDesk.seatId === 'pam', 'assistant is not at Pam');
  must(!a.desks.some((d) => d.bot === 'chief' || d.bot === 'assistant'), 'chief or assistant also has a pod desk');
  // Pam's chair and pad stay clear of the entrance aisle and outside every room
  const rd = a.receptionDesk;
  must(rd.seatX - 0.3 > 0.8 && rd.pad.x - 0.38 > 0.8, 'Pam seat or pad blocks the entrance aisle');
  const taken = (b) => a.conf.x0 < b.x && b.x < a.conf.x1 && a.conf.z0 < b.z && b.z < a.conf.z1;
  must(!taken({ x: rd.pad.x, z: rd.pad.z }) && !taken({ x: rd.seatX, z: rd.seatZ }), 'Pam seat or pad inside the conference room');
  // saved seats are per bot; removing a bot moves nobody; a new bot takes the next free desk
  const seats = { homelab: 'angela', mobile: 'jim', schedules: 'phyllis', systems: 'oscar' };
  const b = planFor(all, { seats });
  Object.entries(seats).forEach(([bot, id]) => must(seatOf(b, bot) === id, `${bot} is not at ${id}`));
  const without = all.filter((x) => x !== 'mobile');
  const saved = Object.fromEntries(b.desks.map((x) => [x.bot, x.seatId])); // seats are saved after the first load
  const c = planFor(without, { seats: saved });
  c.desks.forEach((d) => must(d.seatId === seatOf(b, d.bot), `${d.bot} moved when mobile was removed`));
  const d2 = planFor([...without, 'newbot'], { seats: saved });
  must(seatOf(d2, 'newbot') === 'jim', 'a new bot does not take the next free desk (Jim, the lowest free)');
  // nobody else can take Dwight, even when Design is away or a saved seat says so
  const e = planFor(all.filter((x) => x !== 'design'), { seats: { mobile: 'dwight' } });
  must(!e.desks.some((x) => x.seatId === 'dwight'), 'Dwight desk taken by another bot');
  // two bots saved on one desk: the first keeps it, the second takes the next free one
  const f = planFor(all, { seats: { mobile: 'jim', systems: 'jim' } });
  must(new Set(f.desks.map((x) => x.seatId)).size === f.desks.length, 'two bots share a desk');
  // more bots than set desks: extra desks are named Desk 13, 14, ... and stay stable
  const many = ['chief', 'assistant', 'design', ...Array.from({ length: 14 }, (_, i) => `x${i}`)];
  const g = planFor(many);
  must(g.desks.some((x) => x.seatId === 'desk-13'), 'no extra desk after the set desks');
  const g2 = planFor(many.filter((x) => x !== 'x0'), { seats: Object.fromEntries(g.desks.map((x) => [x.bot, x.seatId])) });
  g2.desks.forEach((x) => must(x.seatId === g.desks.find((y) => y.bot === x.bot).seatId, `${x.bot} moved`));
  const last = g.desks[g.desks.length - 1].bot;
  const shrunk = planFor(many.filter((x) => x !== last), { seats: Object.fromEntries(g.desks.map((x) => [x.bot, x.seatId])) });
  must(shrunk.pods <= g.pods, 'room did not shrink when the last desk freed');
}
console.log(fail ? `${fail} checks failed` : 'plan checks: all passed for 1 to 24 bots');
process.exit(fail ? 1 : 0);
