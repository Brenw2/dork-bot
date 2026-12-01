# Dork Bot on the Steam Frame

The same desktop app as docs/DESKTOP.md (Expo web build in Electron 45), built for Linux arm64 as an AppImage. It runs natively on the Frame's SteamOS desktop and, once added to the Steam library, as a floating panel in VR. No fork: same code, same layout (the Frame's desktop mode is 1280x800, which uses the normal desktop layout).

The app reaches Hermes over Tailscale like the phone (`https://b-lab.<tailnet>.ts.net`), so the Frame must be on the tailnet.

## One-time setup on the Frame (you, in desktop mode)

Steam button → Power → Switch to Desktop. Open Konsole.

1. **Password and SSH.** SSH needs a password set for your user, then the SSH server on:
   ```bash
   passwd
   sudo systemctl enable --now sshd
   ```
2. **Tailscale, userspace mode.** Install and sign in to Tailscale on the Frame in userspace mode, same tailnet as b-lab. Follow github.com/saphid/frame-control (docs: tailscale, how-the-frame-works). Check: `tailscale status` lists b-lab.
3. **SSH key from b-lab.** On b-lab: `ssh-copy-id <user>@<frame-host>` (Tailscale name or LAN IP; `ssh <user>@<frame-host>` should log in with no password prompt).

Then, from b-lab, check all of it at once:

```bash
scripts/install-frame.sh <user>@<frame-host> --check
```

It says exactly what is missing (not arm64, no desktop session, no xdg-open, Tailscale down, SSH failing).

## Build and install (on b-lab)

```bash
npm run pack:arm64                                   # cross-builds desktop/dist/dork-bot-<version>-arm64.AppImage
scripts/install-frame.sh <user>@<frame-host> --pair  # copy, install, register dorkbot://, sign in
```

CI builds the same file on every PR and push (Actions → CI → artifact `dork-bot-arm64-appimage`); pass a downloaded one with `--appimage <file>`. Nothing is published.

The script puts the AppImage in `~/Applications/Dork-Bot.AppImage` on the Frame, adds `~/.local/share/applications/dork-bot.desktop` (with an icon) and makes it the handler for `dorkbot://`. The entry runs the AppImage with `APPIMAGE_EXTRACT_AND_RUN=1`, so it doesn't need FUSE.

## Pairing

`--pair` runs `scripts/pair-hermes.sh --print` on b-lab (it signs in to Hermes and prints a `dorkbot://connect?…` link) and sends the link to the Frame over SSH stdin (not on a command line), where `xdg-open` opens it in the desktop session. The app opens signed in and brings in your bots. The Frame must be in desktop mode for this. To pair later: `scripts/install-frame.sh <user>@<frame-host> --pair` again.

## Add it to Steam (so it shows in VR)

On the Frame, desktop mode: Steam → Games → Add a Non-Steam Game to My Library → pick **Dork Bot** → Add Selected Programs. If it isn't listed, Browse… to `~/Applications/Dork-Bot.AppImage`. Switch back to Game Mode: it's in the Library, and opens as a panel in VR.

## Reading and typing

- Zoom: Ctrl + / Ctrl − / Ctrl 0 (and Ctrl + wheel) as on the desktop app, if VR text is too small.
- The composer takes the Frame's virtual keyboard (untested on the device). Enter sends, Shift+Enter is a new line.

## Updating

Pull, then `npm run pack:arm64` and `scripts/install-frame.sh <user>@<frame-host>` again (no `--pair`: sign-in and bots stay). Quit the app on the Frame first if you want the new version straight away.

## What was and wasn't tested

- Tested: the AppImage builds (`npm run pack:arm64`, ELF aarch64), CI builds it, and `scripts/install-frame.sh` preflight and install steps against fake ssh/scp (`test/installFrame.test.ts`).
- Not tested: running the AppImage on arm64 (the CI/dev box has no arm64 docker access and the qemu library setup didn't finish), a real arm64 SSH target, SteamOS/KDE behavior, VR panels, the virtual keyboard, Tailscale userspace reachability. Brennan's first run on the Frame is the check.
