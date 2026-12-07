# Voice chat

Talk to a bot and hear it answer, free: speech is recognised and spoken on b-lab, never by a cloud service (issue #84).

## Using it

- **Talk**: hold the mic in the message box, speak, let go. Hermes turns it into text on b-lab and the text goes out as a normal message, so it shows in the chat on every device. On the desktop and the Steam Frame app, hold **Space** (when no text box has focus) does the same.
- **Spoken replies**: the speaker button next to the plus turns spoken replies on for that chat. Each finished reply is read out (code blocks, link addresses and markdown marks are skipped; very long replies are cut at a sentence). The bot's sprite plays its talking animation. A new message, or a tap on the speaker (shown as stop while it talks), stops it.
- **Hands-free**: the waves button. After each spoken reply the mic opens again and stops by itself after about a second of silence, until you tap it off. An error ends it so a broken mic can't loop.
- **Voice**: bot sheet → Voice. Stored in the bot's `dork_bot.voice` (so it syncs) and applied to the bot's own `tts.piper.voice`.

## How it works

The app calls `hermes serve` (the same sign-in as the bot list), with `?profile=<bot>`: `POST /api/audio/transcribe` (a `data:` URL of the recording) and `POST /api/audio/speak` (text in, a `data:` URL of audio out). Nothing in Hermes is changed. Code: `lib/voice.ts` (state machine, voices, local-only check, talk key), `lib/voiceApi.ts` (the two calls), `lib/speech.ts` (what is read out), `lib/vad.ts` (silence detection), `components/useVoice.ts` (the hook), `components/voiceAudio.ts` (phone, expo-audio) and `voiceAudio.web.ts` (desktop and Frame, getUserMedia).

**Local only.** Hermes's default speech provider is Edge (a cloud voice). Before the first use in a chat the app reads the bot's own settings and refuses unless `tts.provider` is `piper`, `kittentts` or `neutts` and `stt.provider` is local or unset. The message says what to set.

## Setup on b-lab (Chief)

Neither engine is installed yet (checked 2026-12-02 with a throwaway bot):

| Part | Missing | Error from Hermes |
|---|---|---|
| Speaking | the `piper` extra (package `piper-tts`) and its voice `en_US-lessac-medium` (downloaded on first use; the other voices in the bot sheet likewise) | `Piper provider selected but 'piper-tts' package not installed` |
| Listening | the `stt-whisper` extra (package `faster-whisper`) and the model `base` (stt.local.model, downloaded on first use) | `No STT provider available. Install faster-whisper ...` |

Then for each bot that should talk, set `tts.provider: piper` in its profile config (default template: `assistant`, so new bots clone it). `hermes tools` → TTS → Piper does the install and the setting. ffmpeg is already on b-lab. The phone sends AAC (.m4a), the desktop and Frame send WebM/Opus; both are accepted by `/api/audio/transcribe`.

`DORK_LIVE=1 npx vitest run test/live-voice.test.ts` runs speak → transcribe → reply → speak on a throwaway bot (deleted afterwards). It reports "skipped" with the missing part until the engines are installed.

## Phone, desktop, Frame

- iPhone: `expo-audio` (microphone permission text in app.json, asked on first hold). Needs a new build; only checked here by `npm run bundle:ios`.
- Desktop (Electron): `getUserMedia`. Electron grants the microphone by default (no permission handler in `desktop/main.mjs`). Linux needs a working PulseAudio/PipeWire input.
- Frame: the same desktop build. The Frame has a microphone source on PipeWire (`alsa_input...HiFi__Mic__source`, seen over ssh). Whether Electron opens it in the floating VR panel is untested: device checks go on #80.
