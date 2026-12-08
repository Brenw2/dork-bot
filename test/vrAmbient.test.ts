import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DESKS, ROOMS } from '../web/vr/layout';
import {
  DEFAULT_ON, DEFAULT_VOLUME, DUCK_LEVEL, EVERY, MUFFLED_HZ, OPEN_HZ, PANEL, PANEL_BUTTONS, SPOTS,
  clampVolume, cutoffFor, duckGain, glassRoomAt, masterGain, nextDelay, panelHit, parsePrefs, stepVolume,
} from '../web/vr/ambient';

describe('VR ambient: defaults and the saved choice', () => {
  it('is OFF (and at 20 %) until the reader turns it on', () => {
    expect(parsePrefs(null)).toEqual({ on: false, volume: DEFAULT_VOLUME });
    expect(DEFAULT_ON).toBe(false);
    expect(DEFAULT_VOLUME).toBe(0.2);
    expect(parsePrefs('not json')).toEqual({ on: false, volume: 0.2 });
    expect(parsePrefs('{"on":true,"volume":0.5}')).toEqual({ on: true, volume: 0.5 });
    expect(parsePrefs('{"on":false,"volume":0.5}')).toEqual({ on: false, volume: 0.5 });
  });
  it('clamps the volume to 0..1 and ignores junk', () => {
    expect(clampVolume(3)).toBe(1);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(NaN)).toBe(DEFAULT_VOLUME);
    expect(parsePrefs('{"on":true,"volume":9}').volume).toBe(1);
  });
  it('steps by 10 % without float drift', () => {
    expect(stepVolume(0.2, 1)).toBe(0.3);
    expect(stepVolume(0.3, 1)).toBe(0.4);
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(1, 1)).toBe(1);
  });
  it('off means silence, whatever the slider says', () => {
    expect(masterGain({ on: false, volume: 0.8 })).toBe(0);
    expect(masterGain({ on: true, volume: 0.2 })).toBe(0.2);
  });
});

describe('VR ambient: ducking under voice', () => {
  it('ducks while any reason is active and comes back when all are gone', () => {
    expect(duckGain([])).toBe(1);
    expect(duckGain(['voice'])).toBe(DUCK_LEVEL);
    expect(duckGain(new Set(['voice', 'talk']))).toBe(DUCK_LEVEL);
    expect(DUCK_LEVEL).toBeLessThan(0.5);
  });
});

describe('VR ambient: glass rooms muffle', () => {
  const mid = (r: { x0: number; x1: number; z0: number; z1: number }) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
  it('is muffled inside the manager office and the conference room only', () => {
    expect(glassRoomAt(mid(ROOMS.manager))).toBe('manager');
    expect(glassRoomAt(mid(ROOMS.conference))).toBe('conference');
    expect(cutoffFor(mid(ROOMS.manager))).toBe(MUFFLED_HZ);
    for (const r of [ROOMS.break, ROOMS.warehouse]) expect(cutoffFor(mid(r))).toBe(OPEN_HZ);
    expect(cutoffFor({ x: 0, z: 0.3 })).toBe(OPEN_HZ); // the entrance
    expect(cutoffFor({ x: 0, z: 7 })).toBe(OPEN_HZ); // open plan
  });
  it('muffles to a clearly lower cutoff than open air', () => {
    expect(MUFFLED_HZ).toBeLessThan(1000);
    expect(OPEN_HZ).toBeGreaterThan(10000);
  });
});

describe('VR ambient: where sounds come from', () => {
  it('has a keyboard spot at every desk and the rest inside the floor', () => {
    expect(SPOTS.desks).toHaveLength(DESKS.length);
    for (const [i, s] of SPOTS.desks.entries()) expect([s.x, s.z]).toEqual([DESKS[i].x, DESKS[i].z]);
    for (const s of [SPOTS.reception, SPOTS.coffee, SPOTS.fridge, SPOTS.printer, SPOTS.murmur]) {
      expect(s.x).toBeGreaterThan(-8);
      expect(s.x).toBeLessThan(8);
      expect(s.z).toBeGreaterThan(0);
      expect(s.z).toBeLessThan(12);
    }
  });
  it('puts the break-room sounds in the break room and the murmur in the open plan', () => {
    for (const s of [SPOTS.coffee, SPOTS.fridge]) {
      expect(s.x).toBeGreaterThan(ROOMS.break.x0);
      expect(s.z).toBeGreaterThan(ROOMS.break.z0);
      expect(s.z).toBeLessThan(ROOMS.break.z1);
    }
    expect(glassRoomAt(SPOTS.murmur)).toBeNull();
  });
});

describe('VR ambient: no whoosh', () => {
  const src = readFileSync(path.join(__dirname, '../web/vr/ambient.ts'), 'utf8');
  it('has no always-on bed (rumble, air, hum, noise murmur): only separate events', () => {
    expect(src).not.toMatch(/function beds|beds\(\)/);
    // nothing loops: no `loop = true` anywhere (the old fan/wind was a looping noise buffer)
    expect(src).not.toMatch(/\.loop\s*=\s*true|s\.loop\s*=\s*loop/);
  });
  it('makes the murmur, the printer and the keys as events', () => {
    expect(Object.keys(EVERY)).toEqual(expect.arrayContaining(['keys', 'chair', 'phone', 'printer', 'cup', 'murmur']));
  });
});

describe('VR ambient: random events', () => {
  it('waits inside the range for any random number', () => {
    for (const [name, range] of Object.entries(EVERY)) {
      expect(range[0], name).toBeLessThan(range[1]);
      expect(nextDelay(() => 0, range)).toBe(range[0]);
      expect(nextDelay(() => 1, range)).toBeLessThan(range[1]);
      expect(nextDelay(() => 0.5, range)).toBeCloseTo((range[0] + range[1]) / 2, 5);
    }
  });
  it('keeps the loud rare events rare and the keyboards frequent', () => {
    expect(EVERY.phone[0]).toBeGreaterThan(30);
    expect(EVERY.printer[0]).toBeGreaterThan(30);
    expect(EVERY.keys[1]).toBeLessThan(10);
  });
});

describe('VR ambient: the panel in the room', () => {
  it('has three buttons that fit the panel, do not overlap, and are tall enough', () => {
    const bs = Object.values(PANEL_BUTTONS);
    for (const b of bs) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(PANEL.w);
      expect(b.y + b.h).toBeLessThanOrEqual(PANEL.h);
      // panel is 0.3 m tall on 256 px; at 1.1 m a button must be well over the 3.6 degree floor
      const metres = (b.h / PANEL.h) * 0.3;
      expect((2 * Math.atan(metres / 2 / 1.1) * 180) / Math.PI).toBeGreaterThan(3.6);
      expect(b.w).toBeGreaterThanOrEqual(44);
    }
    for (const [i, a] of bs.entries()) {
      for (const b of bs.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x).toBe(true);
    }
  });
  it('keeps a gap between neighbouring buttons so a shaking ray does not hit two', () => {
    const { toggle, down, up } = PANEL_BUTTONS;
    const gapPx = down.x - (toggle.x + toggle.w);
    expect((gapPx / PANEL.w) * 0.9).toBeGreaterThan(0.01);
    expect(up.x - (down.x + down.w)).toBeGreaterThan(0);
  });
  it('maps a point to the right button, and nothing outside', () => {
    const c = (k: keyof typeof PANEL_BUTTONS) => [PANEL_BUTTONS[k].x + PANEL_BUTTONS[k].w / 2, PANEL_BUTTONS[k].y + PANEL_BUTTONS[k].h / 2] as const;
    expect(panelHit(...c('toggle'))).toBe('toggle');
    expect(panelHit(...c('down'))).toBe('down');
    expect(panelHit(...c('up'))).toBe('up');
    expect(panelHit(500, 128)).toBeNull(); // the percentage readout
    expect(panelHit(0, 0)).toBeNull();
  });
});
