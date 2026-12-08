# Dork Bot VR office: LOCKED

**Look superseded 2026-12-07 by `../vr-office-set/` (issue #100, waiting for Brennan's OK): faithful office-set room, 3D bots, resizable floor plan. The interaction rules below stay.**

**Status: LOCKED 2026-12-03, waiting for Brennan's OK on the screenshots.** Design, issue #85 step 1, third round. Round 1 was bots floating in a half circle (Brennan did not like it). Round 2 was a plain pixel office. Round 3 (this one) keeps the office and themes it as a small paper-company branch, a nod to a well-known TV office, as Brennan asked on #85. Chief signs off as PO. Base: main fa31735. Refs #85. The WebXR spike (step 2) starts only after Brennan says OK, and is a separate PR.

**Rules for the nod:** original art only. No logos, no show names or trademarks on any sign, no actor likenesses, no copied props. The signs say plain words (Reception, Manager, Conference, Break room, Warehouse). The bots keep their own pixel sprites.

It is a WebXR office opened in the Frame's Chromium, signed in like the app, sharing the app's client code. It uses the voice pipeline from #84 (push-to-talk, spoken replies, talking sprite, hands-free). Pixel bots and the four current themes (Classic, Terminal, Paper, Arcade) are unchanged. No app code, no new bots.

All names, tasks, messages and times in the PNGs are **example data**. Real data comes from Hermes: the bot list, the rooms, and the Work list (the Work view's source, `lib/work.ts`).

## Mockups

| File | Shows |
|---|---|
| `01-overview-birds-eye.png` | The whole office from above: 7 desks (six open plan, one in the glass manager office), reception, conference room, break room, warehouse, entrance, teleport pads, an idle bot walking to the warehouse. |
| `02-overview-first-person.png` | Standing at the entrance: reception in front, open plan behind it, glass rooms to the sides, drop ceiling and fluorescent panels. Your panel is open at your hip. |
| `03-talk-at-desk.png` | At design's desk: the target (sign), the speech bubble, the panel. |
| `04-meeting-table.png` | A group chat: the Ops room bots at the conference table, one speaking. |
| `05-busy-monitor.png` | Looking at a busy bot's monitor: it opens into the bot's Work list. |
| `06-themes.png` | The whole office from the entrance in Classic, Terminal, Paper, Arcade. |
| `07-sizes.png` | Side view and numbers: angles, distances, text sizes (computed from the layout, not typed). |

Source in `src/` (HTML/JS; sprites from `lib/sprites.ts` and themes from `lib/themes.ts` via `gen-bots.mjs` and `gen-themes.mjs`; render with `node src/render.mjs && python3 src/stitch.py`). Fonts are the theme comps' OFL fonts and are not committed.

## 1. The office

A 16 x 12 m pixel-art office with a 3 m drop ceiling. You enter at the front (z = 0, x = 0). Layout, in metres (x right, z away from you):

| Place | Where | What is in it |
|---|---|---|
| **Reception desk** | Just inside the entrance, x 0.5 to 2.7, z 2.7 | A 1.05 m counter with a phone, mug, plant and chair. A landmark: **no bot is assigned to it**. Sign "Reception". |
| **Open plan** | Centre, z 4 to 9.5 | Six desks in two staggered rows with 1.15 m cubicle dividers at each side, plants, a water cooler. |
| **Manager office** | Back left corner, x -8 to -4.4, z 8.2 to 12 | Glass walls with half-drawn blinds, a door gap, a rug, a plant, a shelf. **Chief sits here.** Sign "Manager". |
| **Conference room** | Left front, x -8 to -3.8, z 1.4 to 5.6 | Glass walls (door gap on the aisle side), a 3 x 1.1 m table with 8 chairs. The group chat happens here. Sign "Conference". |
| **Break room** | Right front, x 4.6 to 8, z 1 to 5.4 | Vinyl floor, half wall with a doorway, counter, coffee maker, fridge, a table with mugs. Sign "Break room". |
| **Warehouse** | Back right, x 4.6 to 8, z 6.8 to 12 | Concrete floor, low wall with a wide opening, pallet racks with boxes, a roll-up door, a stool. **The idle bots' spot.** Sign "Warehouse". |

Finish: beige two-tone carpet tiles, drop-ceiling tiles (0.6 m) with fluorescent panels (1.2 x 0.6 m), plants, mugs, paper trays. The room is lit evenly and nothing animates in the walls, floor or lights (the panels do not flicker).

**One desk for each real bot, and only real bots: assistant, chief, design, homelab, mobile, schedules, systems.** Front row (z = 5.2, x = -2.6, -0.4, 1.8): schedules, homelab, systems. Back row (z = 8.4, x = -1.5, 0.7, 2.9): design, mobile, assistant. Chief: x -6.2, z 10.6, in the manager office. The back row is shifted 1.1 m so no desk hides another from the entrance. Desk: 1.8 x 0.8 m, 0.74 m high.

Each desk has:
- **The bot**, a real pixel sprite (its saved character and colour), 1.0 m tall, on the chair at the desk.
- **A monitor**, 0.8 x 0.5 m on the desk, facing the room. It shows the Work view's current line: "Working on" and the task title, plus the status pill (Working, Thinking, Idle, Asleep, Error, or the red **Needs you**). No work: "Nothing in Work" (the Work list is empty for a bot that is only chatting, as in the app). A lamp on top of the monitor shows the same state from across the room: the bot's colour (working), dim (thinking), red (needs you), grey (idle, asleep).
- **A name sign** hung from the ceiling on two rods: the bot's name with its colour edge, letters 0.25 m (1.6 degrees at 8.9 m, so every open-plan sign is readable from the entrance; chief's, 11 m away, shows as a shape until you walk closer). Front-row signs hang at 1.9 m, back-row at 2.45 m, so they never stack. A red "!" dot on the sign when it needs you.
- **A keyboard, a mug and a paper tray**, generic.
- **A teleport pad**, a floor ring 1.4 m in front of the desk's front edge, centred on the desk.

Desk positions are fixed. The first-person render (02) and the plan (01) are the layout truth. More than 7 bots: Chief to rule where desks go (section 11); the open plan has room for a third row.

## 2. What the bots do

Every state has a sprite mood from `lib/sprites.ts` (the app's own animation, 140 ms a frame) and a place.

| State | Bot | Monitor | Lamp / sign |
|---|---|---|---|
| Working | Sits at the desk and types (`working` mood) | Task title, "Working" pill in the bot colour | Bot colour |
| Thinking | Sits, dots over its head (`thinking`) | "Thinking" | Dim |
| Idle | Stands by the desk, stretches, or walks to the break room or the warehouse and back (`idle`). The chair is empty. | "Nothing in Work", "Idle" | Grey |
| Needs you | Sits and waits (`idle`) | Task, red "Needs you" | Red lamp, red "!" on the sign |
| Asleep | Dozes at the desk, z's (`sleeping`) | Screen off, "Asleep" | Grey |
| Error | Shakes, "!" (`error`) | The failed task, "Error" | Grey |
| Done | Hops, sparkles for 4 seconds (`done`), then idle | Task, "Done" | Grey |
| Speaking | Turns to you, mouth moves (`talking`), speech bubble | Unchanged | Unchanged |

Idle wandering is slow (walking pace, 1 m/s), through the aisles and doorways only, never through you, never into glass or walls. Idle bots favour the warehouse (a back-area spot, as Brennan asked) and sometimes the break room; chief stays in the manager office. With **Reduce Motion** on (the app's rule) bots hold one still frame, do not wander, and teleport nothing: they stay at their desks. Moods come from the same data as the app (`useBotMood`, `lib/busy.ts`).

## 3. Getting around

- **Teleport pads** are the comfort default: one at each desk (1.4 m from the desk's front edge), one in the conference room, one in the break room, one in the warehouse, one at the entrance. Point at a pad and confirm; you arrive facing the desk or the table. Pads are floor rings in the theme accent at 70 percent, 0.76 m across. Chief's pad is inside the glass office (the door gap is 0.8 m wide).
- **Walking** (room-scale) and the Frame's standard stick locomotion also work; this design does not change them. Teleport is what the mockups assume. No sliding camera, no head bob, no forced turns.
- Glass is only for looking through: you see the bots in the conference room and the manager office from the aisle. Walls and glass are not walkable; the Frame's own boundary and collision rules apply.
- From a pad the monitor is 1.69 m away (07), which is what makes its text 2.0 degrees. From the entrance you can see sprites, lamps and signs, not monitor text: walk closer to read.

## 4. Talking to a bot

**Go to its desk and talk.** Talk mode (#84) targets one bot at a time:
1. **The bot you face.** Look at a bot (or its monitor or sign) for 250 ms and it becomes the target. Facing means within 20 degrees of where you look and within 3 m.
2. **Else the nearest bot** within 2.5 m. Standing on a desk's pad makes that desk's bot the target with no looking needed.
3. **Saying a name** overrides both: if the first word of what you say is a bot's name ("design, where are the comps?" or "hey design ..."), that bot becomes the target and gets the message (the name stays in the text). Case-insensitive, whole word, first word only, so a name inside a sentence never re-routes. No match: it goes to the current target, and the bot's sign flashes "Sent to design" so a mishearing is visible.

The target is shown on its **name sign** (thick accent edge, `03-talk-at-desk.png`). Nobody is the target when you enter; pressing talk with no target does nothing and shows "Face a bot, or say a name" in your panel.

- **Push-to-talk**: hold the controller trigger (or hold Space, as in #84), release to send. Your words show as text in your panel with a small mic mark, so they land in the chat on every device. In hands-free (#84) the target stays fixed until you walk to another desk or say another name; looking around never changes it.
- **Replies are spoken** (per-chat speaker toggle in the panel, as in #84). The bot turns to you, its sprite plays `talking`, and a **speech bubble** over its head (bot-colour edge, speaker icon, text at 2.0 degrees) shows the first lines. It appears when the reply finishes, stays about **8 seconds** after the voice ends, then fades. Long replies end with "Full reply in your panel". Code blocks and links are not spoken (#84); the bubble says "Code in your panel".
- **The text always lands in the chat**: the full reply is in the chat in your panel, as on phone and desktop. Nothing is only a bubble or only voice.
- With the speaker off, the bubble still appears for 8 seconds when the reply finishes.
- The voice comes from the bot's desk (stereo position) where the headset browser allows it; the spike checks. If not, it is centred and nothing else changes.

## 5. The group chat (conference room)

Walk or teleport into the **conference room**, or say **"everyone"** (or the room's name) from anywhere. The target becomes your default Hermes room (the last room you used, else the first) and **the bots in that room gather** at the table: they walk over and sit on the far side of the table, facing you (about 4 seconds; with Reduce Motion they appear there). Bots not in the room stay at their desks. The rug trim lights in the accent while a group chat is the target. The glass lets you see the room from the aisle.

- Your panel becomes the room chat: member names in their bot colour, @-mentions, and the same per-member working strip as the app ("design is thinking · mobile is working").
- **One voice at a time.** When several bots answer, replies are spoken in the order they finish; the speaking bot has the speech bubble and `talking` mood. Sending a new message or clicking the speaking bot stops it (#84).
- A busy bot still gathers; its monitor keeps showing its work at its empty desk (mobile in `04`).
- Pick a different room: the room list is in your panel (the app's list). Saying a bot's name from the conference room talks to that bot alone; the others sit back down after 30 seconds of no room messages.
- Same rule for text replies: the full text is in the room chat; bubbles are 8 seconds.

## 6. A busy bot's monitor (the Work view)

The monitor is a glance. **Look at it for 0.8 seconds** (or point and click it) and it opens a **Work lens** over the monitor: the bot's Work list, live while open (`05-busy-monitor.png`).

Content is exactly the Work view (`app/work/[bot].tsx`, `lib/work.ts`):
- Header: the bot with its mood, "Working on: <title>" (`workingOnLine`) in its colour, only when it is busy with work the app did not start.
- Up to 3 rows, newest first. Each row: title (2.0 degrees, one line), status (`statusLabel`: Working in the bot's colour, Done dim, Failed in `bad`), the last thing the bot said (1.6 degrees, one line) and who started it and when (`startedBy` and the time label; Hermes does not say who started a session, so "who" is the source in words, "Terminal").
- Empty, loading and error use the app's own wording and components.
- Buttons, 3.6 degrees tall: **Open work** (opens that session's reading view in your panel, `app/work-session`), **Talk to <bot>** (sets the target), close. A note: "Anything you say to mobile now waits its turn behind this run." (Hermes queues it, as in the app.)
- Closes after 2 seconds of looking away, with the X, or when you open another. It never opens by itself and does not follow you.

## 7. Your Dork Bot panel

The panel is the **Frame's own Dork Bot window** (docs/FRAME.md, 1280 x 800): the app's desktop layout, signed in, bot list hidden here. It can stay open next to you anywhere in the office. The office does not draw it, move it or resize it; you place it with the Frame's own controls. The mockups show it low at your hip (02) or to the side (03, 04) so it never covers a desk or a bot.

- The chat, composer, mic, speaker and hands-free toggles are the app's (#84), at the app's sizes.
- **Approvals stay a tap, never by voice.** A bot that needs you shows the red "Needs you" pill on its monitor and a "!" on its sign; the approval card with Approve and Deny is in your panel, tapped with the ray (44 px buttons per UI-KIT K14). Saying "approve" does nothing.
- Typing uses the Frame's virtual keyboard (untested on the device).
- Reading size: the panel's text is set by the app (14 px minimum, 16 px messages, UI-KIT K14), so its angular size is set by how large you make the panel. At 1.2 m, a panel 0.95 m wide shows 16 px text at about 0.6 degrees; the office's own text is 1.6 degrees and up. Make the panel bigger or use zoom (Ctrl +) if it is hard to read. Chief: this decides whether the K14 14 px floor should become a zoom default on the Frame (issue #86).

## 8. Comfort

- Everything is **world-locked**. Nothing follows your head. The only exception is a 0.6 degree reticle, shown only while Talk mode is on.
- No camera motion you did not start, no forced turns, no vignette effects, no screen shake. Teleport is instant; the Frame's own comfort options apply to everything else.
- Distances 1.4 to 5 m for text you read closely (signs are the exception, see section 9). Reading zone: +25 to -30 degrees vertical (07). Desk signs at +22 degrees at the pad; area signs hang at 2.85 m and are read from the aisle. Nothing above +30 or below -40.
- Motion is small sprites only (140 ms frames). No full-field flashes, nothing blinking over 1 Hz. Reduce Motion: see section 2.
- The room is evenly lit by the ceiling panels (static, no flicker); dim in Classic, Terminal and Arcade. Paper's room is light and **capped at about 90 percent brightness** (nothing pure white; the panel is the app's own Paper and is the brightest thing).
- Seated and standing both work: pads and the 1.55 m eye height are only layout assumptions. The room does not know which you are.
- Not measured (device only): comfort over a long session, how clear 1.6 degree text is on the Frame's lenses, edge clarity, whether walking feels better than teleport.

## 9. Readability and minimum sizes in VR

Text and targets the office draws are specified in **degrees**: `size = distance x tan(angle)` (07 has the table for this layout).

| Element | Angle | Where it is read |
|---|---|---|
| Title (lens header, bot name in the lens) | 2.6 | lens at 1.1 m |
| Body (task title on the monitor, bubbles, lens row titles) | 2.0 | monitor 1.69 m from the pad: 6 cm letters; bubble about 7 cm |
| **Minimum** (status words, "Working on", times, last lines, "Full reply in your panel") | **1.6** | monitor: 4.8 cm |
| Buttons and hit targets (height) | 3.6, never under 3.0 | lens buttons 7 cm tall at 1.1 m |
| Space between targets | 1.0 | |
| Sign letters (desk and area signs) | 0.25 m: 1.6 degrees at 8.9 m | every open-plan desk sign reads from the entrance (8.6 m at the farthest) |

Brennan's floors for #85 (text 12 px, hit 32 px) are met: the panel is the app's own (14 px text, 44 px buttons, UI-KIT K14), and everything the office draws is sized in degrees (1.6 minimum, buttons 3.6 tall) which is larger than 12 and 32 px at the Frame's reading distances.

Rules:
- **Nothing under 1.6 degrees** where the office draws text, in any theme. From farther than 1.7 m you see sprites, lamps and signs, not monitor text: that is intended.
- No text on a sprite and none on the floor. Text sits on a card (monitor, sign, bubble, lens), never straight on the room.
- Colour is never the only signal: every state has a word, and Needs you also has a "!" shape.
- A pointed-at control shows its pressed state on trigger-down, not just hover. No hover-only information: a click shows it too.
- These sizes are design targets; the spike's test card (1.4, 1.6, 2.0, 2.6 degree text on a monitor at 1.7 m) is how Brennan picks the smallest that reads. If 1.6 fails, the table scales together; the layout does not change.

## 10. Theme behavior

The office follows the Appearance setting. Bots never change. Colours come from `lib/themes.ts` (`bg`, `card`, `border`, `text`, `dim`, `accent`, `raised`, `user`, `needsYou`, `badgeText`, radii, fonts, caps, depth); the room tones are tints of the same family, set in `src/office.js` (`PAL`).

- **Classic**: evening office. Dark warm-beige carpet (`#4A453C`), grey walls and ceiling, cool fluorescent panels, purple trim and pads, Inter, round signs and bubbles.
- **Terminal**: near-black office with a green-black carpet, mint trim and pads, mint-tinted light panels, JetBrains Mono, square signs and bubbles, lowercase names, your message as a rule with a prompt.
- **Paper**: the daytime office, closest to the real thing: beige carpet (`#CFC7B4`), light walls (`#E2E2DC`) and ceiling, black trim, serif titles, rounder corners. Everything is **capped at about 90 percent brightness** (the fluorescent panels too); nothing pure white except the app's own panel. Check on the device for glare.
- **Arcade**: deep purple office, cyan trim and pads, pink Needs you, Silkscreen labels in caps, 3 pt depth edge on signs, bubbles and buttons.
- The beige carpet is a room finish, not UI chrome. In the three dark themes it is tinted dark so it does not glow; Paper is the one with true beige.
- Walls, floor, ceiling, glass and furniture recolour; the layout, sizes and angles do not. No yellow or gold UI in any theme (the yellow is inside the sprite art). A theme change in the app applies the next time the office loads.

## 11. For Chief (open, not decided here)

0. **Brennan's OK** on these screenshots, then the WebXR spike (step 2). Nothing is built yet.
1. Where a desk lives when there are more than 7 bots, and whether desk slots are stored with the bot (like the voice, in its `dork_bot` meta) so they never shuffle. Design suggests fixed slots and new bots at the next free desk; the open plan has floor space for a third row.
2. Whether the panel can stay open next to an immersive WebXR room on the Frame (Brennan asked for it; the spike has to prove it). If not, Open work and typing move into the room.
3. The panel's reading size (section 7): zoom default for the Frame, issue #86.
4. First things to retune on the headset: the 8 second bubble, the 0.8 second look-to-open, Paper's 90 percent cap, the 20 degree facing cone.
