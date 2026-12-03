#!/usr/bin/env bash
# Prints the one link that opens the VR office spike page already signed in (docs/VR-SPIKE.md).
# It reuses scripts/pair-hermes.sh --print (the same sign-in link the app uses) and puts its fields in the
# URL #fragment, which the browser never sends to any server. The link contains a sign-in token:
# only show it on your own screen, and don't paste it in chat.
#   scripts/vr-link.sh                        # page at http://<b-lab tailscale ip>:8765/
#   scripts/vr-link.sh http://127.0.0.1:8765  # page served somewhere else
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ORIGIN="${1:-http://$(tailscale ip -4 | head -n1):8765}"
LINK="$("$DIR/pair-hermes.sh" --print)"
[[ "$LINK" == dorkbot://connect\?* ]] || { echo "$LINK" >&2; exit 1; }
echo "${ORIGIN%/}/#${LINK#dorkbot://connect?}"
