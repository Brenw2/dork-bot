// Phone: microphone and speaker through expo-audio. Recordings are AAC (.m4a), which Hermes's transcribe
// route accepts; replies come back as audio files, so they're written to the cache to play.
import { AudioModule, RecordingPresets, createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { splitDataUrl, toDataUrl, type Recording } from '@/lib/voiceApi';
import type { Mic, Playback } from './voiceAudio.types';

const EXT: Record<string, string> = { 'audio/wav': 'wav', 'audio/wave': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/flac': 'flac' };

export function createMic(): Mic {
  let rec: InstanceType<typeof AudioModule.AudioRecorder> | null = null;
  const discard = (uri: string | null | undefined) => {
    try {
      if (uri) new File(uri).delete();
    } catch {
      // the system cleans the cache anyway
    }
  };
  return {
    async start() {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) throw new Error('Microphone access is off. Turn it on for Dork Bot in Settings.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      rec = new AudioModule.AudioRecorder({ ...RecordingPresets.LOW_QUALITY, isMeteringEnabled: true });
      await rec.prepareToRecordAsync();
      rec.record();
    },
    level() {
      return rec?.getStatus().metering ?? -160;
    },
    async stop(): Promise<Recording | null> {
      const r = rec;
      rec = null;
      if (!r) return null;
      const durationMs = r.getStatus().durationMillis;
      await r.stop();
      const uri = r.uri;
      try {
        if (!uri) return null;
        const base64 = await new File(uri).base64();
        return base64 ? { dataUrl: toDataUrl('audio/m4a', base64), mime: 'audio/m4a', durationMs } : null;
      } finally {
        discard(uri);
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      }
    },
    async cancel() {
      const r = rec;
      rec = null;
      if (!r) return;
      try {
        await r.stop();
      } catch {
        // already stopped
      }
      discard(r.uri);
    },
  };
}

/** Plays a reply (a data URL). `onEnd` gets an error message when it couldn't play. */
export function playAudio(dataUrl: string, onEnd: (error?: string) => void): Playback {
  let done = false;
  let player: ReturnType<typeof createAudioPlayer> | null = null;
  let file: File | null = null;
  const end = (error?: string) => {
    if (done) return;
    done = true;
    try {
      player?.pause();
      player?.remove();
    } catch {
      // gone already
    }
    try {
      file?.delete();
    } catch {
      // cache
    }
    onEnd(error);
  };
  void (async () => {
    const parts = splitDataUrl(dataUrl);
    if (!parts) return end('That audio could not be played.');
    file = new File(Paths.cache, `voice-reply-${Date.now()}.${EXT[parts.mime] ?? 'wav'}`);
    file.create({ overwrite: true });
    await file.write(parts.base64, { encoding: 'base64' });
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (done) return end();
    player = createAudioPlayer({ uri: file.uri });
    player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) end();
    });
    player.play();
  })().catch((e: unknown) => end(e instanceof Error ? e.message : 'That audio could not be played.'));
  return { stop: () => end() };
}
