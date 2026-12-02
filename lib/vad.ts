// Simple voice-activity detection for hands-free mode: fed the microphone level (dBFS, 0 = loudest, about
// -160 = silence) a few times a second, it says when to stop recording. Plain TypeScript, unit-tested.

export interface VadOptions {
  /** Louder than this counts as speech. */
  speechDb: number;
  /** Quiet for this long after speech: the person has finished. */
  silenceMs: number;
  /** Speech shorter than this is a cough or a click, not a sentence. */
  minSpeechMs: number;
  /** Nobody started talking within this long: give up on this recording. */
  noSpeechMs: number;
  /** Hard cap on one recording. */
  maxMs: number;
}

export const VAD: VadOptions = { speechDb: -42, silenceMs: 1000, minSpeechMs: 250, noSpeechMs: 12_000, maxMs: 60_000 };

export type VadVerdict = 'listening' | 'done' | 'nothing';

export class Vad {
  private startedAt: number | null = null;
  private speechFrom: number | null = null;
  private lastLoud = 0;
  private spoke = false;

  constructor(private readonly o: VadOptions = VAD) {}

  /** One level reading at `now` (ms). 'done': stop and send it. 'nothing': stop, there was no speech. */
  push(db: number, now: number): VadVerdict {
    if (this.startedAt === null) this.startedAt = now;
    if (db > this.o.speechDb) {
      if (this.speechFrom === null) this.speechFrom = now;
      this.lastLoud = now;
      if (!this.spoke && now - this.speechFrom >= this.o.minSpeechMs) this.spoke = true;
    } else if (!this.spoke && this.speechFrom !== null && now - this.lastLoud > this.o.silenceMs) {
      this.speechFrom = null; // a blip that never became speech
    }
    if (this.spoke && now - this.lastLoud >= this.o.silenceMs) return 'done';
    if (now - this.startedAt >= this.o.maxMs) return this.spoke ? 'done' : 'nothing';
    if (!this.spoke && now - this.startedAt >= this.o.noSpeechMs) return 'nothing';
    return 'listening';
  }

  get heardSpeech(): boolean {
    return this.spoke;
  }
}

/** The 0..1 height of a level meter for a dBFS reading (-60 and below is flat). */
export function meterFill(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db + 60) / 60));
}
