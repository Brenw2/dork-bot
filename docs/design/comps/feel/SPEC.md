# Feel pass: spec for Mobile (issue #111)

Design. Base: main 971939f. **Status: PROPOSED, waiting for Brennan's OK.** Mobile builds after the OK, not before. Comps: this folder (`f0` to `f8`, rebuild with `node docs/design/comps/feel/src/render.mjs`; bot comps also need `bots-render.mjs`, see section 10). Chief signs off as PO; Design gives PASS per PR against these comps, pinned to the head SHA.

All messages, names and numbers in the comps are example data. The bot named `assistant` shows as **Jeeves** (its sprite and colour are unchanged).

Platforms: iPhone, desktop and the Steam Frame (desktop build, 1280x800 floating panel) are equally in scope. The desktop comps are drawn on the Frame floors (K14: text 14+, targets 40+, 8 apart), so one comp serves both. iPhone keeps the 44 pt floor. Where a thing is iPhone-only (haptics, native sheets, long-press) the table says so.

This amends UI-KIT in three places (named below: K1, K4, K9). Everything else in the kit and the locked comps stays.

## 1. Teardown (comp `f0-teardown--sheet`)

- **Dork Bot today** is read from code on main, not from the running app: streaming renders each chunk whole (`components/Markdown.tsx:37`), tool runs are a filled pill "Used Trello · 2 steps ›" (`components/ChatStatus.tsx:107`), the only chat animation is the 150 ms Jump pill (`components/JumpPill.tsx:15`) plus the spinner and typing dots, no haptics (expo-haptics is not in `package.json`), long-press gives Copy and Select Text only (`components/MessageMenu.tsx`), the app opens on the bot list and a chat shows a centered spinner while history loads (`components/ChatView.tsx:75, 560`; AsyncStorage is used only by `lib/bots.ts`, `components/liveRuns.ts`, `components/roomsClient.ts`, `components/theme.tsx`, so transcripts are not cached).
- **Grok recording checked (2026-12-18).** Brennan's 66 s Duo recording and frames (`design-comps/grok-reference`, local, too big for GitHub) are now in. I checked the frames against f0. Nothing in the f0 rows changes: calm dark with one accent, no avatars per message, soft reply blocks, small pill for your messages, one rounded composer, a one-line live status under the last message. What the recording adds, and what Brennan likes, is the **bots as characters**: flat coloured mascots in the list, one big pinned tile for the main bot, a floating name pill, and the mascot beside the live line. Their mascots are flat blobs; the Chief tile's eyes differ between frames, so they probably animate the face a little, but a still frame cannot show that. We do not copy it; section 10 is our version, with real characters that have life.
- **The big apps** column is from my own use of ChatGPT, Claude and Grok, described as feel only, nothing copied.
- The "before" screens are the locked comps one folder up (`04-working-long--iphone`, `04-working--desktop`, `07-transcript--iphone`, `03-composer--iphone`). I did not run the live app.

## 2. Motion (comp `f6-motion--sheet`)

Tokens (one set, in `lib/motion.ts`, no literals in components):

| Token | Value |
|---|---|
| `dur.fast` | 120 ms (press fill, hover, chevron turn, action-row fade) |
| `dur.base` | 200 ms (bubble enter, expand/collapse, list insert, menu) |
| `dur.slow` | 320 ms (list reorder, sheet scrim) |
| `ease.out` | cubic-bezier(0.2, 0, 0, 1), for things entering |
| `ease.inOut` | cubic-bezier(0.4, 0, 0.2, 1), for things moving |
| `spring.sheet` | stiffness 300, damping 30, mass 1 (damping ratio 0.87, settles to 2% in about 270 ms, no visible overshoot) |
| exits | 160 to 240 ms, always shorter than the enter they undo |

**Send.** Your bubble fades in and rises 12 pt while scaling .96 to 1 (anchor bottom right), 200 ms `ease.out`. The list scrolls to the end in the same 240 ms. The field clears on the same frame. The thinking row (avatar + dots) fades in at 150 ms (200 ms). Light haptic (section 3). If the app is offline the bubble still enters, then shows the existing "Not sent" line.

**Streaming text (the important one).** Today a chunk lands whole, so the text jumps. New rule, in a `useSteadyText(streamedText, done)` hook:
- Incoming text goes into a buffer. A frame loop moves a `shown` length toward the buffer's length.
- Rate = max(60 chars/s, backlog / 0.35 s), capped at 600 chars/s. So a slow feed drips at 60/s (no stall then burst) and a fast feed is smoothed over about a third of a second.
- Only advance to the end of a word (whitespace or punctuation). Never show half a word.
- When the stream ends, drain the backlog in at most 300 ms. Never jump.
- Keep `StreamingMarkdown`'s rule: closed blocks formatted, the open block plain. The plain open block and its formatted version must use the same font, size and width, so closing a block never changes a line break. Reserve a code block's box at its first fence line.
- Scroll follow: while pinned to the bottom, set the offset every frame (no animation per chunk). If the reader has scrolled up, do not follow; show Jump to latest (150 ms fade, as today).
- Reduce Motion: keep the steady reveal, whole words, no per-word fade, no rise.
- Frame (Chromium): same hook; use `requestAnimationFrame`, no CSS transitions per word.

**Sheets.** In: `spring.sheet`, scrim 0 to .45 over 240 ms. Out: 240 ms `ease.inOut`, no bounce. Drag follows the finger; release past 40% of the height or faster than 800 pt/s closes. On iOS keep the native sheet presentation; this only applies to the custom ones. Desktop and Frame panels: fade + scale .98 to 1, 160 ms `ease.out`, scrim 160 ms.

**Lists.** Use `LayoutAnimation.configureNext({ duration: 200, create: opacity, update: easeInEaseOut, delete: opacity })` or Reanimated layout transitions, one rule for all lists.
- Insert (a chat, a bot, a routine row): height 0 to full over 200 ms `ease.out`, content fades in after 60 ms.
- Delete: fades and slides 24 pt, 200 ms; neighbours close the gap over 220 ms `ease.inOut`.
- Reorder (a bot moves up when a message arrives): one 320 ms `ease.inOut` move. No flash.

**Press.** Rows and menu items: fill to `raised` on pointer-down, 120 ms fade out. Round buttons (Send, Stop, mic, plus): scale .94 in 80 ms, back in 160 ms. No other press motion.

**Reduce Motion** (`AccessibilityInfo.isReduceMotionEnabled`, already read in `BotSprite` and the spinner; move it to one hook): no rise, scale, slide, spring or reorder travel. Every enter and exit becomes a 120 ms cross-fade. The live tool line shows a static "..." instead of the spinner. Haptics are unaffected.

## 3. Haptics (comp `f7-haptics--sheet`)

iPhone and Duo only, through `expo-haptics`. Desktop: none. Frame: none for now (controller haptics through WebXR are not designed). It follows the system Haptics switch; no setting of ours. One buzz per action, nothing within 150 ms of another.

| Tap | Buzz |
|---|---|
| Send | `impactAsync(Light)` when the message is accepted, not on touch-down |
| Stop | `impactAsync(Medium)` |
| Approve (once, in this chat, always) | `notificationAsync(Success)` on send |
| Deny | `impactAsync(Medium)` (a choice, not an error) |
| Long-press a message | `impactAsync(Medium)` at 350 ms as the menu opens |
| Any Copy | `impactAsync(Light)` with a "Copied" toast |
| Mic hold | `impactAsync(Light)` at 0.4 s when listening starts, and on release; shorter taps none |
| A bot needs you (chat on screen) | `notificationAsync(Warning)` |
| A turn fails (chat on screen) | `notificationAsync(Error)` |
| Pick a chat, chip or model | `selectionAsync()` |

Never: streaming, scrolling, typing, back, sheets opening or closing, a reply finishing, routine cards, anything on a timer. Switches, pull to refresh and sheet drags already buzz by themselves; add nothing.

**Needs a build.** `expo-haptics` is a native module and is not a dependency today, so this ships with the next TestFlight build. Timing is Brennan's call; Mobile should not start a release for it.

## 4. Clean-up (comps `f1-chat--iphone`, `f1-chat--desktop`)

The goal is fewer boxes and one accent. Concretely, on the chat screen and the bot list:

1. **Header (amends K1).** `[back] [avatar 28 + name 16/20] [⋯]`. The ⋯ loses its ring (bare 24 icon, 44 hit; desktop and Frame 40 box). The second line (model, `gemma4:31b · Dork`) goes: it shows only as one dim 12/16 line for state ("Reconnecting...", section 6) or as the existing model-problem banner. The Chats icon leaves the header; "Chats..." becomes the first item of the ⋯ menu (and a chat is still reachable from the bot sheet). Back and ⋯ are `dim`, not the bot colour. No bottom hairline unless content is scrolled under the header (then a 0.5 pt `border`).
2. **One accent (amends K4).** The bot's colour is used only for: your bubble fill (`mix(.30)`), the Send button, links, the avatar disc. Everything else interactive is `text` or `dim`. App-level screens keep `colors.accent`. In the bot list, the header icons are `text` (not purple).
3. **Tool line (amends K9 chip).** No pill, no fill (section 5).
4. **Composer.** Field fill `card` only, no hairline; the + is a bare 20 icon (44 circle hit, no fill). Everything else about the composer (K13, K15) is unchanged.
5. **Bot list.** Remove the › on rows (the row is obviously tappable). Keep the inset hairline between rows.
6. **Spacing.** Between your message and its answer 16 (was 12 to 16, make it 16 everywhere); between turns 24 (was 20); between paragraphs in a reply 12 (was 10); tool line to reply text 8; reply text to its action row 0 (the row has its own 40 height). Side margins 16 stay. Timestamp stamps appear only after a gap of 30 minutes or more, 12/16 `dim`, no bold part.
7. **Keep as is:** approval card border (it needs attention), code block box, error card, the Needs you badge, bubbles r18.

## 5. Tool steps (comps `f2-*`)

One text line above the answer, no pill, no fill, 14/20 `dim`, tabular figures (the seconds do not shift the layout), 28 tall with hit slop to 44 (Frame 40).
- **Live:** spinner 12 + `Working · 12 s` + `· <current step name>` (the name is dim at 72% and truncates). Ticks every second. No typing bubble while this line shows. Tap opens the steps so far.
- **Done:** `Worked for 40 s · 6 steps ›`. One step: `1 step`. 60 s or more: `2 min 10 s`. Collapses by itself when the first answer text arrives. Never auto-opens.
- **Failed step:** `Worked for 40 s · 6 steps · 1 failed`, "1 failed" in `bad`.
- **Duration source:** Hermes's tool start and finish times when it sends them (first start to last finish). If it does not, count the wall clock on this device while the run is live and keep that number. If neither is known, drop the duration and show `6 steps`. Never invent a number. A step's own duration on the right shows only when Hermes sent it.
- **Expanded (tap):** chevron turns 90 degrees (120 ms), the list opens over 200 ms. Steps indent 10 under a 1.5 pt `border` rule, rows 30 tall, 14 text, check or `close` icon 12 (red when failed). Tap a step for its output: 12.5 mono in the `code` box, 12 lines max (as today).
- Same behaviour on desktop and Frame; click, never hover-only.
- Reuses today's `Activity` and `activityLine()`; the change is the copy, the pill removal and the timer.

## 6. Launch (comp `f5-launch--sheet`)

- **Open to the last chat**, from a device cache, no spinner. Route straight to the last open chat (bot and chat id); Back goes to the bot list. On a desktop or Frame wide window the same chat opens in the right pane.
- **Cache:** the last 50 messages (text, tool-line counts and durations, no images) of each chat opened in the last 30 days, in app storage, keyed by chat id. The bot list roster is cached the same way (`lib/bots.ts` already uses AsyncStorage; Mobile to check what it stores). Cleared on disconnect, on deleting a bot, and on deleting a chat. It is a local copy of what Hermes already holds, nothing new leaves the device.
- **Timing:** first frame with content within 300 ms of launch (cache read, not network). Launch screen is the app background `#0F1012` with nothing on it, so there is no white flash and no logo to wait on.
- **Silent reconnect:** reconnect in the background. At 3 s with no link, show one dim line "Reconnecting..." in the header's second line. At 8 s show the existing connection banner with Try again (K10). No other loader, ever, in a chat.
- **Merging:** match by message id; messages already on screen are not redrawn or re-keyed. New ones append with the insert motion only if the reader is at the bottom; otherwise the Jump pill shows and nothing moves. No scroll jump on reconnect or on return from the background.
- **Nothing cached** (first run, or cleared): header and composer show at once and the transcript is empty; no centered spinner (this replaces `Loading` at `ChatView.tsx:75, 560`).

## 7. Per-message actions and search (comps `f3-*`, `f4-*`)

**Under a reply** (`f3-actions--*`): a row of 20 icons in 40 boxes (iPhone hit slop to 44; Frame boxes 40 with 8 between): Copy, Read aloud, Share, Regenerate. Always shown on the latest reply. Older replies get Copy, Read aloud, Share (no Regenerate), through:
- iPhone: long-press (350 ms, medium buzz), the message lifts and a menu shows Copy, Read aloud, Share, Select text (and Regenerate on the latest). Use the system context menu; Select Text keeps today's `select-text` sheet.
- Desktop and Frame: the row shows on hover, on keyboard focus, and after a click on empty space beside the text (which pins it), so it is reachable by click and never hover-only (K14). Dragging to select text must keep working, so the pin click must ignore drags.
- **No Share on desktop or Frame** (copy, read aloud, regenerate only).
- **Read aloud** speaks that reply with the current voice (K15). While it plays the speaker becomes `stop`.
- **Regenerate** (latest reply only) sends the same user message again. The new answer appends below; the previous one collapses to a single dim line "Earlier answer ›".

**Edit** (`f3-edit--iphone`): your **last** message only (long-press, or hover pencil on desktop and Frame). It drops into the field with a bar "Editing your last message ✕". Sending replaces that turn: the old pair dims (38%) with "Will be replaced when you send" until the send is accepted, then goes. Older messages are not editable (no branching).

**Search** (`f4-*`):
- In a chat: ⋯ menu, "Search in chat". The bar replaces the header (field, Done); a footer shows "2 of 5" with up and down (44). Current match silver fill (#E8EAED, ink text), others `#4a4f5a`. Desktop and Frame: a find bar at top right (420 x 48), Ctrl/Cmd+F, also reachable from the ⋯ menu so the Frame can click it.
- Across chats: on the bot list, pull down to reveal the search field (as Messages). Results are grouped by bot; tap opens the chat at the match. Desktop and Frame sidebar: a 40 tall "Search chats" field, Ctrl/Cmd+K.
- Scope: messages stored on this device (the cache from section 6, plus chats you have opened). Say so in the empty state: "Searches chats on this device."

## 8. Open questions (Chief to take, not Brennan)

1. **Edit and Regenerate need Hermes.** I do not know if the Hermes API can drop or replace a turn. If it cannot, Regenerate is just "send again" (as specced, previous answer collapses), and Edit becomes "send as a new message" with the old pair left in place. Mobile or Schedules to confirm before building either.
2. **Search scope.** Server-side search across all history needs Hermes support. This spec is device-only.
3. **Duration source** (section 5): does the tool event carry timestamps?
4. **Haptics build:** the new native dependency means a TestFlight build; Brennan decides when.
5. **Bot characters (section 10):** (a) Which bot is pinned as the main tile: the user's pick, first bot until then? (b) Rive editor seat for authoring the 8 characters x 17 looks: money, Brennan's call. (c) Rive adds a native module, so a TestFlight build, same as haptics: bundle them? (d) Is there a Hermes status string (like \"Checking the dashboard build\") or only tool names? The comps use the tool label we already show; I did not invent a human line.

## 9. Done when (for Mobile's PRs)

Each change in its own PR, each with Design PASS pinned to the head SHA. Checks Design will run:
- Strict RGB diff of chat, bot list and composer against these comps on iPhone 393x852 and desktop 1280x800, plus the Frame 1280x800 posture (14 px text, 40 px targets, 8 px gaps) via `test-layout.mjs --only frame`.
- 44 pt (iPhone) and 40 px (Frame) targets on every new control; no hover-only paths.
- Reduce Motion on: every enter and exit is a 120 ms fade, no spinner, steady reveal still works.
- Streaming: a recorded feed at 5, 60 and 400 chars/s plus a burst, checked frame by frame for no line-break change when a block closes, no half words, and no jump at the end. A fixture test on `useSteadyText` (rate, word boundaries, drain at the end).
- Haptics: unit test that every call is in the table in section 3 and none in streaming, scroll or timer code (source scan, in the style of the K guards).
- Launch: kill the app, relaunch with the network off; the last chat is on screen with no spinner within 300 ms.
- Guard tests: no `Loading` import in `ChatView`; no `Pressable` pill for the tool line; no hex literals (G5).

Order I suggest to Chief: (1) tokens + Reduce Motion hook, (2) tool line, (3) clean-up, (4) send and streaming motion, (5) actions and search, (6) launch and cache, (7) haptics with the next build, (8) bot characters, after the Rive spike in section 10 passes.

## 10. Bot characters with life (comps `f8-*`, previews in `anim/`)

Brennan, 2026-12-18: he likes that Grok gives each bot a mascot, a big tile for the main bot and the mascot beside the live line. Do not copy it. Make ours cooler and more lifelike than today's small pixel sprites: each bot keeps its own character and colour, and the same characters appear in the VR office.

**What is in this PR.** Portraits and loops rendered from the real VR office bots (`docs/design/vr-office-set/bots/*.glb`, the same rig, eight characters) with a behaviour layer I wrote: `src/bots-life.mjs` (states, blinks, fidgets, look-at, effects), `src/bots.html`, `src/bots-render.mjs` (stills and GIFs; `node docs/design/comps/feel/src/bots-render.mjs stills|gifs`). They show personality and timing. They are not Rive output.

| Comp | Shows |
|---|---|
| `f8-states--sheet` | Eight states x ten example characters (alien, cat x2, bear, bunny, frog, owl, slime, ghost, robot), example colours |
| `f8-bots--sheet` | The state table: when it plays, motion, effect |
| `f8-bots-where--sheet` | Sizes and where they live; one-world rules |
| `f8-tech--sheet` | Rive vs Lottie vs 3D, with the pick and the gate |
| `f8-list--iphone`, `f8-list--desktop` | Pinned main bot tile, list rows, chat header, live status line |
| `f8-chat-live--iphone`, `f8-chat-done--iphone` | Working (live line) and done |
| `anim/f8-<state>.gif` | One loop per state, ten characters side by side. `f8-done` is one 2.6 s play |
| `anim/f8-life.gif` | Idle life: breathing, blinks, fidgets, and everyone glancing at a new message (lower right) at 5.2 s |
| `anim/f8-turn.gif` | One turn as the live status line: idle, thinking, working, talking, done, idle |

### 10.1 States (all in `f8-bots--sheet`)

Idle, Thinking, Working, Talking, Done, Needs you, Error, Asleep. Today `Mood` (`lib/sprites.ts`) has idle, thinking, working, talking, done, error and sleeping, and `moodFromChat` returns only idle, thinking, working, talking and error. So Done (play once when a run ends) and Needs you (the existing approval and Needs-you badge) are new mappings, and Asleep is the existing `sleeping` (held, offline, key rejected). Same state names in the VR set.

Idle life sits under every state: breathing, blinks (2.8 to 4.6 s, offset per bot so a list never blinks in unison), a fidget slot every 4.5 s. When a message lands (yours or the bot's) the eyes lead to it in 180 ms and the head follows 120 ms later. Each bot's phase is seeded from its name, so the same bot always has the same rhythm.

### 10.2 Where they live (`f8-list--*`, `f8-bots-where--sheet`)

| Place | Size | Notes |
|---|---|---|
| Pinned main bot tile (top of the list; iPhone and desktop sidebar) | 88 pt on a 112 tall card; sidebar 64 pt on 92 | Replaces that bot's row. The card fill is a 16% tint of the bot colour fading to `card`. Shows the live state; the preview line becomes the live line while it runs |
| Bot row | 52 pt iPhone, 40 desktop and Frame | Disc tinted 18% of the bot colour, as today. The bust pops out of the top edge; iPhone row height 76 to 82, first row after the tile gets 16 pt more |
| Chat header | 28 pt iPhone, 32 desktop and Frame | Plays the state. Replaces the header sprite. No model line (section 4) |
| Live status line under the last message | 36 pt bust, 44 tall line, text 15/20 dim, tool label from the event (section 5) | The bot replaces the spinner. One line, no pill, no fill. Plays only while that chat is on screen |
| Look sheet (`app/look/[bot].tsx`) | 96 pt | Tap a state chip to preview it |
| Notification avatars | still | The idle or Needs-you portrait; no animation |

Text in the live line is the tool event label we already show (for example "Trello: read card" and its duration). I did not invent a plain-language status string. If Hermes sends one, use it.

### 10.3 Technology: pick Rive, with a gate (`f8-tech--sheet`)

Pick: **Rive.** A state machine per character with one input per state, plus numbers for look-at and mouth-open; a small file; recolour at runtime from the bot's colour slots; a web runtime for the desktop and Frame builds, a native runtime for iPhone (`@rive-app/react-native`, needs Expo SDK 53+ and iOS 15.1+, we are on SDK 58; I checked that against Rive's docs, not on this repo). Lottie has no state machine in the classic player, so the state logic would be hand-written segment playing. A 3D render matches the VR bots exactly but needs one GL context per list item or a shared overlay that tracks scrolling, which is the wrong shape for 20 bots on a phone.

Cost and risk, stated plainly:
- Rive is a **native module**: development build, TestFlight build, not Expo Go. Brennan decides when (same decision as haptics).
- Authoring needs the Rive editor: 8 characters x 17 looks as one rig with colour slots (BODY, BODY_LIGHT, BODY_DARK, matching the VR material slots). Editor seat is money: Brennan's call. I cannot author `.riv` files from here.
- "Same as the VR office" means the same characters, proportions, colour slots, state names and behaviour, redrawn in 2D. Not the same mesh. The VR glTF has 5 clips (idle, working, talking, needsYou, listening) and aliases thinking, done, error and sleeping onto them; `bots-life.mjs` is the reference to give the office bots the missing four and the blink and fidget layer.
- I could not run Rive, so 60 fps is unproven.

**Gate (Mobile's first step, before any other bot work):** one character, 20 instances, on an iPhone and on the Frame, scrolling the list: 60 fps held, Reduce Motion pauses, idle CPU under 10%. If it fails, fallback: keep the 3D set as master, ship baked flipbooks rendered from the GLBs by this folder's script (recoloured in a shader) for list rows, and animate only the header, tile and status line.

### 10.4 Performance and Reduce Motion

- Only on-screen bots animate, at most 8 at once (nearest the top first). The rest hold their idle frame. Hold frames while the list is scrolling fast, the app is backgrounded, Low Power Mode is on, or Reduce Motion is on.
- Reduce Motion (the single hook from section 2): every state holds the first frame of its loop, so Thinking still shows its dots, Needs you its "!", Error its smoke, Asleep its "z". No hop, shake or travel. A state change is a 120 ms cross-fade.
- Done plays once (2.6 s), then the bot is idle; do not replay it when you scroll back to the chat.
- Error rests slumped after 30 s. Needs you loops until answered.
- Never play a sound; haptics are unchanged (section 3).
- Every bot keeps an accessibility label with its state ("Jeeves, working"), and the animation is not the only carrier of state: the text line and badges stay.

### 10.5 Done when (Design checks on the PR)

- Spike PR passes the gate in 10.3 with numbers (fps, CPU) from an iPhone and the Frame, not only the simulator.
- Each state matches `anim/f8-<state>.gif` in pose, timing (loop length, tap rate, blink spacing) and effect; Reduce Motion holds frame 0 and the effect glyph still shows.
- Sizes and discs match `f8-list--iphone`, `f8-list--desktop`, `f8-chat-live--iphone`, `f8-chat-done--iphone` by strict RGB diff on 393x852 and 1280x800 (Frame posture: 40 px targets, 8 px gaps).
- A list of 20 bots: at most 8 animating, blinks not in unison (two bots never blink on the same frame more than 1 time in 10).
- Colour: a bot's saved colour recolours the three slots; checked on all 11 palette colours.
- Guard tests: no hex literals outside the character asset and `lib/theme.ts` (G5); every state has a Reduce Motion frame; `moodFromChat` covers Needs you.
