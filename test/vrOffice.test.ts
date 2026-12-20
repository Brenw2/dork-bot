import { describe, expect, it } from 'vitest';
import { DESKS, DESK_SIZE, FLOOR, PADS, ROOMS, deskFor, deskRect, degrees, overlaps, routeByName, seated, sizeFor, targetAt, unseated, yawToward } from '../web/vr/layout';
import { parseHash } from '../web/vr/session';

describe('VR office: floor plan (Design, LOCKED)', () => {
  it('has one desk for each of the seven real bots, and chief is in the manager office', () => {
    expect(DESKS.map((d) => d.bot).sort()).toEqual(['assistant', 'chief', 'design', 'homelab', 'mobile', 'schedules', 'systems']);
    const chief = deskFor('chief')!;
    const m = ROOMS.manager;
    expect(chief.x).toBeGreaterThan(m.x0);
    expect(chief.x).toBeLessThan(m.x1);
    expect(chief.z).toBeGreaterThan(m.z0);
    expect(chief.z).toBeLessThan(m.z1);
  });

  it('keeps every desk on the floor and no two desks, desks and rooms overlapping', () => {
    for (const d of DESKS) {
      const r = deskRect(d);
      expect(r.x0).toBeGreaterThanOrEqual(FLOOR.x0);
      expect(r.x1).toBeLessThanOrEqual(FLOOR.x1);
      expect(r.z1).toBeLessThanOrEqual(FLOOR.z1);
    }
    for (const [i, a] of DESKS.entries()) {
      for (const b of DESKS.slice(i + 1)) expect(overlaps(deskRect(a), deskRect(b))).toBe(false);
      for (const room of [ROOMS.conference, ROOMS.break, ROOMS.warehouse]) expect(overlaps(deskRect(a), room)).toBe(false);
    }
  });

  it('puts each pod desk pad in the aisle, level with the desk and 0.8 m from its edge, and every pad on the floor and outside every desk', () => {
    const d = deskFor('design')!;
    const pad = PADS.find((p) => p.id === 'desk:design')!;
    expect(pad.z).toBeCloseTo(d.z, 5);
    expect(Math.abs(pad.x - d.x)).toBeCloseTo(DESK_SIZE.w / 2 + 0.8, 5);
    for (const p of PADS) {
      expect(p.x).toBeGreaterThan(FLOOR.x0);
      expect(p.x).toBeLessThan(FLOOR.x1);
      expect(p.z).toBeGreaterThanOrEqual(FLOOR.z0);
      for (const desk of DESKS) expect(overlaps({ x0: p.x - 0.4, x1: p.x + 0.4, z0: p.z - 0.4, z1: p.z + 0.4 }, deskRect(desk))).toBe(false);
    }
    expect(PADS.some((p) => p.id === 'conference')).toBe(true);
  });

  it('keeps chief’s pad inside the glass office and the conference pad inside the conference room', () => {
    const chief = PADS.find((p) => p.id === 'desk:chief')!;
    const m = ROOMS.manager;
    expect(chief.x > m.x0 && chief.x < m.x1 && chief.z > m.z0 && chief.z < m.z1).toBe(true);
    const c = PADS.find((p) => p.id === 'conference')!;
    const r = ROOMS.conference;
    expect(c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1).toBe(true);
  });

  it('seats only bots that exist, and names the ones with no desk', () => {
    expect(seated(['default', 'design', 'chief', 'zed']).map((d) => d.bot)).toEqual(['design', 'chief']);
    expect(unseated(['default', 'design', 'zed'])).toEqual(['zed']);
    expect(deskFor('zed')).toBeNull();
  });

  it('faces you into the office from the entrance', () => {
    expect(yawToward({ x: 0, z: 1 })).toBeCloseTo(0);
    expect(Math.abs(yawToward({ x: 1, z: 0 }))).toBeCloseTo(Math.PI / 2);
  });
});

describe('VR office: who you are talking to', () => {
  const all = DESKS.map((d) => d.bot);
  it('is the desk’s bot when you stand on its pad', () => {
    const p = PADS.find((x) => x.id === 'desk:mobile')!;
    expect(targetAt({ x: p.x + 0.1, z: p.z }, all)).toBe('mobile');
  });
  it('is the nearest bot within 2.5 m, else nobody', () => {
    const near = deskFor('systems')!;
    expect(targetAt({ x: near.seat.x, z: near.seat.z - near.seat.face * 0.5 }, all)).toBe('systems');
    expect(targetAt({ x: 0, z: 0.3 }, all)).toBeNull();
  });
  it('prefers the bot you face', () => {
    expect(targetAt({ x: 0, z: 3 }, all, 'design')).toBe('design');
  });
  it('lets a first-word name override, whole word only', () => {
    const names = { design: 'design', mobile: 'mobile', chief: 'chief' };
    expect(routeByName('Design, where are the comps?', names)).toBe('design');
    expect(routeByName('hey mobile fix it', names)).toBe('mobile');
    expect(routeByName('ask design about it', names)).toBeNull();
    expect(routeByName('designer says hi', names)).toBeNull();
    expect(routeByName('', names)).toBeNull();
  });
});

describe('VR office: sizes in degrees (Design section 9)', () => {
  it('turns an angle into metres and back', () => {
    expect(sizeFor(2.0, 1.69)).toBeCloseTo(0.059, 2);
    expect(degrees(sizeFor(1.6, 8.9), 8.9)).toBeCloseTo(1.6, 1);
  });
  it('keeps the monitor status word (3.3 cm type, SPEC section 2) at 1.6 degrees from the pad, 1.15 m away', () => {
    expect(degrees(0.033, 1.15)).toBeGreaterThanOrEqual(1.6);
  });
  it('keeps desk sign letters (0.2 m, SPEC section 2) readable from every pod desk’s own pad', () => {
    for (const d of DESKS.filter((x) => x.row === 'pod')) {
      const p = PADS.find((x) => x.id === `desk:${d.bot}`)!;
      const dist = Math.hypot(p.x - d.x, p.z - d.z, 2.28 - 1.6);
      expect(degrees(0.2, dist)).toBeGreaterThanOrEqual(1.6);
    }
  });
});

describe('VR office: sign-in link through the relay', () => {
  it('needs only the token when the relay supplies the URLs', () => {
    expect(parseHash(`#rt=${'r'.repeat(20)}`)).toEqual({ rt: 'r'.repeat(20) });
    expect(parseHash('#rt=short')).toBeNull();
  });
});
