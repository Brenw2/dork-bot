#!/usr/bin/env bash
# Launches the Dork Bot VR office on the Steam Frame from b-lab, over SSH (docs/VR-SPIKE.md). No sudo, no browser
# security flags, nothing on the Frame's Tailscale or sign-in changes. It:
#   1. builds the page (npm run vr:build),
#   2. copies the page and the relay into ~/.local/share/dork-bot-vr/ on the Frame (only that folder),
#   3. starts the relay on the Frame (the app's own Electron runs it as Node; it reaches b-lab through the
#      Frame's Tailscale SOCKS proxy 127.0.0.1:1055) and gives it a fresh sign-in token on stdin,
#   4. opens the page in the Frame's Chromium (Flatpak) at http://127.0.0.1:8765/ (localhost is a secure
#      context, so WebXR and the microphone work with no flag).
#   scripts/vr-frame.sh [frame-host]            default host: frame (the ssh alias)
#   scripts/vr-frame.sh [frame-host] --check    only check the Frame
#   scripts/vr-frame.sh [frame-host] --no-browser   everything except opening Chromium
#   scripts/vr-frame.sh [frame-host] --stop     stop the relay on the Frame
#   FRAME_DISPLAY=:1 (default)  the Frame's X display; FRAME_SOCKS=127.0.0.1:1055; VR_PORT=8765
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
HOST=frame; CHECK=0; BROWSER=1; STOP=0
for a in "$@"; do
  case "$a" in
    --check) CHECK=1 ;;
    --no-browser) BROWSER=0 ;;
    --stop) STOP=1 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    -*) echo "Unknown option $a"; exit 2 ;;
    *) HOST="$a" ;;
  esac
done
DISPLAY_NAME=${FRAME_DISPLAY:-:1}; SOCKS=${FRAME_SOCKS:-127.0.0.1:1055}; PORT=${VR_PORT:-8765}
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST")
DIR='$HOME/.local/share/dork-bot-vr'
# pkill -f matches the whole command line, and the shell that runs our remote command has this pattern's text in its
# own command line (#98). So the pattern is anchored to a process that starts with an absolute path and has the relay
# as its next word (the app's Electron running relay.mjs); the shell's line starts with "bash -c" (or "/bin/bash -c"),
# and "[d]ork" cannot match its own text either. test/vrFrameScript.test.ts holds this.
RELAY_PAT='^/[^ ]* [^ ]*[d]ork-bot-vr/relay\.mjs'

if (( STOP )); then
  "${SSH[@]}" "pkill -f '$RELAY_PAT' && echo 'Relay stopped.' || echo 'No relay was running.'"
  exit 0
fi

probe() {
  cat <<EOS
echo "arch=\$(uname -m)"
[ -x "\$HOME/Applications/Dork-Bot.AppImage" ] && echo app=yes || echo app=no
flatpak info org.chromium.Chromium >/dev/null 2>&1 && echo chromium=yes || echo chromium=no
ss -ltn 2>/dev/null | grep -q ":${SOCKS##*:} " && echo socks=yes || echo socks=no
[ -S "/tmp/.X11-unix/X${DISPLAY_NAME#:}" ] && echo display=yes || echo display=no
EOS
}
echo "==> Checking the Frame ($HOST)"
OUT=$(probe | "${SSH[@]}" "bash -s" 2>&1) || { echo "Can't ssh to $HOST: $(tail -n1 <<<"$OUT")"; exit 1; }
get() { sed -n "s/^$1=//p" <<<"$OUT" | head -n1; }
BAD=0
[[ "$(get arch)" == aarch64 ]] && echo "  ok   arm64" || { echo "  NOT arm64: this is for the Frame"; BAD=1; }
[[ "$(get app)" == yes ]] && echo "  ok   Dork Bot app (its Electron runs the relay)" || { echo "  MISSING ~/Applications/Dork-Bot.AppImage: run scripts/install-frame.sh $HOST first (docs/FRAME.md)"; BAD=1; }
[[ "$(get chromium)" == yes ]] && echo "  ok   Chromium (Flatpak)" || { echo "  MISSING Chromium: on the Frame, install org.chromium.Chromium from Discover"; BAD=1; }
[[ "$(get socks)" == yes ]] && echo "  ok   Tailscale SOCKS proxy on $SOCKS" || { echo "  MISSING the Tailscale SOCKS proxy on $SOCKS: Tailscale is down or not in userspace mode (docs/FRAME.md)"; BAD=1; }
[[ "$(get display)" == yes ]] && echo "  ok   display $DISPLAY_NAME" || { echo "  MISSING display $DISPLAY_NAME: switch the Frame to desktop mode, or set FRAME_DISPLAY"; BAD=1; }
(( BAD )) && exit 1
(( CHECK )) && { echo "All checks pass."; exit 0; }

ENV_FILE="$HOME/.config/dork-bot/serve.env"
[[ -f "$ENV_FILE" ]] || { echo "Run scripts/setup-bot-manager.sh first."; exit 1; }
ADMIN=$(sed -n 's/^HERMES_DASHBOARD_PUBLIC_URL=//p' "$ENV_FILE" | tr -d '"' | head -n1)
[[ -n "$ADMIN" ]] || { echo "HERMES_DASHBOARD_PUBLIC_URL is missing in $ENV_FILE."; exit 1; }
CHAT="https://$(sed -E 's#^https?://([^:/]+).*#\1#' <<<"$ADMIN")"

echo "==> Building the page"
(cd "$ROOT" && npm run vr:build >/dev/null)

echo "==> Copying the page and the relay to the Frame ($DIR)"
tar -C "$ROOT" -czf - dist-vr web/vr/relay.mjs | "${SSH[@]}" "mkdir -p $DIR && tar -xzf - -C $DIR && mv -f $DIR/web/vr/relay.mjs $DIR/relay.mjs"

echo "==> Starting the relay (the sign-in token goes over SSH stdin, not onto a command line)"
LINK=$("$ROOT/scripts/pair-hermes.sh" --print | grep '^dorkbot://' | tail -n1) || { echo "Couldn't get a sign-in link from Hermes."; exit 1; }
"${SSH[@]}" "pkill -f '$RELAY_PAT' || true; read -r LINK; printf '%s\n' \"\$LINK\" | APPIMAGE_EXTRACT_AND_RUN=1 ELECTRON_RUN_AS_NODE=1 nohup \$HOME/Applications/Dork-Bot.AppImage $DIR/relay.mjs --admin '$ADMIN' --chat '$CHAT' --socks $SOCKS --dist $DIR/dist-vr --port $PORT --rt-stdin >$DIR/relay.log 2>&1 &
sleep 3; cat $DIR/relay.log" <<<"$LINK"
if ! "${SSH[@]}" "curl -fsS -m 5 http://127.0.0.1:$PORT/r/config.json >/dev/null"; then
  echo "The relay didn't start on the Frame. See ~/.local/share/dork-bot-vr/relay.log there."; exit 1
fi
echo "Relay is up on the Frame at http://127.0.0.1:$PORT/ (no browser flag needed)."

if (( BROWSER )); then
  echo "==> Opening Chromium on the Frame"
  "${SSH[@]}" "DISPLAY=$DISPLAY_NAME nohup flatpak run org.chromium.Chromium --user-data-dir=\$HOME/.var/app/org.chromium.Chromium/dork-vr --proxy-server=socks5://$SOCKS --enable-features=WebXR,OpenXR http://127.0.0.1:$PORT/ >/dev/null 2>&1 &"
  echo "Opened. On the Frame: allow the microphone, then press Enter VR."
fi
echo "Stop the relay later with: scripts/vr-frame.sh $HOST --stop"
