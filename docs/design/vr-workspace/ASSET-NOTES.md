# VR office: asset notes for the WebXR build

For Mobile (issue #91, spike #90). Source of truth is `src/office.js` (layout, `PAL`) and `src/themes.js` (app theme tokens); the renders 01 and 02 show the layout. Refs #92.

## Coordinates
Metres. Room 16 x 12, ceiling 3.0. Origin is the entrance: x right, z away from you, y up. Floor spans x -8..8, z 0..12. Eye height 1.55 (layout assumption only). Facing +z at start.

## Bot seat positions
Desk: 1.8 x 0.8 x 0.74 (w x d x h), centred on (x, z). The bot sits on the far side (+z) of its desk, facing -z (toward the pad and the room).

| Bot | Desk x | Desk z | Seated sprite x | Seated sprite z | Teleport pad x | Teleport pad z |
|---|---|---|---|---|---|---|
| schedules | -2.6 | 5.2 | -2.05 | 5.32 | -2.6 | 3.4 |
| homelab | -0.4 | 5.2 | 0.15 | 5.32 | -0.4 | 3.4 |
| systems | 1.8 | 5.2 | 2.35 | 5.32 | 1.8 | 3.4 |
| design | -1.5 | 8.4 | -0.95 | 8.52 | -1.5 | 6.6 |
| mobile | 0.7 | 8.4 | 1.25 | 8.52 | 0.7 | 6.6 |
| assistant | 2.9 | 8.4 | 3.45 | 8.52 | 2.9 | 6.6 |
| chief (manager office) | -6.2 | 10.6 | -5.65 | 10.72 | -6.2 | 8.8 |

- Seated sprite: x = desk.x + 0.55, z = desk.z + 0.12, base raised 0.36 (sits on the chair seat), 1.0 m tall. Chair seat 0.5 x 0.5 at (desk.x + 0.5, desk.z + 0.3), top 0.48; back 0.55 x 0.12 x 0.55 at z + 0.55.
- Standing (Idle): x = desk.x - 1.25, z = desk.z - 0.2, 1.1 m tall, chair empty.
- Pad: floor ring 0.76 m across, 1.4 m in front of the desk front edge (z = desk.z - 0.4 - 1.4), theme `trim` at 70 percent. Arrive facing the desk.
- Other pads: entrance (0, 0.3), conference (-5.9, 1.95), break room (6.0, 1.8), warehouse (6.2, 8.6).
- Only these 7 bots. No desk for reception (landmark, no bot).
- Conference table 3.0 x 1.1 x 0.74 at (-5.9, 3.6). 8 chairs at x -7.0, -6.2, -5.4, -4.6 and z 2.65 and 4.55 (0.95 either side of the table centre). Group chat bots sit there; the layout of who sits where is not locked, fill in order.
- Areas (x0..x1, z0..z1): conference -8..-3.8, 1.4..5.6; manager -8..-4.4, 8.2..12; break room 4.6..8, 1..5.4; warehouse 4.6..8, 6.8..12. Reception desk 2.2 x 0.7 x 1.05 at (1.6, 2.7).
- Idle bots favour the warehouse, then the break room; chief stays in the manager office. 1 m/s, aisles and doorways only. Reduce Motion: bots stay at desks, one still frame.

## Palette per theme
Room colours (`PAL` in `src/office.js`). `trim` is also the pad and accent colour. `cap` is the brightness ceiling (Paper 0.9: nothing brighter than 90 percent, panels included).

| Token | Classic | Terminal | Arcade | Paper |
|---|---|---|---|---|
| carpet A / B | #4A453C / #524C42 | #0A100F / #0E1514 | #1B1636 / #221C44 | #CFC7B4 / #D6CEBB |
| wall / wall2 | #2A2D33 / #363A42 | #0F1415 / #172022 | #26204A / #322B63 | #E2E2DC / #EDEDE8 |
| desk / deskTop | #2A2D33 / #3A3E46 | #12171A / #1E282A | #332D63 / #4A4473 | #B8B8B0 / #EDEDE8 |
| trim (accent, pads) | #8B7CF6 | #7CF5B0 | #3DE0FF | #141414 |
| bezel | #0B0C0E | #000000 | #0A0817 | #2A2A28 |
| rug | #2C2F3A | #0B0E0F | #2A1B52 | #C2C2BA |
| plant / pot | #2F7A57 / #4B4F56 | #2E6B4D / #2F3A3C | #2F9E8A / #4A4473 | #4F9A74 / #9A9A92 |
| glass / glass tint | #1E2A44 / rgba(130,160,200,.16) | #0A2A20 / rgba(124,245,176,.10) | #3A3470 / rgba(61,224,255,.12) | #C3CFDB / rgba(120,150,180,.14) |
| chair | #2E3340 | #1B2224 | #3A3470 | #8E8E86 |
| ceiling / lines | #262A30 / #30343B | #0B1010 / #142020 | #1A1536 / #251E4A | #DADAD4 / #C9C9C2 |
| light panel | #C4CBD6 | #9FE8C2 | #CFE9F7 | #E6E8E4 |
| break room floor | #34373D | #101817 | #2B2557 | #D9D9D3 |
| warehouse floor | #2D2F33 | #0C1112 | #221D44 | #BEBEB8 |
| cubicle fabric | #454852 | #1A2628 | #413A78 | #A9ABA6 |
| box | #6A6154 | #2D3B36 | #5C5280 | #A39986 |
| frame / mug / paper | #4D515A / #C9CDD3 / #8E929A | #2B3A38 / #9FB8AC / #5E7A6E | #5A5290 / #CFC9EA / #8F88C0 | #8E8E86 / #F0F0EC / #C9C9C2 |
| cap | 1 | 1 | 1 | 0.9 |

UI tokens on signs, monitors, bubbles and lens come from the app theme (`lib/themes.ts`, mirrored in `src/themes.js`): bg, card, border, text, dim, accent, raised, user, needsYou (Arcade #FF5FA2, else `bad`), badgeText. Fonts: Classic Inter, Terminal JetBrains Mono (lowercase), Paper Inter with Instrument Serif titles, Arcade Space Grotesk with Silkscreen labels (caps). Corner radius: Classic 16, Terminal 0, Paper 22, Arcade 18 (3 pt depth edge). No yellow or gold UI in any theme.

## Sizes in degrees
`size = distance x tan(angle)`.

| Element | Angle | Example in this layout |
|---|---|---|
| Title (lens header, bot name in lens) | 2.6 | lens at 1.1 m: 5.0 cm |
| Body (monitor task title, bubbles, lens rows) | 2.0 | monitor at 1.69 m: 6 cm letters; bubble about 7 cm |
| Minimum (status words, times, last lines) | 1.6 | monitor: 4.8 cm. Nothing under 1.6 |
| Button height | 3.6, never under 3.0 | lens at 1.1 m: 7 cm |
| Gap between targets | 1.0 | |
| Sign letters | 0.25 m = 1.6 at 8.9 m | desk and area signs |

- Monitor 0.8 x 0.5 m on the desk, facing the room, 1.69 m from the pad. Desk name sign hangs on two rods: front row at y 1.9, back row at 2.45; 0.25 m letters.
- Pads: 0.76 m across. Talk target: look 250 ms within 20 degrees and 3 m, else nearest within 2.5 m; bubble stays about 8 s; look-to-open 0.8 s.
- Motion: sprite frames 140 ms, nothing blinks over 1 Hz, panels do not flicker.

## Not decided here
Where bots sit in the conference room, and desk slots past 7 bots (README section 11). Ask on the PR.
