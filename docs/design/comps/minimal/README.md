# Minimal direction comps (issue #111, second pass)

NOT LOCKED. Draft for Brennan's yes. Replaces nothing until he approves; the feel-pass comps in ../feel stay on main only as history.

- m1-list--iphone.png: bot list, pinned Chief tile, plain rows
- m2-chat--iphone.png: chat, done step line
- m3-chat-working--iphone.png: chat while working, expanded step line
- m4-voice--iphone.png: voice screen
- m5-duo-landscape.png: iPhone Duo landscape, sidebar + chat working (951x669; fold gutter not drawn in this draft)
- m6-bots--sheet.png: Chief's 8 states, and the 7 shapes
- anim/bot-states.gif: all 8 states looping (5.2 s)

Rules: one flat shape, one solid colour, two eyes per bot; no outline/shading/mouth/limbs. Accent is silver #E8EAED (user pills, voice button). Colours: Chief #F2675F, Design #A98BFF, Mobile #F5A94E, Schedules #4FD6A2, Systems #5CB8FF, Homelab #3FC9C9, Scout #F27BA8. Surfaces #0E0F11 / #1A1B1E / #222327. Shapes are SVG, motion is Reanimated-able (see pose() in src/index.html: squash about the bottom edge, eye offset, blink, opacity). Reduce Motion: static open eyes, asleep stays closed.

Rebuild: node docs/design/comps/minimal/src/render.mjs (playwright-core, Chromium, ffmpeg).
