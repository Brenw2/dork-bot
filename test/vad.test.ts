import { describe, expect, it } from 'vitest';
import { Vad, meterFill, VAD } from '../lib/vad';

/** Feeds `db` every 100 ms from `from` to `to`, returning the first non-listening verdict. */
function run(v: Vad, db: number, from: number, to: number) {
  for (let t = from; t <= to; t += 100) {
    const r = v.push(db, t);
    if (r !== 'listening') return { r, t };
  }
  return { r: 'listening' as const, t: to };
}

describe('Vad: stop after about 1 s of silence', () => {
  it('stops one second after the speech ends', () => {
    const v = new Vad();
    expect(run(v, -20, 0, 1500).r).toBe('listening'); // talking
    const end = run(v, -70, 1600, 5000);
    expect(end.r).toBe('done');
    expect(end.t - 1500).toBeGreaterThanOrEqual(VAD.silenceMs);
    expect(end.t - 1500).toBeLessThanOrEqual(VAD.silenceMs + 100);
  });

  it('a short pause inside a sentence does not stop it', () => {
    const v = new Vad();
    run(v, -20, 0, 1000);
    expect(run(v, -70, 1100, 1800).r).toBe('listening'); // 0.8 s pause
    expect(run(v, -20, 1900, 2500).r).toBe('listening');
    expect(run(v, -70, 2600, 4000).r).toBe('done');
  });

  it('gives up when nobody talks', () => {
    const v = new Vad();
    const r = run(v, -80, 0, 20_000);
    expect(r.r).toBe('nothing');
    expect(r.t).toBeGreaterThanOrEqual(VAD.noSpeechMs);
  });

  it('a click is not speech', () => {
    const v = new Vad();
    v.push(-10, 0);
    expect(run(v, -80, 100, 20_000).r).toBe('nothing');
    expect(v.heardSpeech).toBe(false);
  });

  it('caps one recording at maxMs', () => {
    const v = new Vad({ ...VAD, maxMs: 3000 });
    expect(run(v, -20, 0, 10_000)).toMatchObject({ r: 'done' });
  });
});

describe('meterFill', () => {
  it('maps dBFS to 0..1', () => {
    expect(meterFill(0)).toBe(1);
    expect(meterFill(-30)).toBe(0.5);
    expect(meterFill(-60)).toBe(0);
    expect(meterFill(-160)).toBe(0);
    expect(meterFill(-Infinity)).toBe(0);
    expect(meterFill(5)).toBe(1);
  });
});
