# Dork Bot VR workspace: LOCKED

**Status: LOCKED 2026-12-02.** Design, issue #85 step 1 (Brennan: "a virtual workspace where my bots are there and I can chat with them"). Chief signs off as PO. Base: main fa31735. Refs #85 (the spike, step 2, is a separate PR).

Everything here is a mockup of a WebXR room opened in the Frame's Chromium, signed in like the app, sharing the app's client code. It uses the voice pipeline from #84 (push-to-talk, spoken replies, talking sprite, hands-free). Pixel bots and the four current themes (Classic, Terminal, Paper, Arcade) are unchanged. No app code, no new art.

All names, messages, times and work titles in the PNGs are **example data** (the roster and copy of the locked comps). Real data comes from Hermes: the bot list, rooms and the Work view.

## Mockups

| File | Shows |
|---|---|
| `01-overview.png` | The whole room from the middle (a 170 degree panorama, three straight-ahead views stitched; real view is what you see by turning your head). Nothing selected. |
| `02-talk-one.png` | Looking at design and talking to it: target chip, pointer ray, spoken reply with caption. |
| `03-group.png` | Talking to everyone (Ops room): members ringed, one voice at a time, who is busy. |
| `04-busy-status.png` | Looking at a busy bot (mobile): its status panel, the Work view rows. |
| `05-themes.png` | The same group scene in Classic, Terminal, Paper, Arcade. |
| `06-layout.png` | From above and from the side: every angle and distance below. |

Numbered badges in 02, 03, 04 match the legends under "How it works". Source: `src/` (HTML/JS, sprites generated from `lib/sprites.ts`, themes from `lib/themes.ts`; `node src/render.mjs && python3 src/stitch.py`; fonts are the theme comps' OFL fonts and are not committed).

## 1. The room

You stand or sit in the middle of a round room. The room never moves and never turns with you; it opens facing your heading when you enter. No walking, no teleport, no sliding.

Everything sits on spheres around your eyes, so sizes are angles (see 06). Distances and angles:

- **The Board** (the shared transcript, composer and controls): straight ahead, 1.8 m, 50 degrees wide x 30 tall, centre 12 degrees below the eye line (+3 to -27). One Board, always the same place. It shows the chat you are in: 1:1 with a bot, or a group room. It is the same transcript as the phone and desktop.
- **Front arc, 6 bots**: 2.4 m, 0.44 m sprites, +2 to -10 degrees, name and status plate under each (to -17). Azimuths: -32, +32, -47, +47, -62, +62. Slots fill from the centre outward in the app's bot list order (most recent first), so the bots you use most are nearest the Board. The Board covers +-25, the inner bots start at +-27: nothing hides behind it.
- **Loft, up to 4 more bots**: 3.0 m, same visual size as the front row, +7 to +17 degrees, azimuths -12, +12, -36, +36. More than 10 bots: the rest are reached by name or by the Board's bot menu (the same list as the app); no third row.
- **Floor**: a dark grid and a ring on the floor at 2.4 m, a soft disc in the bot's colour under each front bot. Nothing to walk on, nothing animated.
- **Status panel** (Section 4): opens over its bot at 2.0 m, 34 degrees wide.

Bots are the real pixel sprites (their saved character and colour), drawn with `Sprite` moods: idle, thinking, working, talking, done, error, sleeping. Names and status words are real text, never baked in. Nothing is text-only: a bot with no sprite does not exist.

## 2. Picking who you're talking to

One rule: **the target is sticky.** Your next words go to the target until you pick someone else. The Board always shows it in a **target chip** above its top edge: sprite + "Talking to design" (or "Talking to Ops room · 4 bots"). Nobody is picked when you enter: the chip says "Pick someone" and a press with no target sends nothing and shows "Look at a bot, or say its name."

Three ways to pick, any time, mixed freely:

1. **Point.** The controller ray lands on a bot (or the Board's room chip): ring appears; trigger-click sets it as the target. Pointing wins over everything else.
2. **Look.** The head-locked reticle (0.6 degrees, the only head-locked thing) rests on a bot for 250 ms: it gets a hover ring (a hint, not a pick). If you **press and hold to talk** while the ring is on a bot, that bot becomes the target. Looking away without pressing changes nothing.
3. **Say the name.** If the first word of what you say is a bot's name ("design, where are the comps?" or "hey design ..."), that bot becomes the target and gets the message (the name stays in the text). "Everyone" or "all" (or the room's name) picks the group. Matching is case-insensitive, whole word, first word only, so a name in the middle of a sentence never re-routes. No match: it goes to the current target, and the chip does a short "Sent to design" flash so a misheard name is visible.

In **hands-free**, looking away never changes the target (you'd lose the conversation by glancing at the Board). Only point or say a name.

Rings (shape not just colour; 5 pt line at 2.4 m): hover = thin ring, target = thick ring in the accent with a bg-colour gap, group member = thin ring in the accent; non-members and non-targets step back to 40 to 50 percent so the pick reads from across the room. Never dim below 35 percent.

Legend, `02-talk-one.png`: 1 pointer ray and ring on the bot; 2 target chip; 3 spoken reply caption; 4 your voice message, marked with a mic.

### Talking

- **Push-to-talk**: hold the controller trigger (or hold Space on the keyboard, as in #84) while a target is set or ringed; release to send. The Board's mic button does the same pointed at and held.
- States (each has a word and a shape, never only colour): *ready* (nothing), *listening* (level bars on the target's plate and in the Board field, mic button filled in the accent, "Listening... release to send"), *sending* (three dots in the field), *thinking* (bot sprite in `thinking` mood), *speaking* (sprite `talking`, speaker icon, caption), *hands-free listening again* (bars on the plate).
- **Hands-free** is a toggle on the Board header; while on, the target bot's plate shows the bars whenever it is listening. Turn off by pointing at the toggle, or by saying nothing for the app's own timeout (as #84 decides). The toggle and the speaker toggle sit on the Board next to the usual ⋯ (same three controls as the app header, 3.6 degrees each).
- Typing still works: the keyboard button opens the Frame's virtual keyboard (untested on the device); long reading and typing can also use the Dork Bot panel.

## 3. The group chat with everyone

The Board's chip is also the room picker: point at it for the list of rooms (the app's room list) plus "Everyone" (your default room when you have one; otherwise the last room used). Saying "everyone" or the room's name picks it.

- The Board turns into the room transcript: member names in their bot colour, @-mentions, the same per-member working strip as the app ("design is thinking · mobile is working"). Your voice message shows as text with a mic mark and goes to the room, so it shows on every device.
- **Members** get the thin ring. Non-members step back to 40 percent.
- **One voice at a time.** When several bots answer, replies are spoken in the order they finish, one after the other; the speaking bot's sprite talks and its caption shows. The Board's strip says who is speaking. Pointing at the speaking bot and clicking (or sending a new message) stops it, as in #84.
- Spoken replies come from the bot's position in the room (stereo panning); the spike checks that the headset browser can do it. If not, the voice is centred and everything else still works.
- Approvals ("Needs you") show the red badge on the bot's plate and the same approval card on the Board with Approve and Deny at 3.6 degrees. Saying "approve" is not in this design (needs a ruling).

Legend, `03-group.png`: 1 chip, picks the room; 2 members ringed; 3 caption of the bot speaking; 4 the busy strip.

## 4. The per-bot status panel (the Work view)

On every bot's plate: the name and one status word: Idle, Thinking, Working, Speaking, Asleep, Error, or the red **Needs you** pill. That is all you see until you ask for more.

**Open:** look at a bot for 0.8 seconds, or point and click it. The panel opens over the bot (2.0 m, 34 degrees wide, about 33 tall, centred on the bot's height), the other bots step back to 35 percent, and the bot's sprite is in the panel header in its mood. Close: look away 2 seconds, the X (3.6 degrees), or open another bot. The panel never opens by itself.

**Content is exactly the Work view's** (`app/work/[bot].tsx`, `lib/work.ts`), live while open:
- Header: "Working on: <title>" in the bot's colour (`workingOnLine`), only when it is busy with work the app did not start.
- Up to 3 rows, newest first. Each: title (2.0 degrees, one line), status (`statusLabel`: Working in the bot's colour, Done dim, Failed in `bad`), the last thing the bot said (one line, 1.6 degrees), who started it and when (`startedBy` + the time label, 1.6 degrees). Hermes does not say who started a session, so "who" is the source in words ("Terminal"), nothing invented.
- Empty: the Work view's own words, "Nothing yet. When <bot> works on something that wasn't started in the app, it shows up here." Error and loading: the app's `ErrorBanner` and `Loading` copy.
- Buttons (3.6 degrees tall): **Open work** (the Board shows that session's reading view, `app/work-session`), **Talk to <bot>** (sets the target and closes the panel), close.
- A note says what happens if you talk to a busy bot: "Anything you say to <bot> now waits its turn behind this run." (Hermes queues it, as in the app.) Push-to-talk to a busy bot works; the plate stays "Working".

Legend, `04-busy-status.png`: 1 header, what it is working on; 2 the Work rows; 3 buttons and the queue note. (The panel opens in front of the bot; the bot stays visible in the header.)

## 5. How text replies appear

- **On the Board, always, in full**: same transcript as phone and desktop, rendered with the app's Markdown (code blocks, links, steps chip). Nothing is only voice or only caption.
- **A caption over the speaking bot** (2.0 degrees text, 26 degrees wide, at most 3 lines, bot-coloured border, speaker icon): the first lines of the reply as it is spoken, with "More on the Board" when cut. It appears when the reply finishes (voice speaks finished replies), stays 8 seconds after the voice ends, then fades. With the speaker toggle **off** the caption appears when the reply finishes and fades after 8 seconds; the Board still streams text as it arrives.
- Code blocks and links are not spoken (#84): the caption says "Code on the Board" for a code block.
- Your own voice message: text on the Board (bubble, with the Terminal/Arcade theme's skin), marked with a small mic, after transcription. Transcription errors show the app's error card.
- A reply never covers the Board and never moves it. Captions can overlap a neighbour's headroom, not its sprite or plate.

## 6. Comfort

- World-locked everything. The only head-locked element is the 0.6 degree reticle. No head-locked panels, no follow-the-gaze panels.
- No locomotion, no camera motion, no parallax tricks, no vignette effects, no screen shake.
- Distances 1.8 to 3.0 m (one comfortable focus range). Reading zone +10 to -30 degrees vertically, +-30 horizontally (the Board). Head-turn range +-60. Nothing above +20 or below -40.
- Motion: sprite frames change every 140 ms (`FRAME_MS`), small areas only. No full-field flashes, no blinking above 1 Hz, rings do not pulse faster than 1 Hz. **Reduce Motion** (the app's rule): sprites hold one still frame, ring pulses stop.
- Brightness: the room is dark in all four themes (below). Dimming steps are 40 to 50 percent, never to black. Panels do not exceed Paper's capped white.
- Seated and standing both work; the room does not know which.
- Not designed (open on device): comfort over a long session, motion sickness thresholds, the headset's lens clarity at the edges. The spike does the first read-through.

## 7. Readability at distance, minimum sizes in VR

Text and targets are specified in **degrees**, so they hold at every distance. `size = distance x tan(angle)`.

| Element | Angle | at 1.8 m | at 2.0 m | at 2.4 m | at 3.0 m |
|---|---|---|---|---|---|
| Title (Board, panel, bot name 2.2 on plates) | 2.6 | 8.2 cm | 9.1 cm | 10.9 cm | 13.6 cm |
| Body (messages, rows, captions, composer) | 2.0 | 6.3 | 7.0 | 8.4 | 10.5 |
| **Minimum** (status words, times, meta, "More on the Board") | **1.6** | 5.0 | 5.6 | 6.7 | 8.4 |
| Button and hit target, height | 3.6 (never under 3.0) | 11.3 | 12.6 | 15.1 | 18.9 |
| Gap between targets | 1.0 | | | | |
| Reticle | 0.6 | | | | |

Rules:
- **Nothing under 1.6 degrees**, in any theme. The sizes in the mockups are these angles at the room's distances (bot plates are text at 2.4 m, so name 2.2 and status 1.7).
- No text on a bot's sprite; no text over the floor grid; text is on a solid or near-solid surface (card, never the room).
- A pointed-at control shows its pressed state on trigger-down, not just hover (a ray shakes).
- No hover-only information: everything hover shows, a click also shows.
- Long text: the Board scrolls with the stick or by pointing at the edge; "Jump to latest" is the app's JumpPill at 3.6 degrees.
- **These are design targets. The Frame's lens clarity and pixels per degree are not measured here.** The spike's test card (step 2) shows 1.4, 1.6, 2.0 and 2.6 degree text at 1.8 m and Brennan picks the smallest that reads. If 1.6 fails, the whole table scales together; the structure does not change.

## 8. Theme behavior

The room follows the Appearance setting like the rest of the app. Bots do not change in any theme.

- **The room itself is dark in every theme** (no white fills the headset): Classic bg `#0F1012`, Terminal `#050607`, Arcade `#120F24`; **Paper uses Classic's room colours** (`#0F1012` floor and sky) because a light theme would fill the headset with white.
- **Panels use the theme's tokens**: `card`, `border`, `text`, `dim`, `accent`, `raised`, `user`, the radii, fonts, caps and depth the app theme sets. Terminal: square corners, mono font, lowercase titles, your message as a rule with a prompt. Arcade: Silkscreen pixel labels in caps, 3 pt depth edge, cyan accent and pink "Needs you". Paper: white cards, serif titles, black bubbles, rounder corners, **capped at 86 percent brightness** in VR so they don't glare; check on device.
- Grid and ring on the floor use the theme `border` and `accent` at 40 percent.
- Light and dark text rules above stay: nothing under 1.6 degrees, bot-coloured text is darkened on Paper only if the app does it.
- A theme change in the app applies on the next room load (no live switch inside the room).
- No yellow or gold UI chrome in any theme (the one yellow in the mockups is inside the sprite art).

## 9. What this does not decide

For Chief: (1) whether the Dork Bot panel can stay open next to an immersive WebXR room (else "Open work" and typing use the Board only); (2) saying "approve" and "deny" for approvals; (3) Paper's 86 percent cap and the 8 s caption life are the first things to retune on the headset; (4) the exact spoken-name phrases ("hey design", "ask design to ...") beyond first-word matching.

Design-only: no new data, no changes to the sprites, no new colours (Paper's dimming is a multiplier, not a token).
