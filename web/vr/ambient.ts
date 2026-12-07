// Ambient office noise for the VR office (issue #95). Everything is made in the page with WebAudio: no audio
// files, no licensing, works offline. Quiet by default (20 %), ducks under voice, muffled inside the glass rooms.
// The top half is plain data and rules (unit-tested in test/vrAmbient.test.ts, no browser needed);
// `createAmbient` at the bottom builds the audio graph and only touches AudioContext when started.
import { DESKS, ROOMS, world, type Rect } from './layout';

// ---- rules (pure)
export const DEFAULT_VOLUME = 0.2;
export const VOLUME_STEP = 0.1;
export const DUCK_LEVEL = 0.2; // while a bot speaks or you talk: ambience at 20 % of itself (-14 dB)
export const OPEN_HZ = 18000;
export const MUFFLED_HZ = 600; // inside the glass manager office or conference room

export interface Prefs {
  on: boolean;
  volume: number;
}

export const clampVolume = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, Math.round(v * 100) / 100)) : DEFAULT_VOLUME);
export const stepVolume = (v: number, dir: 1 | -1) => clampVolume(Math.round((v + dir * VOLUME_STEP) * 100) / 100);

/** Saved choice from localStorage: on at 20 % unless the reader changed it. Bad data falls back to the defaults. */
export function parsePrefs(raw: string | null): Prefs {
  try {
    const p = JSON.parse(raw ?? 'null') as Partial<Prefs> | null;
    return { on: typeof p?.on === 'boolean' ? p.on : true, volume: typeof p?.volume === 'number' ? clampVolume(p.volume) : DEFAULT_VOLUME };
  } catch {
    return { on: true, volume: DEFAULT_VOLUME };
  }
}

const inside = (r: Rect, at: { x: number; z: number }) => at.x > r.x0 && at.x < r.x1 && at.z > r.z0 && at.z < r.z1;
/** Which glass room you stand in (design plane), if any. */
export const glassRoomAt = (at: { x: number; z: number }): 'manager' | 'conference' | null =>
  inside(ROOMS.manager, at) ? 'manager' : inside(ROOMS.conference, at) ? 'conference' : null;
export const cutoffFor = (at: { x: number; z: number }) => (glassRoomAt(at) ? MUFFLED_HZ : OPEN_HZ);

/** Ducked while any reason is active (a bot's voice playing, you holding to talk). */
export const duckGain = (reasons: Iterable<string>) => ([...reasons].length ? DUCK_LEVEL : 1);
/** The master level: the slider value when on, silence when off. */
export const masterGain = (p: Prefs) => (p.on ? p.volume : 0);

/** A random wait in seconds, between lo and hi. `rng` returns [0, 1). */
export const nextDelay = (rng: () => number, [lo, hi]: readonly [number, number]) => lo + (hi - lo) * Math.min(0.999999, Math.max(0, rng()));

export interface Spot {
  x: number;
  y: number;
  z: number; // design plane x/z, height y
}
/** Where each sound comes from (design plane). Desks from the floor plan; the rest from Design's set (office.ts). */
export const SPOTS = {
  desks: DESKS.map((d): Spot => ({ x: d.x, y: 0.9, z: d.z })),
  reception: { x: 1.6, y: 1.1, z: 2.7 } as Spot, // the reception phone
  coffee: { x: 6.0, y: 1.1, z: 1.4 } as Spot, // break room counter, next to the coffee maker
  fridge: { x: 7.6, y: 0.9, z: 1.5 } as Spot,
  printer: { x: 4.8, y: 1.0, z: 7.6 } as Spot, // at the warehouse doorway (the plan has no printer; a sound only)
  murmur: { x: 0, y: 1.5, z: 7 } as Spot, // the middle of the open plan
};

/** How often each random event happens, in seconds [min, max] between events. */
export const EVERY = {
  keys: [1.2, 4.5],
  chair: [18, 55],
  phone: [55, 140],
  printer: [80, 220],
  cup: [35, 110],
} as const;

// ---- the control panel drawn in the room (hit-tested by the pointer / controller ray)
export const PANEL = { w: 768, h: 256 };
export type PanelButton = 'toggle' | 'down' | 'up';
/** Canvas pixels. Every button is 176 px tall of 256: 0.17 m on the 0.3 m panel, about 9 degrees at 1.1 m (floor is 3.6). */
export const PANEL_BUTTONS: Record<PanelButton, { x: number; y: number; w: number; h: number }> = {
  toggle: { x: 16, y: 40, w: 280, h: 176 },
  down: { x: 316, y: 40, w: 140, h: 176 },
  up: { x: 612, y: 40, w: 140, h: 176 },
};
export function panelHit(x: number, y: number): PanelButton | null {
  for (const [k, b] of Object.entries(PANEL_BUTTONS) as [PanelButton, (typeof PANEL_BUTTONS)[PanelButton]][]) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return k;
  }
  return null;
}

// ---- the audio graph
export interface Ambient {
  /** Call from a user gesture (click, key, trigger). Safe to call many times. */
  start(): void;
  prefs(): Prefs;
  setOn(on: boolean): void;
  setVolume(v: number): void;
  /** `why` is e.g. 'voice' or 'talk'. */
  duck(why: string, on: boolean): void;
  /** Every frame: where you stand (design plane) and which way you face (world direction). */
  update(at: { x: number; z: number }, head: { x: number; y: number; z: number }, forward: { x: number; y: number; z: number }): void;
  /** For the tests and the status line: what the graph is doing. */
  info(): { running: boolean; ducked: boolean; cutoff: number; gain: number };
  onChange(fn: (p: Prefs) => void): void;
}

const STORE = 'dorkbot.vr.ambient';

export function createAmbient(rng: () => number = Math.random): Ambient {
  let prefs = parsePrefs(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORE));
  const reasons = new Set<string>();
  const listeners: ((p: Prefs) => void)[] = [];
  let ctx: AudioContext | null = null;
  let master: GainNode;
  let duckNode: GainNode;
  let room: BiquadFilterNode;
  let noise: AudioBuffer;
  let running = false;
  let cutoff = OPEN_HZ;
  let ducked = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(prefs));
    } catch {
      // private mode: not saved
    }
    for (const fn of listeners) fn(prefs);
  };
  const t = () => ctx!.currentTime;

  // brown-ish noise, 3 s, loops
  function makeNoise(c: AudioContext) {
    const len = c.sampleRate * 3;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = rng() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }
  const noiseSrc = (loop = true) => {
    const s = ctx!.createBufferSource();
    s.buffer = noise;
    s.loop = loop;
    return s;
  };
  // a source at a place: inverse distance, so a far-off phone is quiet, a near keyboard is clear
  function panner(s: Spot, refDistance = 1.5): PannerNode {
    const p = ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.rolloffFactor = 1.2;
    const w = world(s.x, s.z);
    p.positionX.value = w.x;
    p.positionY.value = s.y;
    p.positionZ.value = w.z;
    p.connect(room);
    return p;
  }
  const env = (g: GainNode, at: number, peak: number, attack: number, hold: number, release: number) => {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.setValueAtTime(peak, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  };

  // ---- beds that never stop
  function beds() {
    const c = ctx!;
    // HVAC: low rumble + air
    const rumble = noiseSrc();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const rg = c.createGain();
    rg.gain.value = 0.45;
    rumble.connect(lp).connect(rg).connect(room);
    rumble.start();
    const air = noiseSrc();
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.4;
    const ag = c.createGain();
    ag.gain.value = 0.035;
    air.connect(bp).connect(ag).connect(room);
    air.start(rng() * 2);
    // fluorescent hum: mains 120 Hz and a little 240
    for (const [hz, g] of [[120, 0.02], [240, 0.008], [360, 0.003]] as const) {
      const o = c.createOscillator();
      o.frequency.value = hz;
      const og = c.createGain();
      og.gain.value = g;
      o.connect(og).connect(room);
      o.start();
    }
    // murmur: noise through two voice-band filters, the level wandering at about syllable rate, from the open plan
    const m = noiseSrc();
    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 520;
    f1.Q.value = 2.2;
    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1500;
    f2.Q.value = 2.5;
    const mix = c.createGain();
    mix.gain.value = 0.9;
    const wob = c.createGain();
    wob.gain.value = 0.5;
    for (const [rate, depth] of [[3.1, 0.25], [0.37, 0.2]] as const) {
      const lfo = c.createOscillator();
      lfo.frequency.value = rate;
      const lg = c.createGain();
      lg.gain.value = depth;
      lfo.connect(lg).connect(wob.gain);
      lfo.start();
    }
    const mp = panner(SPOTS.murmur, 3);
    m.connect(f1).connect(mix);
    m.connect(f2).connect(mix);
    mix.connect(wob).connect(mp);
    m.start(rng() * 2);
    // fridge in the break room
    const fo = c.createOscillator();
    fo.type = 'sawtooth';
    fo.frequency.value = 50;
    const flp = c.createBiquadFilter();
    flp.type = 'lowpass';
    flp.frequency.value = 160;
    const fg = c.createGain();
    fg.gain.value = 0.06;
    fo.connect(flp).connect(fg).connect(panner(SPOTS.fridge, 1.2));
    fo.start();
  }

  // ---- one-off sounds
  function click(at: number, out: AudioNode) {
    const c = ctx!;
    const s = noiseSrc(false);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2200 + rng() * 1800;
    f.Q.value = 1.5;
    const g = c.createGain();
    env(g, at, 0.5 + rng() * 0.4, 0.002, 0.004, 0.025);
    s.connect(f).connect(g).connect(out);
    s.start(at, rng() * 2, 0.06);
  }
  function keys() {
    const spot = SPOTS.desks[Math.floor(rng() * SPOTS.desks.length)];
    const out = panner(spot, 1.2);
    let at = t();
    const n = 2 + Math.floor(rng() * 9);
    for (let i = 0; i < n; i++) {
      click(at, out);
      at += 0.05 + rng() * 0.15;
    }
  }
  function chair() {
    const c = ctx!;
    const spot = SPOTS.desks[Math.floor(rng() * SPOTS.desks.length)];
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const a = t();
    const f0 = 260 + rng() * 140;
    o.frequency.setValueAtTime(f0, a);
    o.frequency.linearRampToValueAtTime(f0 * (rng() > 0.5 ? 1.5 : 0.7), a + 0.4);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 6;
    const g = c.createGain();
    env(g, a, 0.07, 0.08, 0.15, 0.2);
    o.connect(bp).connect(g).connect(panner({ ...spot, y: 0.5 }, 1.2));
    o.start(a);
    o.stop(a + 0.6);
  }
  function phone() {
    const c = ctx!;
    const out = panner(SPOTS.reception, 2);
    const a = t();
    for (let ring = 0; ring < 2 + Math.floor(rng() * 3); ring++) {
      const start = a + ring * 2.2;
      for (const hz of [440, 480]) {
        const o = c.createOscillator();
        o.frequency.value = hz;
        const g = c.createGain();
        env(g, start, 0.05, 0.02, 0.8, 0.05);
        o.connect(g).connect(out);
        o.start(start);
        o.stop(start + 1);
      }
    }
  }
  function printer() {
    const c = ctx!;
    const out = panner(SPOTS.printer, 2);
    const a = t();
    const dur = 3 + rng() * 3;
    const s = noiseSrc();
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.value = 0;
    // the paper feeding: a chop at about 14 Hz under a swell
    const chop = c.createOscillator();
    chop.type = 'square';
    chop.frequency.value = 14;
    const cg = c.createGain();
    cg.gain.value = 0.03;
    chop.connect(cg).connect(g.gain);
    env(g, a, 0.07, 0.4, dur, 0.4);
    s.connect(bp).connect(g).connect(out);
    s.start(a);
    chop.start(a);
    s.stop(a + dur + 1);
    chop.stop(a + dur + 1);
  }
  function cup() {
    const c = ctx!;
    const out = panner(SPOTS.coffee, 1.5);
    const a = t();
    for (const [hz, dt] of [[2350, 0], [3140, 0.01], [2350, 0.22]] as const) {
      const o = c.createOscillator();
      o.frequency.value = hz * (0.97 + rng() * 0.06);
      const g = c.createGain();
      env(g, a + dt, 0.07, 0.002, 0, 0.18);
      o.connect(g).connect(out);
      o.start(a + dt);
      o.stop(a + dt + 0.3);
    }
  }

  const EVENTS: [keyof typeof EVERY, () => void][] = [
    ['keys', keys],
    ['chair', chair],
    ['phone', phone],
    ['printer', printer],
    ['cup', cup],
  ];
  function schedule(name: keyof typeof EVERY, fn: () => void, first: boolean) {
    // the first one comes sooner so the office is alive right away
    const wait = nextDelay(rng, EVERY[name]) * (first ? 0.4 : 1);
    const id = setTimeout(() => {
      timers.delete(id);
      if (!running || !ctx) return;
      if (ctx.state === 'running') fn();
      schedule(name, fn, false);
    }, wait * 1000);
    timers.add(id);
  }
  function startEvents() {
    for (const [name, fn] of EVENTS) schedule(name, fn, true);
  }
  function stopEvents() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function apply() {
    if (!ctx) return;
    const level = masterGain(prefs);
    master.gain.setTargetAtTime(level, t(), 0.08);
    ducked = reasons.size > 0;
    duckNode.gain.setTargetAtTime(duckGain(reasons), t(), ducked ? 0.12 : 0.7); // quick down, slow back up
    if (level > 0 && !running) {
      running = true;
      void ctx.resume();
      startEvents();
    } else if (level === 0 && running) {
      running = false;
      stopEvents();
      // let the fade finish, then stop the clock (nothing plays while off)
      setTimeout(() => !running && void ctx?.suspend(), 400);
    }
  }

  return {
    start() {
      if (ctx) {
        if (prefs.on) apply();
        return;
      }
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      ctx = new C();
      noise = makeNoise(ctx);
      master = ctx.createGain();
      master.gain.value = 0;
      duckNode = ctx.createGain();
      room = ctx.createBiquadFilter();
      room.type = 'lowpass';
      room.frequency.value = OPEN_HZ;
      room.Q.value = 0.5;
      room.connect(duckNode).connect(master).connect(ctx.destination);
      beds();
      apply();
    },
    prefs: () => prefs,
    setOn(on) {
      prefs = { ...prefs, on };
      save();
      if (on && !ctx) return; // starts at the next gesture (start() is called from every one)
      apply();
    },
    setVolume(v) {
      prefs = { ...prefs, volume: clampVolume(v) };
      save();
      apply();
    },
    duck(why, on) {
      if (on) reasons.add(why);
      else reasons.delete(why);
      apply();
    },
    update(at, head, fwd) {
      if (!ctx) return;
      const want = cutoffFor(at);
      if (want !== cutoff) {
        cutoff = want;
        room.frequency.setTargetAtTime(want, t(), 0.12);
      }
      const l = ctx.listener;
      const a = t();
      l.positionX.setValueAtTime(head.x, a);
      l.positionY.setValueAtTime(head.y, a);
      l.positionZ.setValueAtTime(head.z, a);
      l.forwardX.setValueAtTime(fwd.x, a);
      l.forwardY.setValueAtTime(fwd.y, a);
      l.forwardZ.setValueAtTime(fwd.z, a);
      l.upX.setValueAtTime(0, a);
      l.upY.setValueAtTime(1, a);
      l.upZ.setValueAtTime(0, a);
    },
    info: () => ({ running, ducked, cutoff, gain: master ? master.gain.value : 0 }),
    onChange: (fn) => void listeners.push(fn),
  };
}
