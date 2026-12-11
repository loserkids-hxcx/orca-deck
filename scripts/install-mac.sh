#!/usr/bin/env bash
# Orca Deck - macOS installer
# Installs the plugin into Ulanzi Studio and creates the "Orca (Mac)" preset linked to Orca.app.
#
#   ./scripts/install-mac.sh              copy plugin + install preset
#   ./scripts/install-mac.sh --dev        symlink (live edits) + preset
#   ./scripts/install-mac.sh --no-profile
#   ./scripts/install-mac.sh --uninstall
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN_NAME="com.ulanzi.orcadeck.ulanziPlugin"
PLUGIN_SRC="$REPO_ROOT/plugin/$PLUGIN_NAME"
STUDIO_DIR="$HOME/Library/Application Support/Ulanzi/UlanziDeck"
PLUGINS_DIR="$STUDIO_DIR/Plugins"
PLUGIN_DEST="$PLUGINS_DIR/$PLUGIN_NAME"

DEV=0; NO_PROFILE=0; UNINSTALL=0
for arg in "$@"; do
  case "$arg" in
    --dev) DEV=1 ;;
    --no-profile) NO_PROFILE=1 ;;
    --uninstall) UNINSTALL=1 ;;
    *) echo "Unknown option: $arg"; exit 2 ;;
  esac
done

find_node() {
  for app in "/Applications/Ulanzi Studio.app" "$HOME/Applications/Ulanzi Studio.app"; do
    if [ -d "$app" ]; then
      local n
      n="$(find "$app" -type f -name node -perm -u+x 2>/dev/null | head -n 1 || true)"
      if [ -n "$n" ]; then echo "$n"; return 0; fi
    fi
  done
  if command -v node >/dev/null 2>&1; then command -v node; return 0; fi
  return 1
}

if [ ! -d "$STUDIO_DIR" ]; then
  echo "Ulanzi Studio data folder not found: $STUDIO_DIR"
  echo "Install and open Ulanzi Studio once first."
  exit 1
fi

if [ "$UNINSTALL" = 1 ]; then
  rm -rf "$PLUGIN_DEST"
  echo "Plugin removed. Delete the 'Orca (Mac)' preset inside Ulanzi Studio if you no longer need it."
  exit 0
fi

mkdir -p "$PLUGINS_DIR"
rm -rf "$PLUGIN_DEST"
if [ "$DEV" = 1 ]; then
  ln -s "$PLUGIN_SRC" "$PLUGIN_DEST"
  echo "Plugin linked (dev): $PLUGIN_DEST -> $PLUGIN_SRC"
else
  cp -R "$PLUGIN_SRC" "$PLUGIN_DEST"
  rm -f "$PLUGIN_DEST/libs/bridge-port.js" "$PLUGIN_DEST/debug.log"
  echo "Plugin installed: $PLUGIN_DEST"
fi

if [ "$NO_PROFILE" = 0 ]; then
  NODE="$(find_node)" || { echo "Node.js not found (Ulanzi Studio bundle or PATH). Install Node 18+ or run with --no-profile."; exit 1; }
  "$NODE" "$REPO_ROOT/scripts/build-profiles.js" --install
fi

cat <<'EOF'

Done. Quit Ulanzi Studio (menu bar > Quit) and open it again.
The "Orca (Mac)" preset opens automatically whenever Orca is the frontmost app.

One-time permission for the shortcut keys:
  System Settings > Privacy & Security > Accessibility > enable "Ulanzi Studio".
EOF
