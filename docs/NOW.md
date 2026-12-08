# Now

Last updated: 2026-11-13

## State

- Expo (React Native) iPhone app plus a Linux desktop app (#17, Electron around the same web build; docs/DESKTOP.md), both talking straight to Hermes over Tailscale.
- **Same bots and chats on every device** (#16): the bot list, looks, model picks and Hide follow Hermes (a `dork_bot:` block in each profile's config); open chats pick up messages sent on the other device and show the bot working on them (docs/HERMES.md → Same bots and chats on every device). The phone uploads its existing looks on its first sync, so they only match once the phone runs 0.5.0.
- Desktop app installed on b-lab (`scripts/install-desktop.sh --pair`, app menu → Dork Bot), signed in, with assistant and chief. Fixed on 2026-11-04: a black screen (`clearTimeout` called unbound in Chromium), jumpy chat scrolling (no inverted list on web), pop-ups as panels over the app.
- Works: create, add, hide and delete bots; several chats per bot with tool calls inline, Stop and approvals; routines; history from Hermes; still-working indicator when a chat is left mid-reply (#15); per-bot connectors with in-app OAuth (#10); model switching (#13); animated pixel characters (#11).
- iPhone Duo: native (iOS 27.1 SDK), portrait-locked when folded, two panes when open in landscape. Not yet tried on a real Duo; the fold frame is Sports Week's design default (455.5 / 40). Layout tests for every posture in CI.
- TestFlight: 0.1.0 (1) to 0.4.0 (4) shipped. **0.5.0 (5)**: sync + the desktop fixes, built 2026-11-04, but its EAS submission ended CANCELED (0.6.0 includes all of it). **0.6.0 (6)**: formatted replies, code blocks, photos/screenshots, bot-colored buttons (#19), submission FINISHED. **0.7.0 (7)**: header button + hideable two-pane bot list (#21), released 2026-11-04 evening at Brennan's ask. **0.8.0 (8)**: several chats per bot, approvals, routines, any model, glass-free back button (#23, #24), released 2026-11-04 night at Brennan's ask. **0.9.0 (9)**: phone notifications and the per-bot Routine results chat (#26); release PR open, not built yet (needs the Push capability synced on the App ID first: eas credentials, docs/TESTFLIGHT.md). **0.10.0 (10)**: notification avatars (15), desktop message box (16), Notify me routines (17), Work view (20), UI polish (19), group chat rooms (8); release PR open, not built yet (Chief runs the release after merge). Check a submission with the EAS GraphQL `submissions` query, not the run's color.
- **0.10.1 (11)**: no liquid-glass capsules on sheet and New group chat headers (22), group chat keyboard and Members title fixes (#45, #46); release PR open, not built yet (Chief runs the release after merge).
- **0.10.1 (14)**: photo paste into chat (30), select part of a message (32), uniform UI kit across screens (31), theme plumbing + Appearance sheet, Classic only (#64); release PR open, not built yet (Chief runs the release after merge).
- **0.10.1 (15)**: Dynamic Type, text follows the system size (card 33, #70), plus Terminal (#71), Paper (#72) and Arcade (#73) themes in the Appearance sheet; release PR open, not built yet (Chief runs the release after merge).
- **0.10.1 (16)**: Select Text shows the whole message (card 34, #75); release PR open, not built yet (Chief runs the release after merge).
- **0.11.0 (17)**: voice chat with bots, the VR office on the Steam Frame with ambient noise, and the Frame as a first-class platform with 14px text and 40px touch targets; release PR open, not built yet (Chief runs the release after merge).
- Bot manager: `hermes serve` as the user service `dork-bot-hermes-serve` at `:8443` behind Hermes's login.
- Models: assistant on Dork (gemma4:31b), chief on Sonnet 5.5 (Anthropic), checked 2026-11-04 evening. Any model is fine now: New bot clones assistant whatever model it's on (the Dork-only rule is gone, Brennan's call).
- Hermes chat accepts images inline (`message: [{type: text}, {type: image_url, image_url: {url: data:…}}]`, 10 MB request limit; probe: chief read "BLUE 42" from a PNG in 2 s). History keeps them as `[Image attached at: <profile>/cache/documents/native-inputs/…]`. gemma4:31b reports vision.
- Ollama's model runner crashed once on 2026-11-04 11:23 (a desktop test turn hung until stopped). Watch for it.

## In flight: Usage screen (card 25, branch app/usage-screen, PR #52)

AI subscription limits and per-bot usage from `hermes serve` (docs/HERMES.md → Usage): `lib/usage.ts`, `components/UsageParts.tsx`, `components/useUsage.ts`, `app/usage.tsx`, `app/usage/[bot].tsx`, header gauge in the bot list. Tests: `test/usage.test.ts`, live `test/live-usage.test.ts`, layout screens `usage*` (`scripts/layout-usage.mjs`). Matched to the locked comps (Fix 12). Not built because Hermes serve doesn't send it: credits row, per-provider plan/detail and `unavailable_reason` (all hidden when absent), per-provider fetch errors (one call serves all providers). Refresh is on open, pull, foreground after 5 minutes and once per "Reset due" window, no timer. Desktop is the existing panel (not the two-column main pane); the 7/30/90 pick is remembered only while the app runs. Needs Design PASS before merge.

## In flight: routine cards in the chat (card 24, branch app/routine-card)

Routine results in the chat are collapsible, bot-tinted cards (design Fix 11): `components/RoutineCard.tsx`, `lib/routineCard.ts`, wiring in `components/ChatView.tsx`. A routine push tap opens the chat, expands, scrolls to and flashes the card (history reloaded up to 5 times if the entry isn't there yet, else Routine results). Tests: `test/routineCard.test.ts`, `test/rowGap.test.ts`, layout screens `routine-collapsed|expanded|notified` (`scripts/layout-routine.mjs`, iPhone, Duo, desktop). Not tried on a device: the scroll position on the phone's inverted list and the animations need a TestFlight build (Chief/Brennan's call). Needs Design PASS before merge.

## In flight: group chat (card 8, branch app/group-chat, PR #40)

Hermes's own gateway-hosted rooms (`groups.*` over `/api/ws`; no Dork Bot room format or server). Code: `lib/rooms.ts` (client, parsing, mentions, transcript, poller, resend-safe send), `lib/roomLink.ts` + `lib/gatewayWs.ts` (socket), `components/Room*.tsx`, `app/room/[id].tsx`, `app/room-new.tsx`. Push: `hermes-plugin/dork-bot-push/room_push.py` (a member's reply with `@user` → "<bot> in <room>", tap opens the room). Fixtures: `scripts/layout-rooms.mjs`. Live test: `DORK_LIVE=1 npx vitest run test/live-rooms.test.ts --silent=false` (3 throwaway bots). Not possible on Hermes today: editing a room's members after it is made, a room picture, a persistent hold after Stop. Needs Design PASS before merge; the plugin needs installing on b-lab by Brennan (not done here).
- **Card 28 (branch app/shared-composer):** one shared message box, `components/Composer.tsx`, used by `ChatView` and `RoomChat` (Send/Stop inside the field, auto-grow, Enter/Shift+Enter, key hint). A room plugs in its @-mention picker (`above`, `onKey`) and Stop. The room's keyboard offset is the native header's height (`lib/keyboardOffset.ts`). Card 26 (pictures in rooms) is **not** shipped: the plus button shows only when a screen passes `onImages`, and the room doesn't. Reason: `groups.attachment.upload/download` exist only on Hermes's canonical session-control path (`gateway/session_group_controls.py`); the `/api/ws` `groups.*` the app uses has no attachment methods (live gateway: "unknown method: groups.attachment.upload"), and `groups.send` takes a manifest of earlier uploads only. Needs Hermes to register them on `/api/ws`.

## Done 2026-11-04 evening (app/chats, for 0.8.0)

Several chats per bot (Chats screen, New chat, rename, delete; Hermes titles new chats), approvals (Allow once / in this chat / always / Deny card; verified live with test/live-approval.test.ts), Routines screen (add, pause, run now, delete, last result), "‹ Bots" back button without the glass capsule on the chat screen, "can't reach b-lab" message with auto-retry. Needs a Duo check: the back button and ⋯ look, approvals on a real bot.

## In flight: notification avatars (branch app/notification-avatars, card 15)

A bot's notification shows the bot's own picture and display name (Communication Notifications; docs/NOTIFICATION-AVATARS.md). Built and unit-tested in Node: the app renders each bot's idle sprite to a PNG into the App Group on launch and on every look change/sync (lib/avatar.ts), the dork-bot-push plugin (0.3.0) sends mutableContent with the display name, and a Notification Service Extension (targets/notification-service, @bacons/apple-targets) donates the INSendMessageIntent. **Not compiled or run** (no Mac): the Swift extension needs a TestFlight build to check. Needs Brennan once: the credentials step in docs/NOTIFICATION-AVATARS.md (new App ID + App Group + Communication Notifications, Apple ID login). The plugin update on the real bots (scripts/install-push-plugin.sh), a gateway restart and a build all wait for his yes.

## In flight: notifications (PR #26, branch app/notifications)

Built and tested in Node: the dork-bot-push Hermes plugin (install with scripts/install-push-plugin.sh; not installed on any real bot yet), the Notifications screen (phone switch + per-bot switch), tap-to-open, and the per-bot Routine results screen (reads the cron sessions, skips empty/[SILENT]; docs/HERMES.md). **Notify me** (this PR, branch app/routine-notify, plugin 0.3.0): a per-routine switch; a marked routine's output goes into the bot's most recent chat (Hermes's no-turn mirror) and pushes; unmarked routines no longer push at all (card 12 pushed every non-silent run). Run live against a throwaway bot (output in the PR). Not tried on a device. Install the plugin and a real push need Brennan's yes (plugin enable rescans without a restart); a TestFlight build is Chief/Brennan's call.

Still needed for real push:

Real push needs an Apple push key on EAS (none exists) and a provisioning profile with the Push capability, which takes Brennan's Apple login once. Plan: a Hermes plugin (post_llm_call / pre_approval_request hooks) that sends Expo push to device tokens kept in each bot's `dork_bot` config, plus expo-notifications in the app.

## Done 2026-11-04 (#21, in 0.7.0)

Chat header button no longer drawn as a grey liquid-glass capsule on iOS 26+ (closed and open-portrait Duo). Open Duo in landscape: 300 pt bot list (smaller rows) + chat, with a Hide / Bots button in the chat header; the chat now crosses the fold (layout test's fold keep-out removed for landscape). Same sidebar and Hide on the wide desktop window. Needs a Duo check: the header button look, and whether text across the fold reads OK.

## Done 2026-11-04 (#19, in 0.6.0)

Custom ⋯ menu and dialogs on desktop; chat buttons in the bot's color; formatted replies with highlighted code and Copy; photos and screenshots (camera/library on the phone, pick/paste/drop on desktop), shown on both devices.

## Card 19, UI polish: where each fix stands

Fixes 1, 2, 8, 10 (#39): merged. Fix 7 (#37): merged.

- **Fixes 3, 4, 5 (PR #41, branch app/ui-polish-3):** round Send/Stop inside the field (a message typed during a reply is queued in the app and goes out after it), the typing bubble, friendly step names and "Still working" after 10 s, inline approvals with 44 pt buttons that collapse to a chip. With Design.
- **Fixes 6 and 9 (this PR, branch app/ui-polish-4, stacked on app/ui-polish-3):** errors in plain words (`lib/errors.ts` has the copy table; a banner for connection and key problems, a card with Try again and Details for a failed turn, "Not sent. Tap to retry." under your bubble), one button set (`components/Buttons.tsx`: 50 tall primary and secondary, 30 tall small; `lib/theme.ts` `button` and `switchProps`), grouped lists (`components/Grouped.tsx`) on Connectors, Model, Notifications, Look's Style, Routines and New bot, the accent rule (bot color inside a bot's screens, purple elsewhere), switches in #4CC38A with a white thumb, Connectors rows that open a detail screen (`app/connector/[bot].tsx`: status, tools, Remove), and Look's Save in the sheet header. Merge #41 first, then this one (retarget to main).
- **Left to do:** group chat (card 8, #40, with Design). Release 0.10.0 once card 19 is fully merged.
- **Device-only checks (Brennan or the Duo):** keyboard follow on Send, Dynamic Type xxxL, VoiceOver labels (Send, Stop, Add a picture, Retry now, Pair again), the 44 pt hit areas of the small buttons (hitSlop isn't measurable on the web build), swipe actions on Chats, the sheet header's Save and Cancel on iOS 26, the fold on the Duo in portrait.
- **Not covered by layout fixtures:** the desktop panel versions of Connectors, Look and Notifications (the desktop composer test covers the message box). Button sizes there follow the spec (40/32/28) by `useDesk()` but have no assertions.

## In flight (earlier slice): UI polish 2/n, fixes 1, 2, 8, 10 (card 19, branch app/ui-polish-bot-list)

Bot list like Messages (previews, times, Needs you, error copy, large title, desktop sidebar), one-row chat header with the model under the name and a banner only when the model is broken, the shared sheet and panel header (Done, subtitle, create action in the header), Chats as a search plus grouped list, the bot sheet (tap the chat title, long-press a row, or Bot settings), the 4-item chat ⋯ and the app ⋯. Built to docs/design/comps. Layout tests measure the sizes and spacing (`npm run test:layout`, the `ui` group). Not built here: swipe actions on Chats (press and hold instead), the iOS sheet grabber, the UIMenu look (device-only checks in REVIEW.md).

## Design: UI review and locked comps (card 18, branch design/ui-review)

docs/design/REVIEW.md ranks the top 10 clunky spots, each with before screenshots and a spec, plus the group chat screens (card 8). Locked comps are in docs/design/comps/ at iPhone 393x852 and desktop 1280x800. Mobile builds the fixes in card 19 and group chat in card 8. A UI PR merges only with Design's PASS against these comps. Six "Chief to confirm" calls are listed at the end of REVIEW.md.

## Next up (milestone 1)

1. Brennan: try 0.7.0 on the Duo: looks match the desktop, a message sent on one shows on the other, Hide on one hides on both, take a photo and send it, Copy a code block, the header button look, the hideable bot list in landscape, text across the fold.
2. Notifications (see above; one Apple-login step for Brennan).
3. Group chat, orchestrated in the app.

## Blockers (Brennan)

- The Duo checks above, and one real OAuth sign-in from the phone: hands on the phone.
