// What the voice code needs from a platform: a microphone and a speaker. The phone (voiceAudio.ts) uses
// expo-audio; the desktop and the Frame (voiceAudio.web.ts) use getUserMedia and an Audio element.
import type { Recording } from '@/lib/voiceApi';

export interface Mic {
  /** Asks for the microphone if needed, then starts recording. Throws a plain-English message. */
  start(): Promise<void>;
  /** The level right now, dBFS (0 = loudest, about -160 = silence). */
  level(): number;
  /** Stops and returns the recording (null when nothing was recorded). */
  stop(): Promise<Recording | null>;
  /** Stops and throws the recording away. */
  cancel(): Promise<void>;
}

export interface Playback {
  /** Stops now; `onEnd` is called once. */
  stop(): void;
}
