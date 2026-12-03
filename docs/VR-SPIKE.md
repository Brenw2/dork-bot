# VR office spike (issue #85, step 2)

A throwaway page to answer one question: does the minimum of the VR office work on the real Frame? One desk, the real `assistant` bot as its pixel sprite, a monitor with its Work status, walk or teleport to the desk, talk to it. Design's locked mockups are in `docs/design/vr-workspace/`. This is not the office: one desk, no walls, no themes, no other bots, no approvals.

Code: `web/vr/` (page, built with Vite into `dist-vr/`), `scripts/vr-link.sh`, `test/vrSpike.test.ts`. It bundles the app's own client code: `lib/manager.ts` (sign-in, the bot's key), `lib/hermes.ts` (chat), `lib/work.ts` (the Work list), `lib/sprites.ts` (the sprite and its look). No new server, no key in the page or the repo.

## Why a flag is needed (measured on b-lab, 2026-12-03)

- The chat server (`https://b-lab…ts.net`, port 443) answers 403 to any browser cross-origin request. The app's desktop build gets round this by making requests from Electron's main process. A plain browser page can't.
- `hermes serve` (port 8443, the audio routes and sign-in) only allows `http://localhost` and `http://127.0.0.1` pages.
- So a spike page on another origin needs Chromium started with `--disable-web-security`. Use a throwaway profile (`--user-data-dir`) and browse nothing else in it. The real build would not do this: it would call Hermes from a local relay, like the desktop app.

## Steps

On b-lab:

1. `cd` to the repo checkout of this branch, then `npm run vr:build`.
2. `npm run vr:serve -- --host $(tailscale ip -4 | head -n1)` and leave it running. It listens on the Tailscale address only, port 8765. Ctrl-C stops it.
3. In a second terminal: `scripts/vr-link.sh`. It prints a link, `http://<b-lab ip>:8765/#admin=…&chat=…&rt=…`. The part after `#` is the app's sign-in (the same one `pair-hermes.sh` hands the app); the browser never sends it to a server, and the page removes it from the address bar after reading it. Don't paste it in chat.

On the Frame (desktop mode, Konsole). Chromium is assumed installed there; I could not check:

```bash
chromium --user-data-dir=$HOME/.dork-vr-spike \
  --disable-web-security \
  --proxy-server=socks5://127.0.0.1:1055 \
  --unsafely-treat-insecure-origin-as-secure=http://<b-lab ip>:8765 \
  --enable-features=WebXR,OpenXR \
  '<the link from step 3>'
```

- `--proxy-server` is what lets Chromium reach b-lab through the Frame's Tailscale SOCKS proxy (userspace mode). Without it the page can't load.
- `--unsafely-treat-insecure-origin-as-secure` is needed because the page is plain http, and WebXR and the microphone only work on a secure page.
- Allow the microphone when asked. Press **Enter VR** (this also asks for the mic, which can't be asked once you are in the headset).

## What to try

1. In VR you start at the entrance. Point a controller at the purple ring in front of the desk and pull the trigger: you teleport there (the ring at the entrance takes you back).
2. Look at the monitor: it shows the assistant's status (Working, Thinking or Idle) and its current Work title, or "Nothing in Work" and its last item. It is the app's Work list, read only, refreshed every 5 s. Is the text readable? (It is sized at 2.0 degrees from the ring.)
3. Aim at nothing in particular and **hold the trigger**: it listens. Say something, release. The monitor shows what it heard and "Thinking", then the reply is spoken and a speech bubble stays over the sprite for 8 s after the voice ends. The text also lands in the assistant's chat in the app.
4. Check: the mic opens inside VR, the voice plays, how long you wait, whether the sprite is the right size and reads well, whether teleporting is comfortable.

Without a headset (desktop Chromium): the page shows the same scene flat. Click a purple ring to move, hold the **Hold to talk** button (or Space) to talk. Start Chromium the same way, with `http://127.0.0.1:8765` as the page and no proxy flag needed on b-lab (b-lab needs `--host-resolver-rules="MAP b-lab.<tailnet>.ts.net <b-lab ip>"` because it can't resolve its own Tailscale name).

## What was and wasn't checked

Checked on b-lab, desktop Chromium 1280x800 (software GL): the page loads from `vite preview`, signs in with the link and strips it from the address bar, reads the assistant's key and look from Hermes, loads the Work list (16 items, read only), shows the monitor, sprite and bubble, the pads teleport, the mic opens and records, the transcribe request reaches Hermes. `tsc`, the unit tests (`test/vrSpike.test.ts`) and `npm run vr:build` pass.

**Blocked on b-lab: no voice yet.** Hermes answers both audio calls with 400:
- `/api/audio/transcribe`: "No STT provider available. Install faster-whisper …"
- `/api/audio/speak`: "Piper provider selected but 'piper-tts' package not installed"

So the talk loop stopped at the first step, and the chat and spoken-reply parts were not run end to end. This matches `docs/VOICE.md` on the voice branch (neither engine is installed in the `hermes serve` environment). The page already shows the reply text and the bubble when speech fails (the red message in the bar says why). Installing the two engines (`hermes tools` → TTS → Piper, `stt-whisper` extra) is Chief's step.

Not checked: the Frame itself (it was offline, no route to 11.0.0.77 / 100.83.140.83, so no ssh check), a real headset, WebXR session start, controller ray and trigger, mic permission inside VR, audio playback in VR, whether Chromium on the Frame can start an immersive session at all (it needs a running OpenXR runtime).

## Not in the spike

Walls, other desks and bots, themes, reduce motion, the Needs-you state, looking to open the Work lens, talk targeting and names, the meeting table, the Dork Bot panel next to the room, stereo voice position. Message Chief with the headset result; go or no-go is Brennan's.
