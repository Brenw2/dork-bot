// Desktop and the Steam Frame app (the same Electron build): the microphone through getUserMedia and
// MediaRecorder, replies through an Audio element. The level comes from an AnalyserNode.
import type { Recording } from '@/lib/voiceApi';
import type { Mic, Playback } from './voiceAudio.types';

const WANT = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

export function createMic(): Mic {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Float32Array<ArrayBuffer> | null = null;
  let startedAt = 0;

  const release = () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    void ctx?.close().catch(() => undefined);
    ctx = null;
    analyser = null;
    recorder = null;
  };

  return {
    async start() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error("This computer has no microphone Dork Bot can use.");
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (e) {
        const name = (e as { name?: string }).name;
        throw new Error(name === 'NotFoundError' ? 'No microphone found.' : name === 'NotAllowedError' ? 'Microphone access is off for Dork Bot.' : `Couldn't open the microphone: ${(e as Error).message}`);
      }
      const mimeType = WANT.find((m) => MediaRecorder.isTypeSupported(m));
      chunks = [];
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      buf = new Float32Array(analyser.fftSize);
      ctx.createMediaStreamSource(stream).connect(analyser);
      startedAt = Date.now();
      recorder.start(250);
    },
    level() {
      if (!analyser || !buf) return -160;
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      return rms > 0 ? 20 * Math.log10(rms) : -160;
    },
    async stop(): Promise<Recording | null> {
      const r = recorder;
      if (!r) return null;
      const mime = r.mimeType || 'audio/webm';
      const durationMs = Date.now() - startedAt;
      const finished = new Promise<void>((resolve) => {
        r.onstop = () => resolve();
      });
      if (r.state !== 'inactive') r.stop();
      await finished;
      const blob = new Blob(chunks, { type: mime });
      release();
      if (!blob.size) return null;
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error("Couldn't read the recording."));
        fr.readAsDataURL(blob);
      });
      return { dataUrl, mime, durationMs };
    },
    async cancel() {
      const r = recorder;
      if (r) {
        r.ondataavailable = null;
        r.onstop = null;
        if (r.state !== 'inactive') r.stop();
      }
      chunks = [];
      release();
    },
  };
}

/** Plays a reply (a data URL). `onEnd` gets an error message when it couldn't play. */
export function playAudio(dataUrl: string, onEnd: (error?: string) => void): Playback {
  let done = false;
  const audio = new Audio(dataUrl);
  const end = (error?: string) => {
    if (done) return;
    done = true;
    audio.pause();
    audio.removeAttribute('src');
    onEnd(error);
  };
  audio.onended = () => end();
  audio.onerror = () => end('That audio could not be played.');
  audio.play().catch((e: unknown) => end(e instanceof Error ? e.message : 'That audio could not be played.'));
  return { stop: () => end() };
}
