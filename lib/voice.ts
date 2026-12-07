// Voice chat state: push-to-talk, spoken replies, hands-free. A pure reducer (the screen's hook runs the
// microphone and the speaker from it), the free local voices, the "is this b-lab set up for local speech"
// check, and the desktop talk key. Plain TypeScript, unit-tested.

export type VoicePhase = 'idle' | 'listening' | 'transcribing' | 'waiting' | 'speaking';

export interface VoiceState {
  phase: VoicePhase;
  /** Per-chat: speak each finished reply. */
  speaker: boolean;
  /** Listen again after each spoken reply, until switched off. Implies `speaker`. */
  handsFree: boolean;
  error: string | null;
}

export const initialVoice: VoiceState = { phase: 'idle', speaker: false, handsFree: false, error: null };

export type VoiceAction =
  | { type: 'listen' }
  | { type: 'stopListening' }
  | { type: 'cancel' }
  | { type: 'transcribed'; text: string }
  | { type: 'replyDone'; speak: boolean }
  | { type: 'spoken' }
  | { type: 'barge' }
  | { type: 'toggleSpeaker' }
  | { type: 'toggleHandsFree' }
  | { type: 'fail'; message: string }
  | { type: 'dismissError' };

const next = (s: VoiceState): VoicePhase => (s.handsFree ? 'listening' : 'idle');

export function voiceReducer(s: VoiceState, a: VoiceAction): VoiceState {
  switch (a.type) {
    case 'listen':
      // Pressing the mic while the bot is talking cuts it off and listens.
      return s.phase === 'idle' || s.phase === 'speaking' ? { ...s, phase: 'listening', error: null } : s;
    case 'stopListening':
      return s.phase === 'listening' ? { ...s, phase: 'transcribing' } : s;
    case 'cancel':
      return s.phase === 'listening' || s.phase === 'transcribing' ? { ...s, phase: 'idle' } : s;
    case 'transcribed':
      if (s.phase !== 'transcribing') return s;
      // Nothing heard: hands-free keeps listening, push-to-talk is done.
      return a.text.trim() ? { ...s, phase: 'waiting' } : { ...s, phase: next(s) };
    case 'replyDone':
      if (s.phase !== 'waiting' && !(s.speaker && s.phase === 'idle')) return s;
      return a.speak && s.speaker ? { ...s, phase: 'speaking' } : { ...s, phase: next(s) };
    case 'spoken':
      return s.phase === 'speaking' ? { ...s, phase: next(s) } : s;
    case 'barge':
      // A new message, or a tap: the bot stops talking. Hands-free goes back to listening.
      return s.phase === 'speaking' ? { ...s, phase: next(s) } : s;
    case 'toggleSpeaker': {
      if (s.speaker) return { ...s, speaker: false, handsFree: false, phase: s.phase === 'speaking' || s.phase === 'listening' ? 'idle' : s.phase };
      return { ...s, speaker: true };
    }
    case 'toggleHandsFree':
      if (s.handsFree) return { ...s, handsFree: false, phase: s.phase === 'listening' || s.phase === 'speaking' ? 'idle' : s.phase };
      return { ...s, speaker: true, handsFree: true, phase: s.phase === 'idle' ? 'listening' : s.phase };
    case 'fail':
      // An error ends hands-free too, so a broken microphone or b-lab doesn't loop.
      return { ...s, phase: 'idle', handsFree: false, error: a.message };
    case 'dismissError':
      return s.error ? { ...s, error: null } : s;
  }
}

/** What each phase says, for the screen reader and the status text. */
export function phaseLabel(s: VoiceState): string {
  switch (s.phase) {
    case 'listening':
      return 'Listening';
    case 'transcribing':
      return 'Writing it down';
    case 'waiting':
      return 'Waiting for the reply';
    case 'speaking':
      return 'Speaking';
    default:
      return s.handsFree ? 'Hands-free' : '';
  }
}

/** Voices offered in the bot sheet. Hermes has no list of the local voices, so these are Piper's own names
 * (free, downloaded by Hermes on first use). The first is Hermes's default. */
export interface VoiceChoice {
  id: string;
  label: string;
}
export const DEFAULT_VOICE = 'en_US-lessac-medium';
export const VOICES: VoiceChoice[] = [
  { id: 'en_US-lessac-medium', label: 'Lessac (US, default)' },
  { id: 'en_US-amy-medium', label: 'Amy (US)' },
  { id: 'en_US-ryan-high', label: 'Ryan (US)' },
  { id: 'en_US-joe-medium', label: 'Joe (US)' },
  { id: 'en_US-kathleen-low', label: 'Kathleen (US)' },
  { id: 'en_GB-alan-medium', label: 'Alan (UK)' },
  { id: 'en_GB-jenny_dioco-medium', label: 'Jenny (UK)' },
  { id: 'en_GB-northern_english_male-medium', label: 'Northern (UK)' },
];

export function voiceLabel(id: string | undefined): string {
  return VOICES.find((v) => v.id === (id ?? DEFAULT_VOICE))?.label ?? id ?? VOICES[0].label;
}

/** Only well-formed voice names are stored in `dork_bot` (the file is hand-editable). */
export function cleanVoice(raw: unknown): string | undefined {
  return typeof raw === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(raw) ? raw : undefined;
}

/** Local text-to-speech engines in Hermes (tools/tts_tool_local.py). Anything else may be a cloud voice. */
export const LOCAL_TTS = ['piper', 'kittentts', 'neutts'];
const LOCAL_STT = ['local', 'local_command'];

/**
 * Voice is free and local only (Brennan, Chief's decision 1). Looks at the bot's own Hermes settings and
 * returns why voice can't be used, or null when it can. Hermes's default speech provider is Edge, a cloud
 * voice, so an unset `tts.provider` is refused too.
 */
export function voiceProblem(config: unknown): string | null {
  const c = (config && typeof config === 'object' ? config : {}) as { tts?: { provider?: unknown }; stt?: { provider?: unknown; enabled?: unknown } };
  const tts = typeof c.tts?.provider === 'string' ? c.tts.provider.toLowerCase().trim() : '';
  if (!LOCAL_TTS.includes(tts)) {
    return tts
      ? `Voice is local only, and this bot's speech is set to ${tts}. Chief sets tts.provider to piper on b-lab.`
      : "This bot has no local voice set up on b-lab yet (tts.provider piper). Chief installs it.";
  }
  const stt = typeof c.stt?.provider === 'string' ? c.stt.provider.toLowerCase().trim() : '';
  if (c.stt?.enabled === false) return 'Speech-to-text is turned off for this bot on b-lab.';
  if (stt && !LOCAL_STT.includes(stt)) return `Voice is local only, and this bot's listening is set to ${stt}.`;
  return null;
}

/** The desktop talk key: Space held while no text box is focused. Not a repeat, not with a modifier. */
export function isTalkKey(e: { key: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }, target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (e.key !== ' ' && e.key !== 'Spacebar') return false;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  const tag = (target?.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || target?.isContentEditable) return false;
  return true;
}

/** A hold shorter than this is a tap, not speech: nothing is sent. */
export const MIN_HOLD_MS = 400;
