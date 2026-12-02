import { describe, expect, it } from 'vitest';
import { cleanMeta } from '../lib/manager';
import { initialVoice, isTalkKey, phaseLabel, voiceLabel, voiceProblem, voiceReducer, VOICES, type VoiceAction, type VoiceState } from '../lib/voice';

const play = (actions: VoiceAction[], from: VoiceState = initialVoice) => actions.reduce(voiceReducer, from);

describe('voiceReducer: push-to-talk', () => {
  it('hold, release, transcribed, reply: listening -> transcribing -> waiting -> idle', () => {
    let s = play([{ type: 'listen' }]);
    expect(s.phase).toBe('listening');
    s = play([{ type: 'stopListening' }], s);
    expect(s.phase).toBe('transcribing');
    s = play([{ type: 'transcribed', text: 'hello' }], s);
    expect(s.phase).toBe('waiting');
    s = play([{ type: 'replyDone', speak: true }], s);
    expect(s.phase).toBe('idle'); // speaker is off: nothing is spoken
  });

  it('nothing heard ends push-to-talk', () => {
    const s = play([{ type: 'listen' }, { type: 'stopListening' }, { type: 'transcribed', text: '  ' }]);
    expect(s.phase).toBe('idle');
  });

  it('cancel (a tap, too short) goes back to idle', () => {
    expect(play([{ type: 'listen' }, { type: 'cancel' }]).phase).toBe('idle');
  });
});

describe('voiceReducer: spoken replies', () => {
  const on = play([{ type: 'toggleSpeaker' }]);
  it('speaker on: a finished reply is spoken, then idle', () => {
    let s = play([{ type: 'listen' }, { type: 'stopListening' }, { type: 'transcribed', text: 'hi' }, { type: 'replyDone', speak: true }], on);
    expect(s.phase).toBe('speaking');
    s = play([{ type: 'spoken' }], s);
    expect(s.phase).toBe('idle');
  });
  it('a reply typed in (no voice turn) is spoken when the speaker is on', () => {
    expect(play([{ type: 'replyDone', speak: true }], on).phase).toBe('speaking');
  });
  it('nothing speakable (code only) is not spoken', () => {
    expect(play([{ type: 'replyDone', speak: false }], on).phase).toBe('idle');
  });
  it('a new message or a tap stops the voice', () => {
    const talking = play([{ type: 'replyDone', speak: true }], on);
    expect(play([{ type: 'barge' }], talking).phase).toBe('idle');
  });
  it('the mic while speaking cuts it off and listens', () => {
    const talking = play([{ type: 'replyDone', speak: true }], on);
    expect(play([{ type: 'listen' }], talking).phase).toBe('listening');
  });
  it('speaker off stops speech and hands-free', () => {
    let s = play([{ type: 'toggleHandsFree' }, { type: 'toggleSpeaker' }]);
    expect(s).toMatchObject({ speaker: false, handsFree: false, phase: 'idle' });
    s = play([{ type: 'replyDone', speak: true }], on);
    expect(play([{ type: 'toggleSpeaker' }], s)).toMatchObject({ speaker: false, phase: 'idle' });
  });
});

describe('voiceReducer: hands-free', () => {
  it('turning it on turns the speaker on and starts listening', () => {
    expect(play([{ type: 'toggleHandsFree' }])).toMatchObject({ handsFree: true, speaker: true, phase: 'listening' });
  });
  it('after a spoken reply it listens again, until tapped off', () => {
    let s = play([{ type: 'toggleHandsFree' }, { type: 'stopListening' }, { type: 'transcribed', text: 'hi' }, { type: 'replyDone', speak: true }]);
    expect(s.phase).toBe('speaking');
    s = play([{ type: 'spoken' }], s);
    expect(s.phase).toBe('listening');
    s = play([{ type: 'toggleHandsFree' }], s);
    expect(s).toMatchObject({ handsFree: false, phase: 'idle', speaker: true });
  });
  it('silence (empty transcript) keeps listening', () => {
    const s = play([{ type: 'toggleHandsFree' }, { type: 'stopListening' }, { type: 'transcribed', text: '' }]);
    expect(s.phase).toBe('listening');
  });
  it('barge-in while speaking goes back to listening', () => {
    const s = play([{ type: 'toggleHandsFree' }, { type: 'stopListening' }, { type: 'transcribed', text: 'hi' }, { type: 'replyDone', speak: true }, { type: 'barge' }]);
    expect(s.phase).toBe('listening');
  });
  it('an error ends hands-free so it cannot loop', () => {
    const s = play([{ type: 'toggleHandsFree' }, { type: 'fail', message: 'mic denied' }]);
    expect(s).toMatchObject({ phase: 'idle', handsFree: false, error: 'mic denied' });
    expect(play([{ type: 'dismissError' }], s).error).toBeNull();
  });
});

describe('phaseLabel', () => {
  it('names each phase', () => {
    expect(phaseLabel({ ...initialVoice, phase: 'listening' })).toBe('Listening');
    expect(phaseLabel({ ...initialVoice, phase: 'speaking' })).toBe('Speaking');
    expect(phaseLabel({ ...initialVoice, handsFree: true })).toBe('Hands-free');
    expect(phaseLabel(initialVoice)).toBe('');
  });
});

describe('voiceProblem: free and local only', () => {
  it('piper / kittentts / neutts are fine', () => {
    for (const p of ['piper', 'kittentts', 'neutts', 'Piper']) expect(voiceProblem({ tts: { provider: p } })).toBeNull();
  });
  it('an unset provider is Hermes’s default (Edge, a cloud voice): refused', () => {
    expect(voiceProblem({})).toMatch(/piper/);
    expect(voiceProblem(null)).toMatch(/piper/);
  });
  it('cloud voices are refused', () => {
    for (const p of ['openai', 'elevenlabs', 'edge']) expect(voiceProblem({ tts: { provider: p } })).toMatch(/local only/);
  });
  it('cloud listening is refused; local or unset is fine', () => {
    expect(voiceProblem({ tts: { provider: 'piper' }, stt: { provider: 'openai' } })).toMatch(/local only/);
    expect(voiceProblem({ tts: { provider: 'piper' }, stt: { provider: 'local' } })).toBeNull();
    expect(voiceProblem({ tts: { provider: 'piper' }, stt: {} })).toBeNull();
    expect(voiceProblem({ tts: { provider: 'piper' }, stt: { enabled: false } })).toMatch(/turned off/);
  });
});

describe('isTalkKey: hold Space on the desktop', () => {
  const space = { key: ' ' };
  it('Space on the page', () => expect(isTalkKey(space, { tagName: 'DIV' })).toBe(true));
  it('not while typing in the composer', () => {
    expect(isTalkKey(space, { tagName: 'TEXTAREA' })).toBe(false);
    expect(isTalkKey(space, { tagName: 'INPUT' })).toBe(false);
    expect(isTalkKey(space, { tagName: 'DIV', isContentEditable: true })).toBe(false);
  });
  it('not on a focused button (Space presses it)', () => expect(isTalkKey(space, { tagName: 'BUTTON' })).toBe(false));
  it('not a key repeat, not with a modifier, not another key', () => {
    expect(isTalkKey({ key: ' ', repeat: true }, null)).toBe(false);
    expect(isTalkKey({ key: ' ', ctrlKey: true }, null)).toBe(false);
    expect(isTalkKey({ key: 'a' }, null)).toBe(false);
  });
});

describe('per-bot voice in dork_bot', () => {
  it('cleanMeta keeps a well-formed voice only', () => {
    expect(cleanMeta({ voice: 'en_GB-alan-medium' }).voice).toBe('en_GB-alan-medium');
    expect(cleanMeta({ voice: 'bad voice; rm' }).voice).toBeUndefined();
    expect(cleanMeta({ voice: 7 }).voice).toBeUndefined();
  });
  it('labels', () => {
    expect(voiceLabel(undefined)).toBe(VOICES[0].label);
    expect(voiceLabel('en_US-amy-medium')).toBe('Amy (US)');
    expect(voiceLabel('custom-voice')).toBe('custom-voice');
  });
});
