# VR office on the Steam Frame (issues #85, #91)

The paper-company branch office from Design's LOCKED comps (`docs/design/vr-workspace/`), as a WebXR page opened in the Frame's Chromium. Original art, no logos. It signs in like the app and shares the app's client code: `lib/manager.ts` (sign-in, each bot's key), `lib/hermes.ts` (chat), `lib/work.ts` (the Work list), `lib/sprites.ts` (the bots' own pixel sprites and looks).

## What is in it

- Open plan with cubicle dividers and six desks, a glass manager office (chief), a glass conference room with a table, a break room, a warehouse, reception, signs, a drop ceiling with light panels. Layout and numbers are in `web/vr/layout.ts` (the floor plan and the pure rules, unit-tested) and `web/vr/office.ts` (the meshes).
- One desk for each real bot: schedules, homelab, systems (front row), design, mobile, assistant (back row), chief (manager office). Each shows the bot's sprite (its saved look and colour, its animation mood from its Work state), a monitor with the Work line and status pill, a lamp, a name sign. A Hermes bot with no desk is named in the status line, not hidden.
- Moving: teleport pads (a ring at each desk, the conference room, the break room, the warehouse, the entrance). Point a controller at a ring and pull the trigger. In the headset your head keeps its own heading (no forced turns). Flat view: drag to look, click a ring.
- Talking: stand on a desk's pad (that bot is the target), or face a bot for 250 ms, else the nearest bot within 2.5 m. Hold the trigger (or Space, or the button in the flat view) and speak; let go. If the first word you say is a bot's name ("design, where are the comps?"), that bot gets it instead. The target's sign gets a thick edge. Messages show as a small card in the room (world-locked where it appears, 6 s), also in the status bar.
- Replies: spoken (Piper), the sprite plays `talking`, a speech bubble stays about 8 s after the voice ends. The text also lands in that bot's chat in the app.
- Several bots at once (#105): each bot has its own state. A bot working on a reply shows "Working on it…" in its bubble and the Thinking pill, and does not block the trigger or any other bot (a second message to the same bot waits for the first). Replies show their bubble at once and speak one at a time in arrival order; holding the trigger cuts off the voice and starts nothing new until you let go. A failed send shows why in that bot's bubble and in the status line.
- The sound panel (#105): the ✕ in its corner closes it, a small "Sound" tab stays where it was to reopen it (or the "Sound panel" button in the bar, or the P key in the flat view). It stays closed across visits until reopened. Sizes follow K14: buttons 44 px or more, text 14 px or more, 8 px between targets.
- A chat Hermes has deleted: Hermes never lets a deleted chat's id be created again (409 `session_deleted`) and answers every send to it with 404, which fits what talking to Chief did (relay.log: transcribe 200, then `chat/stream` 404, while creating the chat answered 409; not confirmed against Chief's database). The office then uses its own chat id (`dork-bot-<bot>-vr`) for that bot. The app's own chat for that bot is still the dead one; that needs Chief/Brennan (see the PR for #105).

## One command

A fresh checkout needs `npm ci` first (the script builds the page with `npm run vr:build`).

On b-lab, with the Frame on the tailnet, in desktop mode, with the Dork Bot app installed on it (`scripts/install-frame.sh`, docs/FRAME.md):

```bash
scripts/vr-frame.sh            # the Frame is the ssh alias "frame"; or: scripts/vr-frame.sh <host>
scripts/vr-frame.sh --check    # only check the Frame
scripts/vr-frame.sh --stop     # stop the relay on the Frame
```

It builds the page, copies it and the relay to `~/.local/share/dork-bot-vr/` on the Frame (nothing else there changes), starts the relay, and opens the Frame's Chromium (Flatpak, `DISPLAY=:1`) at `http://127.0.0.1:8765/`. Then allow the microphone and press **Enter VR**.

**No browser security flag.** The page and Hermes used to be different origins, which needed `--disable-web-security` (the chat server answers 403 to a cross-origin request; `hermes serve` only allows localhost). Now `web/vr/relay.mjs` (plain Node, no dependencies) runs on the Frame, serves the page on `http://127.0.0.1:8765` (localhost is a secure context, so WebXR and the mic work with no flag) and forwards `/r/admin/*` to `hermes serve` and `/r/chat/*` to the gateway, like the desktop app's main process does. The page only talks to its own origin. The relay reaches b-lab through the Frame's Tailscale SOCKS proxy `socks5://127.0.0.1:1055`; the app's own Electron runs it as Node (`ELECTRON_RUN_AS_NODE=1`), so the Frame needs no Node of its own. Chromium also gets `--proxy-server=socks5://127.0.0.1:1055`.

Relay safety: listens on 127.0.0.1 only; the two upstream URLs come from its own arguments (never from a request), so it is not an open proxy; requests whose Host is not loopback get 421 (DNS rebinding); the sign-in token goes to the relay on SSH stdin (not a command line) and the page takes it once from `/r/link` (needs a custom header, so another site's request can't); tokens are never logged or stored by the relay. The page keeps the app's refresh token in its own localStorage (a throwaway Chromium profile).

On b-lab, for the flat view: run the same relay by hand (`node web/vr/relay.mjs --admin <hermes serve url> --chat <gateway url> --resolve $(tailscale ip -4 | head -n1) --rt-stdin`, feed it `scripts/pair-hermes.sh --print` on stdin) and open `http://127.0.0.1:8765/`. `node scripts/vr-shots.mjs <dir>` saves screenshots (headless Chromium, software GL).

`scripts/vr-link.sh` (the spike's link with `#admin=…&chat=…&rt=…`) still works without the relay, but only in a browser started with the flags from the spike (see PR #90); the relay is the way.

## Voice

`scripts/vr-voice-check.mjs` (run on b-lab with the relay up) has Hermes speak a sentence and then hear it back, through the relay. It stops at the first failing call and prints Hermes's own words.

**State on b-lab (2026-12-03): not working yet.** `/api/audio/speak` answers 400 "Piper provider selected but 'piper-tts' package not installed". Cause: piper-tts and faster-whisper are installed in the Hermes environment `…/installs/4a460a0ef9bf8e06/environments/b20b1107…` (2026-12-02 18:25), but the running `hermes serve` (`dork-bot-hermes-serve.service`, started 16:27) runs from the older environment `…/112228d4…`, which has neither. It needs a restart (Chief's). I also found no Piper voice model (`*.onnx` voice) and no Whisper model weights on disk, so the first speak/transcribe after the restart may download them or fail; run the check again afterwards.

## What was checked, and what was not

Checked on b-lab (2026-12-03): `tsc`, the full unit suite, `npm run vr:build`; the relay against fake upstreams (forwarding, Origin dropped, streaming, 502, SOCKS5, token once, host check, path traversal); the real relay against the real Hermes (sign-in, profiles, bot keys, Work lists for all seven bots; Hermes rate-limits key reads, so bots connect one at a time and wait it out); the flat view in headless Chromium at 1280x800 with software GL: the office renders, seven bots at desks with their real Work lines, teleport to a desk, the conference room and the manager office, the talk target follows the pad, no console errors beyond a favicon 404 and the 409 from creating a chat session that already exists.

Not checked: **the Frame itself** (it went offline during this work: ssh to 11.0.0.77 "no route to host", Tailscale shows it offline; so `vr-frame.sh` has never been run against it, and the Electron-as-Node relay start, Flatpak Chromium launch, WebXR session start, controller teleport/select, mic in VR and audio in VR are all unverified); any headset; **voice (see above)**; the real talk round trip (needs voice); comfort and text legibility on the lenses. Chromium needs a running OpenXR runtime (SteamVR is installed on the Frame) to start an immersive session; whether the Flatpak build can is unknown.

## Not built yet (Design's comps, next PRs)

The group chat in the conference room (the room's bots gathering at the table, "everyone"), idle bots walking to the warehouse and break room, the Needs-you state, the Work lens when you look at a monitor for 0.8 s, themes (the office is Classic), the panel next to the room, spatial voice, Reduce Motion beyond holding one still frame, a third row for more than seven bots.
