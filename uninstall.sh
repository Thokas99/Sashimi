#!/usr/bin/env bash
set -euo pipefail

APP=org.gnome.NautilusPreviewer
HOST_DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
STATE="$HOST_DATA/sashimi/installed"
if [[ ! -s "$STATE" ]]; then
  echo 'No Sashimi installation record; nothing removed.'
  exit 0
fi
KIND="$(awk '$1 == "kind" {print $2; exit}' "$STATE")"
case "$KIND" in
  flatpak)
    APP_DATA="$HOME/.var/app/$APP/data"
    DATA_ROOT="$APP_DATA/sushi"
    MIME_BASE="$APP_DATA/mime"
    ;;
  native)
    DATA_ROOT="$HOST_DATA/sushi"
    MIME_BASE="$HOST_DATA/mime"
    ;;
  *)
    echo "Invalid Sashimi installation record; no files changed: $STATE" >&2
    exit 1
    ;;
esac

PLUGIN_DIR="$DATA_ROOT/plugins-1"
changed=0
expected_hash() {
  awk -v category="$1" -v path="$2" \
    '$1 == category && $2 == path {print $3; exit}' "$STATE"
}
matches_hash() {
  local path="$1" expected="$2" actual
  [[ -f "$path" && ! -L "$path" && -n "$expected" ]] || return 1
  actual="$(sha256sum -- "$path" | awk '{print $1}')"
  [[ "$actual" == "$expected" ]]
}

for relative in sashimi-data-preview.js sashimi-data-preview/renderer.js \
    sashimi-data-preview/parser.js sashimi-data-preview/formats.js; do
  target="$PLUGIN_DIR/$relative"
  if [[ -e "$target" || -L "$target" ]]; then
    if matches_hash "$target" "$(expected_hash plugin "$relative")"; then
      rm -f -- "$target"
    else
      echo "Preserved changed file: $target"
      changed=1
    fi
  fi
done

MIME_TARGET="$MIME_BASE/packages/sashimi.xml"
if [[ -e "$MIME_TARGET" || -L "$MIME_TARGET" ]]; then
  if matches_hash "$MIME_TARGET" "$(expected_hash mime sashimi.xml)"; then
    rm -f -- "$MIME_TARGET"
  else
    echo "Preserved changed MIME file: $MIME_TARGET"
    changed=1
  fi
fi
rmdir "$PLUGIN_DIR/sashimi-data-preview" 2>/dev/null || true
if command -v update-mime-database >/dev/null && [[ -d "$MIME_BASE" ]]; then
  if [[ "$KIND" == flatpak ]]; then
    XDG_DATA_HOME="$APP_DATA" update-mime-database "$MIME_BASE"
  else
    XDG_DATA_HOME="$HOST_DATA" update-mime-database "$MIME_BASE"
  fi
fi

if (( changed )); then
  echo 'User changes were preserved; the installation record remains for a later cleanup.'
else
  rm -f -- "$STATE"
  echo 'Sashimi files removed. Restart Sushi to apply.'
fi
