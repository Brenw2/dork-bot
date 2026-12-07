# Dork Bot on the Steam Frame

The Frame is a first-class platform, equal to the iPhone and the desktop app (Brennan, 2026-12-02). Every feature and review covers all three.

The same desktop app as docs/DESKTOP.md (Expo web build in Electron 45), built for Linux arm64 as an AppImage. It runs natively on the Frame's SteamOS desktop and, once added to the Steam library, as its own floating panel in VR. No fork: same code, same layout (the Frame panel is 1280x800, which uses the normal desktop layout).

The app reaches Hermes over Tailscale like the phone (`https://b-lab.<tailnet>.ts.net`), so the Frame must be on the tailnet.

## How the Frame is checked

- **CI, every PR:** the `layout` job has a `frame` posture (`node scripts/test-layout.mjs --only frame`): every screen at 1280x800 with the desktop bridge, failing on text or controls off screen and on any visible text under 14 px and any control under 40 x 40 px (`LAYOUT_FRAME_MIN_TEXT`, `LAYOUT_FRAME_MIN_TARGET`; K14 in docs/design/UI-KIT.md). 14/40 is the standard; Brennan's 12/32 are the absolute minimums. Screenshots are in the `layout-screenshots` artifact as `frame--*.png`.
- **CI, every PR and every push to main:** the `desktop-arm64` job builds the AppImage (artifact `dork-bot-arm64-appimage`). Nothing is published.
- Sizes for VR: docs/design/UI-KIT.md, Frame.

## One-time setup on the Frame (you, in desktop mode)

Steam button → Power → Switch to Desktop. Open Konsole.

1. **Password and SSH.** SSH needs a password set for your user, then the SSH server on:
   ```bash
   passwd
   sudo systemctl enable --now sshd
   ```
2. **Tailscale, userspace mode, with a SOCKS5 listener.** Install and sign in to Tailscale on the Frame in userspace mode, same tailnet as b-lab (github.com/saphid/frame-control, docs: tailscale, how-the-frame-works). In userspace mode apps can't reach the tailnet directly, so `tailscaled` must also listen for proxy traffic. Start it with these flags (add them to frame-control's `tailscaled` unit):
   ```
   tailscaled --tun=userspace-networking --socks5-server=localhost:1055 --outbound-http-proxy-listen=localhost:1055
   ```
   The app is then started with `--proxy-server=socks5://127.0.0.1:1055`, which `install-frame.sh` writes into the app's launcher (set `FRAME_PROXY=socks5://host:port` before running it if you use another port). Check: `~/.local/bin/tailscale status` lists b-lab.
3. **SSH key from b-lab.** On b-lab: `ssh-copy-id <user>@<frame-host>` (Tailscale name or LAN IP; `ssh <user>@<frame-host>` should log in with no password prompt). b-lab has an `ssh frame` alias.

Then, from b-lab, check all of it at once:

```bash
scripts/install-frame.sh frame --check
```

It says exactly what is missing (not arm64, no desktop session, no xdg-open, Tailscale down, SSH failing). It finds Tailscale in `~/.local/bin` too, which a non-login SSH shell doesn't have on its PATH.

## Install and update (on b-lab): one command

```bash
scripts/install-frame.sh frame --pair   # first time: build, copy, install, register dorkbot://, sign in
scripts/install-frame.sh frame          # every update: build, copy, install. Sign-in and bots stay (no re-pairing)
```

Without `--appimage` the script runs `npm run pack:arm64` first (cross-builds `desktop/dist/dork-bot-<version>-arm64.AppImage`). `--no-build` uses the newest one already in `desktop/dist/`; `--appimage <file>` uses a file you give it, e.g. the CI artifact from main.

What it puts on the Frame (only under `~/Applications` and `~/.local/share/applications`):

- `~/Applications/Dork-Bot.AppImage`, and the same app **extracted once** to `~/Applications/dork-bot/`. The launcher runs `~/Applications/dork-bot/AppRun` directly, so a launch no longer unpacks 127 MB into `/tmp` every time (and still needs no FUSE).
- `dork-bot.desktop` (with an icon, `--proxy-server=socks5://127.0.0.1:1055`, and `dorkbot://` registered). The build sets `desktopName` so the Frame links the window to this entry.
- It never touches `~/.config/Dork Bot/store.json` (sign-in and bots).

Quit the app on the Frame first if you want the new version straight away.

## Pairing

`--pair` runs `scripts/pair-hermes.sh --print` on b-lab (it signs in to Hermes and prints a `dorkbot://connect?…` link) and sends the link to the Frame over SSH stdin (not on a command line), where `xdg-open` opens it. On the Frame, apps run on gamescope's second Xwayland, so the script checks which display the Frame is using (`:1` on the Frame, `:0` on a plain desktop) and opens the link there. The app opens signed in and brings in your bots. The Frame must be in desktop mode for this. To pair later: `scripts/install-frame.sh frame --pair` again.

## Add it to Steam (so it shows in VR)

Once, on the Frame, desktop mode: Steam → Games → Add a Non-Steam Game to My Library → pick **Dork Bot** → Add Selected Programs. If it isn't listed, Browse… to `~/Applications/dork-bot/AppRun`. Switch back to Game Mode: it's in the Library, and opens as its own panel in VR. Launch it from the Library, not from the KDE desktop session, which would put it inside the shared desktop panel. Updates need no Steam step.

An entry added earlier that points at `Dork-Bot.AppImage` keeps working (the AppImage is still there; it just unpacks on each launch). Re-add it with the path above to get the fast launch.

## Reading and typing

- Zoom: Ctrl + / Ctrl − / Ctrl 0 (and Ctrl + wheel) as on the desktop app, if VR text is too small.
- The composer takes the Frame's virtual keyboard (untested on the device). Enter sends, Shift+Enter is a new line.

## What was and wasn't tested

- Tested: the AppImage builds (`npm run pack:arm64`, ELF aarch64), CI builds it, `scripts/install-frame.sh` preflight and install steps against fake ssh/scp (`test/installFrame.test.ts`), and the `frame` layout posture. Brennan ran the first install on the Frame (2026-12-02): its own VR panel, signed in, sent a message.
- Not tested in CI: running the AppImage on arm64, SteamOS/KDE behavior, VR panels, the virtual keyboard. Runs on the Frame are the check.
