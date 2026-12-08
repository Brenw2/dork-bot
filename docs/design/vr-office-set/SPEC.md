# VR office, faithful office set: build spec for Mobile

Design, issue #100. Base: main 5afb3f6. **Status: waiting for Brennan's OK on the renders and on the seat picks (section 2, "Seats").** Chief posts the OK to Mobile; Mobile builds only after that.

This replaces the look of the locked VR office (`docs/design/vr-workspace/`, issue #85): the low-poly flat room and the pixel-sprite bots. What stays from that lock: the talk, group-chat, Work-lens and comfort rules (README sections 3 to 9), the hanging desk name signs, the 2.0 / 1.6 degree text sizes, teleport pads, Reduce Motion.

All names, colours, moods and tasks in the renders are **example data**. The room, the bots and the looks come from the live bot list.

Platforms: this is the Frame's VR page (`web/vr/`, opened in the Frame's Chromium). iPhone and desktop apps do not change. Nothing here touches app code.

## 0. Rules for the look

- Brennan's call (2026-12-07): faithful to the Scranton-branch office set from the TV show. Plain text on signs is fine ("Dunder Mifflin", "Scranton Branch", room names).
- **No ripped assets.** No screenshots, frames or audio from the show. Every texture here is painted from code (`src/tex.mjs`), every model is built from primitives (`src/office.mjs`, `src/bot.mjs`). Bots are original characters, not the show's actors.
- No yellow or gold UI. Yellow only where it is already in the sprite art (beaks, crowns, antenna tips).

## 1. Renders (all in this folder, 1600 x 900)

| File | Shows |
|---|---|
| `office-seats.png` | **Seat map by bot** (plan view): Chief at Michael, assistant at Pam, Design at Dwight (set by Brennan), the other four at proposed desks (dashed, not assigned), the empty Stanley desk |
| `office-birds-eye.png` | The whole floor at 7 bots (Chief at Michael's corner office, the assistant at Pam's reception, five at pod desks) |
| `office-entrance.png` | From the door: reception, company sign, glass conference room, sales floor, drop ceiling |
| `office-sales-floor.png` | Desk pairs from the aisle |
| `office-bots-at-desks.png` | Close views: Needs you (waving, red "!"), working, talking (swivelled to you) |
| `office-manager.png` | Chief's glass corner office, seen from the sales floor |
| `office-conference.png` | Group chat: the room's bots seated at the long table, one speaking |
| `office-places.png` | Kitchen and warehouse (where idle bots stand) |
| `office-resize.png` | The same building at 2, 4, 7 and 12 bots |
| `office-budget-look.png` | The comp look next to the budget look that ships |
| `office-materials.png` | Every texture and the palette |
| `bots-characters.png`, `bots-poses.png`, `bots-spec.png` | The eight characters and their looks, the four poses, proportions and colour slots |
| `bots/*.glb` | 17 ready glTF bots (every character, every look), `bots/manifest.json` |
| `sound-preview.ogg` | 50 s listening sample of the sound palette (section 7) |

Source and how to rebuild everything: section 9.

## 2. Floor plan, and how the room resizes

Metres. x right, z away from the entrance, y up. Entrance at x = 0, z = 0. Same plane as `web/vr/layout.ts` (`world()` flips z for three.js). **`src/plan.mjs` is the reference implementation: port it to `layout.ts` and keep the numbers.** `node src/check-plan.mjs` checks the rules below for 1 to 24 bots (no overlaps, nothing outside the shell, entrance aisle clear, pads outside rooms, fixed seats, stable per-bot seats, next free desk, Dwight reserved, extra desks).

### Fixed sizes

| Thing | Value |
|---|---|
| Ceiling | 3.0 m drop ceiling, 0.6 m tiles, 1.2 x 0.6 m troffers on a 2.4 x 1.8 m grid |
| Desk | 1.6 x 0.75 m, top at 0.74 m |
| Pod cell | 3.2 x 3.6 m: two desks face to face (0.06 m seam, 0.3 m low divider), a chair behind each, 0.8 m free either side (neighbouring pods share a 1.6 m aisle) |
| Sales floor starts | z = 3.9 (reception sits in front of it) |
| Entrance aisle | x -0.8 .. 0.8 stays empty all the way back |
| Reception | counter 2.2 x 0.7 m at x 1.9 (x 0.8..3.0), z 2.6, faces the door. A landmark: no bot |
| Conference room | z 1.2 .. 5.4 (4.2 deep), against the left wall, glass wall toward the floor (door gap 0.9 m near the front) |
| Manager office | 4.4 x 4.2 m, back-left corner, glass on the floor side and the entrance side, door 0.85 m on the entrance side. **Chief sits here** |
| Kitchen | 4.0 x 4.0 m at z 1.0 .. 5.0, right of the floor, doorway 1.4 m |
| Annex | 4.0 x 2.0 m at z 5.4 .. 7.4: copier, filing, supplies |
| Warehouse | 4.0 wide, z 7.8 .. back wall, 2.9 m doorway, concrete floor, no drop ceiling |
| Gap between outer pods and side rooms | 0.4 m |
| Chair seat | 0.46 m (bots are 1.2 m tall, section 3) |

### What grows with the bot count

`bots` = every Hermes profile except `default`. Chief (profile `chief`) sits in the corner office and the assistant (profile `assistant`) at reception; neither is in a pod. Everyone else takes a **seat** at a named pod desk.

### Seats (Brennan, 2026-12-08; issue #100 comment)

A seat is a named desk of the set. **Seats are stored per bot** (`{ botId: seatId }`, e.g. `{ mobile: 'jim' }`), never as a position in the profile list, so adding or removing a bot never moves the others. Code: `FIXED_SEATS`, `POD_SEATS`, `PROPOSED_SEATS`, `planFor(bots, { seats })` in `src/plan.mjs`.

| Bot | Seat | Status |
|---|---|---|
| chief | **Michael's desk**, the corner glass office | set by Brennan |
| assistant | **Pam's desk**, reception (sits behind the counter, faces the door; pad on the visitor side at 2.1, 1.5) | set by Brennan |
| design | **Dwight's desk** (pod 0, near desk, slot 0) | set by Brennan |
| mobile | Jim (faces Dwight across the pod divider) | **proposed, Brennan picks** |
| schedules | Phyllis | **proposed, Brennan picks** |
| systems | Oscar | **proposed, Brennan picks** |
| homelab | Angela | **proposed, Brennan picks** |

Why these four: Jim is Dwight's pod mate (the pair people know), so the bot Design works with most (mobile) faces Design. Phyllis, Oscar and Angela are the next set desks in the sales and accounting areas. Swap any of them: it is one entry per bot. **Do not apply the proposal until Brennan answers.** Until then each of the four takes the next free desk, and the seat is saved at first load (rule 4). Desks still free after the proposal: Stanley (drawn empty with its plate), Kevin, Ryan, Kelly, Toby, Creed, Meredith.

Rules:

1. **Fixed seats.** Michael and Pam have no pod slot. Dwight is Design's even while Design is away: no other bot is ever given it (a saved seat of `dwight` for anyone else is ignored).
2. **Saved seat first.** A bot with a valid, free saved seat gets it. Two bots saved on one desk: the first keeps it, the second takes the next free desk.
3. **A new bot takes the next free desk**, in this order: Jim, Phyllis, Stanley, Angela, Oscar, Kevin, Ryan, Kelly, Toby, Creed, Meredith (Dwight is reserved). That order is `POD_SEATS`; it puts Dwight and Jim in pod 0, Phyllis and Stanley in pod 1, and so on. Pairing is geometry (two desks face to face), not a claim about the show's exact layout.
4. **Save the seat on first load** (write `{ botId: seatId }` once a bot has one), so a later removal never moves anybody. Removing a bot only empties its desk.
5. **More bots than set desks:** extra desks in the same style (same desk, chair, monitor, plant), named **Desk 13, Desk 14, ...** (`desk-13`, ...), added pod by pod exactly like the set desks (the room grows as in the table below).
6. **Plates.** Every pod desk carries a small plate with the seat name (Dwight, Jim, Desk 13), **empty desks too**. The hanging sign over an occupied desk still shows the bot name (kept from the locked README). Pam's plate is on the reception counter.
7. Seat names are plain text on plates, as the issue allows for room names. No faces, no show likenesses, no show assets.

1. **Seats are stable** (see Seats above; store `{ botId: seatId }` with the bot like the voice, in its `dork_bot` meta, or in the page's localStorage until then). (`planFor(bots, {seats})`)
2. **Pods.** Seat order index s (slot) is pod floor(s / 2), seat s mod 2 (0 = near desk, the bot faces away from the entrance; 1 = far desk, faces the entrance). Pods = ceil((highest used slot + 1) / 2). An odd count leaves one spare desk, tidy, with a plant.
3. **Columns.** 1 pod: 1 column; 2 to 4 pods: 2; 5 to 9: 3; 10 and up: 4. Columns fill from the centre aisle outward, right of the aisle first, then left (pod centres x = 1.6, -1.6, 4.8, -4.8). Rows go toward the back, 3.6 m each. More pods than 4 columns x any rows just add rows.
4. **Shell.** The room is as wide as: left band (conference room or manager office, whichever is wider) + 0.4 + the pod columns + 0.4 + 4.0 (right band). Depth is max(12, sales floor end + 1.0, conference + manager office stack). The manager office stays in the back-left corner at every size, the warehouse in the back-right corner; walls, the drop ceiling, troffers, windows (one window per about 1.9 m of back wall) and signs are all generated from the rectangles.
5. **Conference table.** Seats = bots at the table (all bots, at least 2). Table length = clamp(0.62 x seats-per-side + 0.5, 2.4, 6.0), width 1.2; chairs on both long sides at 0.62 m pitch plus one at each end. The room is table length + 2.2 m wide (4.6 m at the smallest). The table caps at 6.0 m (16 side seats + 2 heads = 18); beyond 18 bots the extras stand behind the chairs (not drawn in the comps).
6. **Right band.** Kitchen, annex and warehouse keep their sizes. The warehouse gets deeper as the building does, and its pallet-rack run is `floor((depth - 8.4) / 1.1)` bays (min 2).

### Numbers per bot count

(from `node src/plan.mjs`; "area" is the shell)

| Bots | Pods (cols x rows) | Room W x D (m) | Area | Conference table | Troffers (real count) |
|---|---|---|---|---|---|
| 1 (Chief only) | 0 | 12.6 x 12.0 | 151 m2 | 2.4 m, 2 seats | 28 |
| 2 (Chief, assistant) | 0 | 12.6 x 12.0 | 151 m2 | 2.4 m | 28 |
| 4 | 1 (1 x 1) | 12.6 x 12.0 | 151 m2 | 2.4 m | 28 |
| 5 | 2 (2 x 1) | 15.8 x 12.0 | 190 m2 | 2.4 m | 34 |
| 6 | 2 (2 x 1) | 15.8 x 12.0 | 190 m2 | 2.4 m | 34 |
| **7 (today)** | 3 (2 x 2) | 16.4 x 12.1 | 198 m2 | 3.0 m | 38 |
| 9 | 4 (2 x 2) | 17.0 x 12.1 | 206 m2 | 3.6 m | 38 |
| 10 | 4 (2 x 2) | 17.0 x 12.1 | 206 m2 | 3.6 m | 38 |
| 12 | 5 (3 x 2) | 20.8 x 12.1 | 252 m2 | 4.2 m | 46 |
| 14 | 6 (3 x 2) | 21.4 x 12.1 | 259 m2 | 4.8 m | 50 |
| 16 | 7 (3 x 3) | 22.1 x 15.7 | 346 m2 | 5.5 m | 68 |
| 20 | 9 (3 x 3) | 22.6 x 15.7 | 355 m2 | 6.0 m | 68 |

(Chief and the assistant no longer take pod desks and Dwight's desk is reserved, so N bots need about N - 2 pod desks. Run `node src/plan.mjs` for the other counts.) `office-resize.png` shows 2, 4, 7 and 12.

### The seven bots today (N = 7)

Room x -8.8 .. 7.6, z 0 .. 12.1. Seats as in the Seats table above (Jim, Phyllis, Oscar, Angela are the proposal, not final).

| Bot | Seat (slot) | Desk (x, z) | Seat (x, z), facing | Pad (x, z) |
|---|---|---|---|---|
| assistant | Pam (reception) | counter 1.90, 2.60 | 2.00, 3.60, -z (behind the counter, faces the door) | 2.10, 1.50 (visitor side, faces +z) |
| design | Dwight (0) | 1.60, 5.29 | 1.60, 4.64, +z | 0.00, 5.29 |
| mobile | Jim (1), proposed | 1.60, 6.11 | 1.60, 6.76, -z | 0.00, 6.11 |
| schedules | Phyllis (2), proposed | -1.60, 5.29 | -1.60, 4.64, +z | 0.00, 5.29 |
| (empty) | Stanley (3) | -1.60, 6.11 | none, tidy desk with its plate | none |
| homelab | Angela (4), proposed | 1.60, 8.90 | 1.60, 8.24, +z | 0.00, 8.90 |
| systems | Oscar (5), proposed | 1.60, 9.71 | 1.60, 10.36, -z | 0.00, 9.71 |
| chief | Michael (corner office) | -6.4, 10.75 (desk centre) | -6.4, 11.53, -z (behind the desk, faces the door) | -5.5, 8.9 (just inside the door, faces +z) |

(Chief: `managerDesk` in `plan.mjs`: desk x0 + 2.4, z1 - 1.35, seat 0.78 m behind it, pad just inside the door at x1 - 1.1, z0 + 1.0.)

- Seat = the bot's hip point, 0.28 m outside the desk's long edge (chair tucked in). The rig's root is 0.03 m behind the chair centre.
- **Pads** stand in the aisle that faces the centre line, level with the desk, 0.8 m from its edge, facing the desk. They are 0.82 m apart along z (pad rings are 0.76 m: tight but clear). The monitor is on the desk's aisle-side corner turned 40 degrees toward the aisle, **1.15 m** from the pad.
- Monitor: 0.56 x 0.36 m. The status word on the screen is set 32 px on a 320 px screen: 3.3 cm type, 1.6 degrees at 1.15 m, so the 1.6 degree floor just holds. The task text is the Work lens (README section 6), unchanged. From the entrance you see lamps, signs and bots, not monitor text, as before.
- Desk name signs: 0.9 x 0.24 m, hang at y 2.28 over the desk centre (0.2 m letters), bot-colour edge, plain dark card. They read from the aisle; from the entrance the nearest rows read, the far ones show as shapes.
- Idle bots are away from their desks (empty chair): standing at the kitchen counter or the warehouse racks, alternating. A group chat seats the room's bots at the conference table (far side first, speaker `talking`, the rest `listening`).

## 3. Bot model spec

Original stylised characters, **not** flat sprites. One rig, eight heads, 17 looks. They match the app's sprite characters and looks one to one (`lib/sprites.ts`: robot, cat, ghost, frog, slime, owl, alien, bear, and each one's alternate look), in the bot's saved colour. A bot's glTF is `bots/<character>-<look>.glb`; `manifest.json` lists them.

### Proportions (metres, standing)

| Part | Size |
|---|---|
| Height | 1.2 to 1.25 (head top), antenna and ear tips extra |
| Head | about 0.44 wide x 0.40 tall, centre at 1.04 |
| Torso | about 0.34 wide x 0.38 tall, shoulder at 0.76, hip joint at 0.50 |
| Arms | upper 0.15 + fore 0.16, radius 0.035 to 0.04, hand ball 0.04 |
| Legs | thigh 0.22 + shin 0.28, foot 0.085 x 0.045 x 0.14 |
| Lanyard badge | 0.07 x 0.09 card on the chest (the bot's name plate; leave blank or add text later) |

Seated on a 0.46 m seat: hips sit 0.03 m above it, thighs level, shins down, feet dangle about 0.2 m (a 0.17 m footrest is under every desk). Hands rest at keyboard height (0.76).

### Rig (node names, all in the glTF)

`Bot` > `rig` > `hips` > `torso` > `neck` > `headJ` > `head` (the character's head, with `mouth` and the eyes), plus `shL/shR` > `elL/elR` (arms), `hipL/hipR` > `knL/knR` (legs, none on ghosts), `alert` (the red "!", scaled to 0.0001 except in `needsYou`). The characters' extras (cat tail, ghost hem, owl wings = scaled hands) hang off `torso` and the arms. No skinning: it is a node hierarchy of 18 to 42 meshes (30 to 59 nodes) per bot. **Mobile decision:** if the Frame cannot take about 40 draw calls a bot, bake each bot into one skinned mesh (14 bones, vertex colours for the slots). Measure on the device first.

### Colour slots (glTF material names)

| Slot | Use | Value |
|---|---|---|
| `BODY` | body, head, arms | the bot's colour |
| `BODY_LIGHT` | belly, hands, ghost sheet, muzzle shine | colour lightened 28% |
| `BODY_DARK` | legs, ear tufts, owl face ring | colour darkened 25% |
| `EYE_WHITE`, `EYE`, `CHEEK`, `BEAK`, `GRAY`, `CREAM`, `ALERT` | fixed | #FFFFFF, #16141F, #FF8FB1, #FFD447, #8A8FA3, #FFF1D6, #FF5A5A |

Re-tint with `material.color.set(botColor)` (and the shifted pair). Ghosts have no `BODY_DARK` (no legs). The shift is `shift()` in `lib/sprites.ts`, same numbers.

### Poses (glTF animation clips, looping)

| Clip | Period | What | App states that use it |
|---|---|---|---|
| `idle` | 3.2 s | standing, breathing, small head turns | Idle, Done (when away from the desk) |
| `working` | 1.1 s | seated, hands on the keyboard, alternating small taps, eyes on the monitor | Working, Thinking, Asleep (head down, see below) |
| `talking` | 1.6 s | seated, hips swivelled 34 degrees toward you, mouth bar opens and closes 2.5 times a second, one hand gestures | Speaking |
| `needsYou` | 1.4 s | seated upright, right arm straight up and waving, red "!" bobbing above the head | Needs you, Error |
| `listening` | 3.4 s | seated, hands forward on the table, head turned 11 degrees toward the speaker | in the conference room |

Asleep: play `working` paused on frame 0 with the head pitched down 0.4 rad and the monitor dark. Done: a 4 s `idle` hop is not in the set; use `idle` and the sparkle from the app's sprite effect, or add later.

Reduce Motion: hold one frame of the state's clip (time 0) and do not wander.

Triangles: 848 to 1,548 a bot (ghosts lowest, cat and bear highest); 17 files, 2.2 MB in all (each 90 to 160 KB, mostly unindexed geometry and the 5 clips; gltf-transform `weld` + `quantize` + `meshopt` will cut it by about two thirds, untested).

`node src/verify-glb.mjs` loads every file back with GLTFLoader and checks the rig nodes, the colour slots and that all five clips bind (all 17 pass).

## 4. Materials and textures

All painted from code (`src/tex.mjs`), tiling, no photos. `office-materials.png` shows them.

| Material | How it reads | Texture |
|---|---|---|
| Carpet | blue-grey low pile, 0.5 m tiles with faint seams and flecks | 1024, 2 m repeat |
| Walls | warm greige roller-painted drywall, dark rubber base, header over glass | 512, 2 m repeat |
| Drop ceiling | 0.6 m fissured tiles, white T-grid | 512, 1.2 m repeat |
| Troffers | 1.2 x 0.6 m, emissive white lens in a grey frame | instanced |
| Desks | warm laminate top, steel legs and modesty panel, drawer pedestal | 512 x 256 |
| Conference table, manager desk | dark veneer | 1024 x 256 |
| Chairs | teal-grey mesh, black arms and star base | solid |
| Glass | 16% tinted, aluminium frame, blinds half down (25 mm slats) | 256 x 512 |
| Windows | daylight sky and a low skyline, emissive (never lit) | 512 x 256 |
| Kitchen floor | cream 0.3 m vinyl tiles | 512 |
| Warehouse | sealed concrete, cardboard boxes, blue steel racks (no yellow) | 512, 256 |
| Wall art | original posters, calendar, cork board, whiteboard, evacuation route sign | 256 canvases |
| Signs | plain text plates: company sign (navy, "Dunder Mifflin / Scranton Branch"), area signs, name plates | canvas |

Clutter in the comps (keep, it is what makes it read): paper stacks on folders (3 to 5 sheets, rotated), mugs, phones, keyboards, plants (desk and floor), name plates on every occupied desk, filing cabinets, a copier, a water-cooler-free kitchen with coffee maker, microwave, fridge, vending machine, a round table, wall clock, cork board, plus the Reception clipboard and candy dish.

Palette (hex, same as the chips on `office-materials.png`): carpet #5a6674, wall #d2c6a8, ceiling #e6e4dd, laminate #bfae8c, veneer #6a4630, chair #2f4a54, aluminium #c5c9ce, rubber base #2b2c2e, couch #5b6470, vinyl #d9d4c6, concrete #8a8b88, rack blue #2a5d9c, vending #2e5f9a, company sign #183a63, EXIT #1d6b3a.

**Themes:** the old four-theme room tinting (Classic, Terminal, Paper, Arcade) does not apply to this room. This is one fixed daytime office. Decision for Chief: keep themes for the UI plates (name signs, bubbles, lens) as in README section 10, but the room does not recolour. If Brennan wants night mode, that is a second palette, not a recolour (not designed).

## 5. Lighting and the budget

The comps are rendered with a PBR stand-in: a room environment map, a hemisphere fill and one shadow-mapped light from above (4096 shadow map). **That is too heavy for the Frame and is not what ships.** What ships (`office-budget-look.png`, right column; the code is `buildOffice(..., {budget: true})`):

1. **No real-time lights, no shadow maps, no environment map.** Lambert (or Basic with baked colour) materials, one hemisphere fill, one directional fill.
2. **Baked-looking shading comes from three cheap layers:**
   - Vertex-colour ambient occlusion on the shell and furniture, computed once when the room is built (ray casts against the box colliders: a few thousand rays, one time per layout).
   - Contact-shadow decals: one soft blob quad under every chair, desk, table, couch and bot (0.012 m above the floor; 128 px alpha texture, one material)..
   - Light pools: a low-alpha additive decal under each troffer on the floor (not in the comps yet; add it).
3. Emissive troffers (instanced) and monitors (Basic, unlit) are what read as light sources.
4. Floors: the budget look comes out about 15% darker than the comp look; lift the carpet colour 10 to 15% when matching (compare `office-budget-look.png`).

### Budget

Measured on the comp geometry (`stats()` and the BUDGET log from `src/index.html`, bots counted separately). Targets are Design's, **not measured on the Frame**: the Frame's GPU speed is Systems' and Mobile's to prove on the device.

| Bots | Whole set triangles | of which bots | Static | Meshes (unmerged) |
|---|---|---|---|---|
| 1 | 17,770 | 1,224 | 16,546 | 846 |
| 2 | 21,416 | 2,692 | 18,724 | 979 |
| 4 | 27,236 | 5,708 | 21,528 | 1,169 |
| **7** | **35,918** | 10,352 | 25,566 | 1,437 |
| 12 | 51,852 | 16,980 | 34,872 | 1,993 |
| 16 | 64,544 | 21,700 | 42,844 | 2,442 |
| 20 | 75,284 | 26,860 | 48,424 | 2,801 |

| Budget | Target |
|---|---|
| Triangles in the whole set | at most 60,000 up to 12 bots, 90,000 up to 20 (measured 51.9k and 75.3k) |
| One bot | at most 1,600 (measured 848 to 1,548) |
| Visible triangles in one view | the comps draw 3.5k to 27.6k in the main pass; aim under 40k visible |
| Draw calls | at most 150 for the static room (merge the shell, furniture and props by material: today 208 materials at 7 bots, because every colour is its own material; use one atlas material per group), bots on top (section 3) |
| Textures | four atlases: shell + floor 2048, furniture 2048, props and wall art 1024, signs and plates 1024; KTX2 / Basis compressed, about 12 MB on the GPU. The comps hold 43 canvases, 22.6 MB uncompressed, at 7 bots; sign and monitor plates are the bulk and move into the signs atlas |
| Lights | zero real-time |
| Shadows | decals only |

Merge static geometry per layout (the layout is built at load from the bot list, so merging runs once). Instancing is fine for troffers, chairs, desks and plants.

## 6. Doors, windows, signs, comfort (checked against the locked rules)

- Glass partitions: conference (floor side) and manager office (floor side and entrance side). Blinds half-lowered on the room side (55 to 60 percent of the opening; the manager's 45 to 50 percent). Nothing is walkable through glass (the Frame's own boundary applies).
- Windows on the back wall, the left wall and the kitchen wall, outside is a bright, flat daylight picture (it does not move). Nothing flickers.
- Signs: company sign over reception (2.0 x 0.5 m, reads from the door), area signs on the headers ("Conference Room", "Kitchen", "Annex", "Warehouse", "Reception"), name plates and the hanging desk signs. Plain text, no logos.
- Comfort rules from README section 8 are unchanged: world-locked everything, no head bob, reading zone, no flicker over 1 Hz. A brighter room than the old dim themes: the troffers and windows are the brightest things; check glare in the headset.

## 7. Sound palette (replaces the fan and whoosh)

Brennan hates the fan and the whoosh. In `web/vr/ambient.ts` those come from `beds()`: the 220 Hz low-passed brown-noise rumble, the 1.4 kHz band-passed "air" noise, and the noise-through-voice-filters murmur, plus the printer's noise swell. They are all **sustained broadband noise**.

**Rule: no noise source at all, and no sound that lasts.** Every sound is a short pitched tone with an envelope. Between sounds the output is digital silence. No looped buffer, no brown or pink noise, no LFO-wobbled bed.

| Sound | Where | What | Level (dBFS, before the 20% master) | How often |
|---|---|---|---|---|
| Keyboard | a working bot's desk | 3 to 7 pitched ticks, 1.9 to 2.8 kHz sine, 2 ms attack, 12 ms decay, 90 to 210 ms apart | -36 | one burst every 5 to 12 s, from a bot that is working |
| Mouse click | a working desk | two ticks, 1.25 kHz then 0.98 kHz, 70 ms apart | -34 / -38 | every 40 to 120 s |
| Chair | a desk | low wooden thump, 150 Hz sine with a 310 Hz overtone, 0.2 s | -30 | every 25 to 70 s |
| Phone | reception | two soft rings, 440 + 480 Hz, 60 ms attack, 0.7 s each, 0.9 s apart | -34 | every 60 to 150 s |
| Cup | kitchen counter | two pings, 2.35 kHz and 3.14 kHz, 80 ms decay | -36 | every 35 to 110 s |
| Printer | annex | soft 700 Hz ticks, 9 a second for 3 to 4 s, one low thunk at the end (no whirr, no noise) | -40 / -32 | every 80 to 220 s |
| Bot done | the bot's desk | two-note pluck, G5 (784 Hz) then D6 (1175 Hz), 160 ms apart, with a quiet octave, 0.8 s decay | -30 / -32 | when work finishes, at most once per 20 s |
| Bot needs you | the bot's desk | soft pair of E5 (659 Hz) plucks, 0.5 s apart, twice, then silent | -29 / -31 | when it starts needing you, not repeated |

Everything keeps the existing behaviour: spatialised at the source (HRTF panner at the desk or room spot, `SPOTS` in `ambient.ts`), default master 20 percent, ducked to 20 percent while a bot speaks or you talk, muffled (600 Hz low-pass) inside the glass rooms, an on/off and volume control in the room. **Off for Reduce Motion is not needed** (nothing here is motion), but keep the control.

`sound-preview.ogg` is the whole palette in 50 seconds, every sound once or twice, so Brennan can say yes or no before anything is built. Facts from the generator (`node src/sound-preview.mjs`): peak -28.4 dBFS, 56 percent of the half-second windows are below -70 dBFS (silence), longest single tone 1.0 s, noise sources: none.

Test to add: render 120 s with an `OfflineAudioContext`; fail if any `AudioBufferSourceNode` has `loop = true`, or fewer than 40 percent of half-second windows are below -70 dBFS.

Not designed: a quiet "room tone". If Brennan finds pure silence odd, the only candidate is a very quiet 120 Hz fluorescent tone at -50 dBFS, which is tonal, not noise. Off by default.

## 8. What I did not verify (device only, or not done)

- Frame GPU speed and frame rate with this geometry; headset readability of the posters, signs and the 1.6 degree plates; comfort. All the budget numbers are targets.
- The sound itself on the Frame's speakers; whether Brennan likes the palette.
- The glTF bots in WebXR (loaded in desktop Chromium and GLTFLoader only).
- The ghost and slime seated poses have not been inspected up close (they have no legs or short ones); look at them at a desk before the build.
- Not made: a bot "Done" hop, the "Asleep" head-down pose (use `working` frozen, section 3), light pools, vertex AO, the atlas bake script, glTF compression. Standing room beyond 18 bots at the conference table.
- Render caveat: shots are made with SwiftShader (software WebGL), so colours are the comp look, not the Frame's display.

## 9. Rebuild everything

Needs `playwright-core` (any checkout: `PW_FROM=<path to a package.json>`), `/usr/bin/chromium`, and a `node_modules` with three at the repo root (this worktree symlinks it).

```
node src/plan.mjs                  # the table in section 2
node src/check-plan.mjs            # resize rules, 1 to 24 bots
node src/render.mjs index.html     # office-*.png   (about 20 s)
node src/render.mjs bots.html      # bots-*.png
node src/export-glb.mjs            # bots/*.glb + manifest.json
node src/verify-glb.mjs            # loads them back
node src/sound-preview.mjs         # sound-preview.wav, then ffmpeg to .ogg
```

Files: `src/plan.mjs` (floor plan rules), `src/office.mjs` (the set), `src/bot.mjs` (rig, characters, poses, clips), `src/tex.mjs` (textures), `src/index.html` and `src/bots.html` (the shots), `src/stage.mjs`, `src/render.mjs`, `src/export*.{html,mjs}`, `src/verify-glb.*`, `src/sound-preview.mjs`.

## 10. For Chief

0. **Brennan's OK** on the renders and the sound sample. Then Chief posts the go to Mobile; Mobile builds from section 2 (plan), 3 (bots), 4 and 5 (look and budget), 7 (audio).
1. Seats: stored with the bot (`dork_bot` meta, `seatId` next to the voice) or in the page's localStorage first? Design suggests meta so Frame, desktop and phone agree.
1a. **Brennan to pick seats** for mobile, systems, schedules, homelab (proposal in Seats; `office-seats.png`). Design does not assign them.
1b. Seat names are the show's character names as plain text plates (Brennan, issue comment 2026-12-08). Say if Brennan wants the plates generic.
2. Themes: this room is one fixed daytime office; the four app themes no longer recolour it (section 4). Say if Brennan wants otherwise.
3. The hanging desk name signs are kept from the locked comps but are not in the show's set; they are what makes a bot readable from the aisle. Easy to drop if Brennan wants the room purer.
4. The company name is on signs as plain text, as the issue allows. The repo is public: if that worries Brennan, the sign texture is one canvas (`poster('dunder')` in `tex.mjs`).
5. Frame and platforms: this is Frame-only (the VR page). iPhone and desktop are untouched by this PR.
