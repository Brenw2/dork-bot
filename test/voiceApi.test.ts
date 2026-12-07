import { describe, expect, it } from 'vitest';
import type { FetchResponse } from '../lib/hermes';
import { splitDataUrl, toDataUrl, VoiceApi, type Api } from '../lib/voiceApi';

const res = (status: number, body: unknown): FetchResponse => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  json: async () => body,
  body: null,
});

function fake(handler: (path: string, method?: string, body?: unknown) => FetchResponse) {
  const calls: { path: string; method?: string; body?: unknown }[] = [];
  const api: Api = async (path, method, body) => {
    calls.push({ path, method, body });
    return handler(path, method, body);
  };
  return { api: new VoiceApi(api), calls };
}

describe('VoiceApi', () => {
  it('transcribe posts the recording for the bot and returns the text', async () => {
    const { api, calls } = fake(() => res(200, { ok: true, transcript: '  hello bot ', provider: 'local' }));
    expect(await api.transcribe('max', { dataUrl: 'data:audio/webm;base64,QUJD', mime: 'audio/webm' })).toBe('hello bot');
    expect(calls[0]).toEqual({ path: '/api/audio/transcribe?profile=max', method: 'POST', body: { data_url: 'data:audio/webm;base64,QUJD', mime_type: 'audio/webm' } });
  });

  it('silence comes back as an empty string, not an error', async () => {
    const { api } = fake(() => res(200, { ok: true, transcript: '' }));
    expect(await api.transcribe('max', { dataUrl: 'data:audio/webm;base64,QQ==', mime: 'audio/webm' })).toBe('');
  });

  it('a failed transcription says why', async () => {
    const { api } = fake(() => res(400, { detail: 'faster-whisper is not installed' }));
    await expect(api.transcribe('max', { dataUrl: 'data:audio/webm;base64,QQ==', mime: 'audio/webm' })).rejects.toThrow('faster-whisper is not installed');
  });

  it('speak returns the audio', async () => {
    const { api, calls } = fake(() => res(200, { ok: true, data_url: 'data:audio/wav;base64,UklGRg==', mime_type: 'audio/wav' }));
    expect(await api.speak('my bot', 'Hi.')).toEqual({ dataUrl: 'data:audio/wav;base64,UklGRg==', mime: 'audio/wav' });
    expect(calls[0]).toEqual({ path: '/api/audio/speak?profile=my%20bot', method: 'POST', body: { text: 'Hi.' } });
  });

  it('speak refuses a reply with no audio, and surfaces a server error', async () => {
    await expect(fake(() => res(200, { ok: true, data_url: 'nope' })).api.speak('a', 'x')).rejects.toThrow('no audio');
    await expect(fake(() => res(500, 'Speech synthesis failed')).api.speak('a', 'x')).rejects.toThrow('Speech synthesis failed');
  });

  it('setVoice writes dork_bot.voice and the bot’s local engine voice in one call', async () => {
    const { api, calls } = fake(() => res(200, {}));
    await api.setVoice('max', 'en_GB-alan-medium');
    expect(calls[0].method).toBe('PUT');
    expect(calls[0].path).toBe('/api/config?profile=max');
    expect(calls[0].body).toEqual({ config: { dork_bot: { voice: 'en_GB-alan-medium' }, tts: { piper: { voice: 'en_GB-alan-medium' } } } });
  });

  it('config reads the bot’s own settings', async () => {
    const { api, calls } = fake(() => res(200, { tts: { provider: 'piper' } }));
    expect(await api.config('max')).toEqual({ tts: { provider: 'piper' } });
    expect(calls[0].path).toBe('/api/config?profile=max&include_defaults=false');
  });
});

describe('data URLs', () => {
  it('split and join', () => {
    expect(splitDataUrl('data:audio/webm;codecs=opus;base64,QUJD')).toEqual({ mime: 'audio/webm', base64: 'QUJD' });
    expect(splitDataUrl('nope')).toBeNull();
    expect(toDataUrl('audio/wav', 'QQ==')).toBe('data:audio/wav;base64,QQ==');
  });
});
