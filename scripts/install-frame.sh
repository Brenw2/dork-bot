#!/usr/bin/env bash
# Installs the Dork Bot arm64 AppImage on a Steam Frame over SSH (docs/FRAME.md). No sudo, nothing on b-lab changes.
#   scripts/install-frame.sh <frame-host>            checks the Frame, copies the AppImage, adds the app menu entry
#   scripts/install-frame.sh <frame-host> --pair     ...then signs the Frame's app in to Hermes (run on b-lab)
#   scripts/install-frame.sh <frame-host> --check    only check the Frame's one-time setup
#   --appimage <file>   use this AppImage (default: the one npm run pack:arm64 built in desktop/dist/)
# <frame-host>: a Tailscale name or LAN IP, or user@host (default user: your own).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
HOST=""; PAIR=0; CHECK=0; APPIMAGE=""
while (( $# )); do
  case "$1" in
    --pair) PAIR=1 ;;
    --check) CHECK=1 ;;
    --appimage) shift; APPIMAGE="${1:-}" ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    -*) echo "Unknown option $1"; exit 2 ;;
    *) HOST="$1" ;;
  esac
  shift
done
[[ -n "$HOST" ]] || { echo "Usage: scripts/install-frame.sh <frame-host> [--pair] [--check] [--appimage file]"; exit 2; }
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST")
SCP=(scp -q -o BatchMode=yes -o ConnectTimeout=10)

# Runs on the Frame (sent over stdin): one key=value line per thing we need.
probe() {
  cat <<'EOS'
echo "arch=$(uname -m)"
echo "os=$(. /etc/os-release 2>/dev/null; echo "${ID:-unknown}")"
if [ -S "/run/user/$(id -u)/wayland-0" ]; then echo session=wayland; elif [ -S /tmp/.X11-unix/X0 ]; then echo session=x11; else echo session=none; fi
if command -v xdg-open >/dev/null; then echo xdg=yes; else echo xdg=no; fi
if command -v tailscale >/dev/null; then if tailscale status >/dev/null 2>&1; then echo tailscale=up; else echo tailscale=down; fi; else echo tailscale=missing; fi
EOS
}

echo "==> Checking the Frame ($HOST)"
if ! OUT=$(probe | "${SSH[@]}" 'bash -s' 2>&1); then
  echo "Can't SSH to $HOST with a key (no password prompts here)."
  echo "  Fix: on the Frame, desktop mode: Konsole → 'passwd' (set one), 'sudo systemctl enable --now sshd'."
  echo "  Then on b-lab: ssh-copy-id $HOST   (and check the name/IP: tailscale status, or the Frame's Wi-Fi settings)."
  echo "  ssh said: $(tail -n1 <<<"$OUT")"
  exit 1
fi
get() { sed -n "s/^$1=//p" <<<"$OUT" | head -n1; }
ARCH=$(get arch); SESSION=$(get session); XDG=$(get xdg); TS=$(get tailscale)
BAD=0; WARN=0
if [[ "$ARCH" != aarch64 && "$ARCH" != arm64 ]]; then
  echo "NOT an arm64 machine: $HOST reports '$ARCH'. This build is for the Steam Frame (arm64). Wrong host?"; BAD=1
else echo "  ok   arm64 ($(get os))"; fi
if [[ "$XDG" != yes ]]; then
  echo "  MISSING xdg-open on the Frame (needed to open dorkbot:// sign-in links)."; BAD=1
else echo "  ok   xdg-open"; fi
if [[ "$SESSION" == none ]]; then
  echo "  MISSING a desktop session on the Frame: switch to desktop mode (Steam button → Power → Switch to Desktop) and stay there."
  echo "           The app installs fine without it, but sign-in (--pair) and first launch need it."; WARN=1
else echo "  ok   desktop session ($SESSION)"; fi
case "$TS" in
  up) echo "  ok   Tailscale is up" ;;
  down) echo "  MISSING Tailscale isn't connected on the Frame. The app reaches Hermes over Tailscale: start it (docs/FRAME.md → Tailscale)."; WARN=1 ;;
  *) echo "  MISSING Tailscale on the Frame (docs/FRAME.md → Tailscale). The app can't reach Hermes without it."; WARN=1 ;;
esac
(( BAD )) && { echo "Fix the above, then run this again."; exit 1; }
(( CHECK )) && { (( WARN )) && echo "Checks done, with the gaps above." || echo "All checks pass."; exit 0; }

[[ -n "$APPIMAGE" ]] || APPIMAGE=$(ls -t "$ROOT"/desktop/dist/dork-bot-*-arm64.AppImage 2>/dev/null | head -n1 || true)
[[ -f "$APPIMAGE" ]] || { echo "No AppImage. Run: npm run pack:arm64  (or download the CI artifact 'dork-bot-arm64-appimage') and pass --appimage <file>."; exit 1; }
ICON="$ROOT/assets/icon.png"

echo "==> Installing $(basename "$APPIMAGE")"
FHOME=$("${SSH[@]}" 'echo $HOME')
APPS="$FHOME/Applications"
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
cat >"$TMP" <<EOF
[Desktop Entry]
Type=Application
Name=Dork Bot
Comment=Your AI teammates on Hermes
Exec=env APPIMAGE_EXTRACT_AND_RUN=1 "$APPS/Dork-Bot.AppImage" %u
Icon=$APPS/dork-bot.png
Terminal=false
Categories=Network;Chat;
MimeType=x-scheme-handler/dorkbot;
StartupWMClass=dork-bot
EOF
"${SSH[@]}" 'mkdir -p ~/Applications ~/.local/share/applications'
# Copy under a temp name, then move: replaces a running copy without "text file busy".
"${SCP[@]}" "$APPIMAGE" "$HOST:Applications/.Dork-Bot.AppImage.new"
"${SCP[@]}" "$ICON" "$HOST:Applications/dork-bot.png"
"${SCP[@]}" "$TMP" "$HOST:.local/share/applications/dork-bot.desktop"
"${SSH[@]}" 'chmod +x ~/Applications/.Dork-Bot.AppImage.new && mv -f ~/Applications/.Dork-Bot.AppImage.new ~/Applications/Dork-Bot.AppImage && xdg-mime default dork-bot.desktop x-scheme-handler/dorkbot; update-desktop-database ~/.local/share/applications 2>/dev/null || true'
echo "Installed to $APPS (app menu: Dork Bot; dorkbot:// links open it)."

if (( PAIR )); then
  if [[ "$SESSION" == none ]]; then
    echo "Skipping sign-in: the Frame has no desktop session. Switch to desktop mode, then run: scripts/install-frame.sh $HOST --pair"
  else
    echo "==> Signing in (the link has a token; it goes over SSH stdin, not onto a command line)"
    PAIR_CMD=${PAIR_CMD:-"$ROOT/scripts/pair-hermes.sh --print"}
    LINK=$($PAIR_CMD | grep '^dorkbot://' | tail -n1) || { echo "Couldn't get a sign-in link from Hermes ($PAIR_CMD)."; exit 1; }
    "${SSH[@]}" 'read -r L; U=$(id -u); XDG_RUNTIME_DIR=/run/user/$U WAYLAND_DISPLAY=wayland-0 DISPLAY=${DISPLAY:-:0} nohup xdg-open "$L" >/dev/null 2>&1 &' <<<"$LINK"
    echo "Sent. Look at the Frame's screen: Dork Bot should open signed in and bring in your bots."
  fi
fi

cat <<EOF

Add it to Steam so it shows in VR (once, on the Frame in desktop mode):
  Steam → Games → Add a Non-Steam Game to My Library → find "Dork Bot" in the list → Add Selected Programs.
  (If it isn't listed: Browse… → $APPS/Dork-Bot.AppImage.)
Then it's in your Library; open it from there in VR.
EOF
