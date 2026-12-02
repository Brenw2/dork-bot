import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { loadManager } from '@/components/manager';
import { createMic, playAudio } from '@/components/voiceAudio';
import type { Mic, Playback } from '@/components/voiceAudio.types';
import { speakableText } from '@/lib/speech';
import { Vad, meterFill } from '@/lib/vad';
import { initialVoice, isTalkKey, MIN_HOLD_MS, voiceProblem, voiceReducer, type VoiceState } from '@/lib/voice';
import { VoiceApi } from '@/lib/voiceApi';

const WAIT_MS = 180_000; // a voice turn's reply that never shows up: stop waiting for it

export interface VoiceControls {
  state: VoiceState;
  /** 0..1 microphone level while listening, for the meter. */
  level: number;
  /** A short nudge ("Hold the mic and talk"), cleared by itself. */
  hint: string | null;
  /** Voice can be used (a connection to Hermes). */
  enabled: boolean;
  holdStart(): void;
  holdEnd(): void;
  /** Tap: stops the voice if it's talking, else turns spoken replies on or off. */
  speakerPress(): void;
  handsFreePress(): void;
  /** Call with each finished reply (null: it ended without text, so there is nothing to speak). */
  replyDone(text: string | null): void;
  /** Call when a message goes out by typing: the voice stops. */
  bargeIn(): void;
  /** Clears the error line. */
  dismiss(): void;
}

/**
 * Voice chat for one open chat: hold the mic to talk (Hermes turns it into text on b-lab, and `onText` sends it as a
 * normal message), spoken replies (a per-chat switch), hands-free (listen again after each spoken reply, stopping on
 * about a second of silence). All speech is local on b-lab: it refuses to run when the bot's speech settings point at
 * a cloud voice (lib/voice.ts voiceProblem). On the desktop and the Frame, hold Space (composer not focused) to talk.
 */
export function useVoice({ bot, enabled, onText }: { bot: string; enabled: boolean; onText: (text: string) => void }): VoiceControls {
  // Layout tests (scripts/layout-voice.mjs) show a state without a microphone: the page sets __DORK_TEST_VOICE__ to a
  // partial VoiceState, and the hardware stays off.
  const test = (globalThis as { __DORK_TEST_VOICE__?: Partial<VoiceState> }).__DORK_TEST_VOICE__;
  const [state, dispatch] = useReducer(voiceReducer, initialVoice, (s) => ({ ...s, ...test }));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [level, setLevel] = useState(test?.phase === 'listening' ? 0.6 : 0);
  const [hint, setHint] = useState<string | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const apiRef = useRef<VoiceApi | null>(null);
  const localOk = useRef<boolean | null>(null);
  const mic = useRef<Mic | null>(null);
  const starting = useRef(false);
  const release = useRef(false); // let go before the microphone was open
  const holdAt = useRef(0);
  const held = useRef(false);
  const meter = useRef<ReturnType<typeof setInterval> | null>(null);
  const play = useRef<Playback | null>(null);
  const token = useRef(0); // bumped to drop a reply's audio that is still being made
  const fetching = useRef(false); // a reply is being turned into speech

  const getApi = useCallback(async (): Promise<VoiceApi> => {
    if (apiRef.current) return apiRef.current;
    const manager = await loadManager();
    if (!manager) throw new Error('Sign in to Hermes first (Add a bot).');
    apiRef.current = new VoiceApi((path, method, body) => manager.api(path, method, body));
    return apiRef.current;
  }, []);

  const fail = useCallback((message: string) => dispatch({ type: 'fail', message }), []);

  /** Free and local only: checks the bot's own speech settings once. */
  const ensureLocal = useCallback(async (): Promise<boolean> => {
    if (localOk.current !== null) return localOk.current;
    try {
      const problem = voiceProblem(await (await getApi()).config(bot));
      localOk.current = problem === null;
      if (problem) fail(problem);
    } catch (e) {
      fail((e as Error).message);
      return false; // not cached: try again next time
    }
    return localOk.current;
  }, [bot, fail, getApi]);

  const stopMeter = useCallback(() => {
    if (meter.current) clearInterval(meter.current);
    meter.current = null;
    setLevel(0);
  }, []);

  const dropMic = useCallback(() => {
    const m = mic.current;
    mic.current = null;
    stopMeter();
    if (m) void m.cancel().catch(() => undefined);
  }, [stopMeter]);

  /** Sends what the microphone heard. */
  const finishListening = useCallback(async () => {
    const m = mic.current;
    if (!m) return;
    mic.current = null;
    stopMeter();
    dispatch({ type: 'stopListening' });
    try {
      const rec = await m.stop();
      if (!rec) return void dispatch({ type: 'transcribed', text: '' });
      const text = await (await getApi()).transcribe(bot, rec);
      dispatch({ type: 'transcribed', text });
      if (text) onTextRef.current(text);
    } catch (e) {
      fail((e as Error).message);
    }
  }, [bot, fail, getApi, stopMeter]);

  /** Opens the microphone (the phase is already 'listening'). Hands-free stops by itself on silence. */
  const beginListening = useCallback(async () => {
    if (starting.current || mic.current) return;
    starting.current = true;
    release.current = false;
    try {
      if (!(await ensureLocal())) return;
      const m = createMic();
      await m.start();
      if (stateRef.current.phase !== 'listening') return void (await m.cancel());
      mic.current = m;
      const auto = stateRef.current.handsFree && !held.current;
      const vad = new Vad();
      const started = Date.now();
      let last = 0;
      meter.current = setInterval(() => {
        const db = m.level();
        const fill = Math.round(meterFill(db) * 10) / 10;
        if (fill !== last) setLevel((last = fill));
        if (!auto || mic.current !== m) return;
        const verdict = vad.push(db, Date.now() - started);
        if (verdict === 'done') void finishListening();
        else if (verdict === 'nothing') {
          // Nobody spoke: start a fresh recording instead of sending silence.
          dropMic();
          if (stateRef.current.phase === 'listening') setTimeout(() => void beginListening(), 50);
        }
      }, 100);
      if (release.current) void finishOrCancel();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      starting.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureLocal, fail, finishListening, dropMic]);

  const finishOrCancel = useCallback(async () => {
    if (Date.now() - holdAt.current < MIN_HOLD_MS) {
      dropMic();
      dispatch({ type: 'cancel' });
      setHint('Hold the mic and talk, then let go.');
    } else await finishListening();
  }, [dropMic, finishListening]);

  // The phase drives the hardware: listening opens the microphone; leaving it closes it.
  useEffect(() => {
    if (test) return;
    if (state.phase === 'listening') void beginListening();
    else if (mic.current) dropMic();
    if (state.phase !== 'speaking' && play.current) {
      const p = play.current;
      play.current = null;
      p.stop();
    }
  }, [state.phase, beginListening, dropMic]);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 2500);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(
    () => () => {
      token.current++;
      fetching.current = false;
      dropMic();
      play.current?.stop();
      play.current = null;
    },
    [dropMic],
  );

  const holdStart = useCallback(() => {
    if (!enabled || stateRef.current.handsFree) return;
    const p = stateRef.current.phase;
    if (p !== 'idle' && p !== 'speaking') return;
    token.current++;
    fetching.current = false;
    held.current = true;
    holdAt.current = Date.now();
    dispatch({ type: 'listen' });
  }, [enabled]);

  const holdEnd = useCallback(() => {
    if (!held.current) return;
    held.current = false;
    if (stateRef.current.phase !== 'listening') return;
    if (!mic.current) release.current = true; // still opening: decide when it's open
    else void finishOrCancel();
  }, [finishOrCancel]);

  const speakerPress = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'speaking') {
      token.current++;
      fetching.current = false;
      dispatch({ type: 'barge' });
      return;
    }
    if (!s.speaker) void ensureLocal().then((ok) => ok && dispatch({ type: 'toggleSpeaker' }));
    else dispatch({ type: 'toggleSpeaker' });
  }, [ensureLocal]);

  const handsFreePress = useCallback(() => {
    if (!enabled) return;
    if (stateRef.current.handsFree) return void dispatch({ type: 'toggleHandsFree' });
    token.current++;
    fetching.current = false;
    void ensureLocal().then((ok) => ok && dispatch({ type: 'toggleHandsFree' }));
  }, [enabled, ensureLocal]);

  const replyDone = useCallback(
    (text: string | null) => {
      if (fetching.current) return; // this turn's reply is already being turned into speech
      const s = stateRef.current;
      if (!s.speaker && !s.handsFree) return dispatch({ type: 'replyDone', speak: false });
      const clean = text ? speakableText(text) : '';
      if (!clean) return dispatch({ type: 'replyDone', speak: false });
      const mine = ++token.current;
      fetching.current = true;
      void (async () => {
        try {
          const speech = await (await getApi()).speak(bot, clean);
          if (mine !== token.current) return; // a new message or a tap came first
          dispatch({ type: 'replyDone', speak: true });
          play.current = playAudio(speech.dataUrl, (error) => {
            play.current = null;
            if (error) fail(error);
            else dispatch({ type: 'spoken' });
          });
        } catch (e) {
          if (mine === token.current) fail((e as Error).message);
        } finally {
          if (mine === token.current) fetching.current = false;
        }
      })();
    },
    [bot, fail, getApi],
  );

  // A voice turn whose reply never arrives (the stream was lost) must not leave hands-free waiting for ever.
  useEffect(() => {
    if (state.phase !== 'waiting') return;
    const t = setTimeout(() => !fetching.current && dispatch({ type: 'replyDone', speak: false }), WAIT_MS);
    return () => clearTimeout(t);
  }, [state.phase]);

  const bargeIn = useCallback(() => {
    token.current++;
    fetching.current = false;
    dispatch({ type: 'barge' });
  }, []);

  // Desktop and the Frame: hold Space when no text box has the focus.
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const down = (e: KeyboardEvent) => {
      if (!isTalkKey(e, e.target as HTMLElement | null)) return;
      e.preventDefault();
      holdStart();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Spacebar') return;
      holdEnd();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', holdEnd);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', holdEnd);
    };
  }, [enabled, holdStart, holdEnd]);

  return { state, level, hint, enabled, holdStart, holdEnd, speakerPress, handsFreePress, replyDone, bargeIn, dismiss: () => dispatch({ type: 'dismissError' }) };
}
