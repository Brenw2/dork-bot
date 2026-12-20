// Design's resize rules (docs/design/vr-office-set/SPEC.md section 2), ported from src/check-plan.mjs, plus the
// numbers of the spec's table. web/vr/plan.ts is the reference implementation ported to the page.
import { describe, expect, it } from 'vitest';
import { DESK, planFor } from '../web/vr/plan';

const names = ['chief', 'assistant', 'design', 'homelab', 'mobile', 'schedules', 'systems', ...Array.from({ length: 30 }, (_, i) => `bot${i + 8}`)];
type R = { x0: number; x1: number; z0: number; z1: number };
const inside = (r: R, o: R) => r.x0 >= o.x0 - 1e-9 && r.x1 <= o.x1 + 1e-9 && r.z0 >= o.z0 - 1e-9 && r.z1 <= o.z1 + 1e-9;
const hit = (a: R, b: R) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const deskRect = (d: { x: number; z: number }): R => ({ x0: d.x - DESK.w / 2, x1: d.x + DESK.w / 2, z0: d.z - DESK.d / 2, z1: d.z + DESK.d / 2 });
const within = (x: number, z: number, r: R) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

describe('VR office plan: the room resizes with the bot count (1 to 24 bots)', () => {
  for (let n = 1; n <= 24; n++) {
    it(`keeps every room, desk, pad and aisle clear at ${n} bots`, () => {
      const p = planFor(names.slice(0, n));
      const room: R = p.room;
      const rooms: Record<string, R> = { conf: p.conf, manager: p.manager, kitchen: p.kitchen, annex: p.annex, warehouse: p.warehouse };
      const keys = Object.keys(rooms);
      for (const k of keys) expect(inside(rooms[k], room), `${k} outside the shell`).toBe(true);
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) expect(hit(rooms[keys[i]], rooms[keys[j]]), `${keys[i]} overlaps ${keys[j]}`).toBe(false);
      const aisle: R = { x0: -0.8, x1: 0.8, z0: 0, z1: p.sales.z1 };
      const rects = p.desks.map(deskRect);
      p.desks.forEach((d: any, i: number) => {
        expect(inside(rects[i], p.sales), `${d.bot} desk outside the sales floor`).toBe(true);
        for (const k of keys) expect(hit(rects[i], rooms[k]), `${d.bot} desk inside ${k}`).toBe(false);
        for (let j = i + 1; j < rects.length; j++) expect(hit(rects[i], rects[j])).toBe(false);
        expect(d.pad.z).toBeCloseTo(d.z, 9);
        expect(Math.abs(d.pad.x)).toBeLessThanOrEqual(Math.abs(d.x) + 1e-9);
        expect(d.pad.x > room.x0 && d.pad.x < room.x1).toBe(true);
        expect(Object.values(rooms).some((r) => within(d.pad.x, d.pad.z, r)), `${d.bot} pad inside a room`).toBe(false);
        expect(hit(rects[i], aisle), `${d.bot} desk blocks the entrance aisle`).toBe(false);
        expect(d.sitZ > p.sales.z0 - 0.5 && d.sitZ < p.sales.z1 + 0.5).toBe(true);
      });
      expect(new Set(p.desks.map((d: any) => d.slot)).size).toBe(p.desks.length);
      const rc = p.reception;
      expect(hit({ x0: rc.x - rc.w / 2 + 1e-6, x1: rc.x + rc.w / 2, z0: rc.z - 0.4, z1: rc.z + 1.3 }, aisle), 'reception blocks the entrance aisle').toBe(false);
      // conference table seats everyone up to 18 bots, and fits its room
      const perSide = Math.floor((p.conf.tableL - 0.5) / 0.62 + 0.001);
      if (n <= 18) expect(perSide * 2 + 2).toBeGreaterThanOrEqual(p.n);
      expect(p.conf.tableL).toBeLessThanOrEqual(p.conf.x1 - p.conf.x0 - 2.0);
      // Chief's corner office
      const md = p.managerDesk;
      expect(inside({ x0: md.x - md.w / 2, x1: md.x + md.w / 2, z0: md.z - md.d / 2, z1: md.z + md.d / 2 }, p.manager)).toBe(true);
      expect(within(md.pad.x, md.pad.z, p.manager)).toBe(true);
      expect(within(md.pad.x, md.pad.z, { x0: md.x - md.w / 2, x1: md.x + md.w / 2, z0: md.z - md.d / 2, z1: md.z + md.d / 2 })).toBe(false);
      expect(p.troffers.length).toBeGreaterThan(0);
      expect(p.troffers.every(([x, z]: number[]) => x > room.x0 && x < room.x1 && z > 0 && z < p.room.d)).toBe(true);
    });
  }

  it('matches the spec table for the sizes that Design pinned', () => {
    const size = (n: number) => {
      const p = planFor(names.slice(0, n));
      return [Math.round(p.room.w * 10) / 10, Math.round(p.room.d * 10) / 10, p.pods, p.panels];
    };
    expect(size(1)).toEqual([12.6, 12, 0, 28]);
    expect(size(5)).toEqual([15.8, 12, 2, 34]);
    expect(size(7)).toEqual([16.4, 12.1, 3, 38]);
    expect(size(12)).toEqual([20.8, 12.1, 5, 46]);
    expect(size(16)).toEqual([22.1, 15.7, 7, 68]);
  });
});

describe('VR office plan: seats are per bot and stable', () => {
  const all = names.slice(0, 9);
  const seatOf = (p: any, bot: string) => p.desks.find((d: any) => d.bot === bot)?.seatId;

  it('puts Chief at Michael, the assistant at Pam and Design at Dwight, with no pod desk for the first two', () => {
    const a = planFor(all);
    expect(seatOf(a, 'design')).toBe('dwight');
    expect(a.desks.find((d: any) => d.bot === 'design').slot).toBe(0);
    expect(a.managerDesk).toMatchObject({ bot: 'chief', seatId: 'michael' });
    expect(a.receptionDesk).toMatchObject({ bot: 'assistant', seatId: 'pam' });
    expect(a.desks.some((d: any) => d.bot === 'chief' || d.bot === 'assistant')).toBe(false);
  });

  it('keeps Pam’s seat and pad off the entrance aisle and out of the conference room', () => {
    const a = planFor(all);
    const rd = a.receptionDesk;
    expect(rd.seatX - 0.3).toBeGreaterThan(0.8);
    expect(rd.pad.x - 0.38).toBeGreaterThan(0.8);
    expect(within(rd.pad.x, rd.pad.z, a.conf) || within(rd.seatX, rd.seatZ, a.conf)).toBe(false);
  });

  it('gives each bot its saved seat, and removing a bot moves nobody', () => {
    const seats = { homelab: 'angela', mobile: 'jim', schedules: 'phyllis', systems: 'oscar' };
    const b = planFor(all, { seats });
    for (const [bot, id] of Object.entries(seats)) expect(seatOf(b, bot)).toBe(id);
    const saved = Object.fromEntries(b.desks.map((x: any) => [x.bot, x.seatId]));
    const without = all.filter((x) => x !== 'mobile');
    for (const d of planFor(without, { seats: saved }).desks) expect(d.seatId).toBe(seatOf(b, d.bot));
    expect(seatOf(planFor([...without, 'newbot'], { seats: saved }), 'newbot')).toBe('jim');
  });

  it('never gives Dwight to anyone but Design, and never seats two bots on one desk', () => {
    const e = planFor(all.filter((x) => x !== 'design'), { seats: { mobile: 'dwight' } });
    expect(e.desks.some((x: any) => x.seatId === 'dwight')).toBe(false);
    const f = planFor(all, { seats: { mobile: 'jim', systems: 'jim' } });
    expect(new Set(f.desks.map((x: any) => x.seatId)).size).toBe(f.desks.length);
  });

  it('adds Desk 13, 14... after the set desks, keeps them stable and shrinks when the last desk frees', () => {
    const many = ['chief', 'assistant', 'design', ...Array.from({ length: 14 }, (_, i) => `x${i}`)];
    const g = planFor(many);
    expect(g.desks.some((x: any) => x.seatId === 'desk-13')).toBe(true);
    const saved = Object.fromEntries(g.desks.map((x: any) => [x.bot, x.seatId]));
    for (const x of planFor(many.filter((b) => b !== 'x0'), { seats: saved }).desks) expect(x.seatId).toBe(saved[x.bot]);
    const last = g.desks[g.desks.length - 1].bot;
    expect(planFor(many.filter((b) => b !== last), { seats: saved }).pods).toBeLessThanOrEqual(g.pods);
  });
});
