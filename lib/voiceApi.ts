// The audio calls on `hermes serve` (hermes_cli/web_routers/audio.py): transcribe a recording, speak a text.
// Both take `?profile=<bot>`, so the bot's own speech settings apply. Plain TypeScript with an injected
// `api` (HermesManager.api), so it's unit-tested without a network.
import { HermesError, type FetchResponse } from './hermes';

export type Api = (path: string, method?: string, body?: unknown) => Promise<FetchResponse>;

export interface Recording {
  /** `data:audio/...;base64,...` */
  dataUrl: string;
  mime: string;
  durationMs: number;
}

export interface Speech {
  dataUrl: string;
  mime: string;
}

async function detail(res: FetchResponse): Promise<string> {
  try {
    const text = (await res.text()).slice(0, 300);
    try {
      const body = JSON.parse(text) as { detail?: unknown };
      return typeof body.detail === 'string' ? body.detail : text;
    } catch {
      return text;
    }
  } catch {
    return '';
  }
}

export class VoiceApi {
  constructor(private readonly api: Api) {}

  /** The bot's own speech settings (tts/stt), for voiceProblem. */
  async config(bot: string): Promise<unknown> {
    const res = await this.api(`/api/config?profile=${encodeURIComponent(bot)}&include_defaults=false`);
    if (!res.ok) throw new HermesError(`Couldn't read ${bot}'s voice settings: HTTP ${res.status}`, res.status);
    return res.json();
  }

  /** Speech to text on b-lab (local whisper). An empty string means no speech was heard. */
  async transcribe(bot: string, rec: Pick<Recording, 'dataUrl' | 'mime'>): Promise<string> {
    const res = await this.api(`/api/audio/transcribe?profile=${encodeURIComponent(bot)}`, 'POST', { data_url: rec.dataUrl, mime_type: rec.mime });
    if (!res.ok) throw new HermesError(`Couldn't hear that: ${(await detail(res)) || `HTTP ${res.status}`}`, res.status);
    const body = (await res.json()) as { transcript?: unknown };
    return typeof body.transcript === 'string' ? body.transcript.trim() : '';
  }

  /** Text to speech on b-lab (local voice). */
  async speak(bot: string, text: string): Promise<Speech> {
    const res = await this.api(`/api/audio/speak?profile=${encodeURIComponent(bot)}`, 'POST', { text });
    if (!res.ok) throw new HermesError(`Couldn't speak that: ${(await detail(res)) || `HTTP ${res.status}`}`, res.status);
    const body = (await res.json()) as { data_url?: unknown; mime_type?: unknown };
    if (typeof body.data_url !== 'string' || !body.data_url.startsWith('data:audio/')) throw new HermesError('Hermes sent no audio.');
    return { dataUrl: body.data_url, mime: typeof body.mime_type === 'string' ? body.mime_type : 'audio/wav' };
  }

  /** Picks this bot's voice: kept in `dork_bot` (syncs) and applied to the bot's local engine. */
  async setVoice(bot: string, voice: string): Promise<void> {
    const res = await this.api(`/api/config?profile=${encodeURIComponent(bot)}`, 'PUT', { config: { dork_bot: { voice }, tts: { piper: { voice } } } });
    if (!res.ok) throw new HermesError(`Couldn't save ${bot}'s voice: HTTP ${res.status}`, res.status);
  }
}

/** Base64 payload of a data URL, and its mime type. */
export function splitDataUrl(url: string): { mime: string; base64: string } | null {
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/s.exec(url);
  return m ? { mime: m[1], base64: m[2] } : null;
}

export function toDataUrl(mime: string, base64: string): string {
  return `data:${mime};base64,${base64}`;
}
