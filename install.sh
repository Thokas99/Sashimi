#!/usr/bin/env bash
set -euo pipefail

APP=org.gnome.NautilusPreviewer
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
HOST_DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
[[ "$HOST_DATA" == /* ]] || { echo 'XDG_DATA_HOME must be an absolute path.' >&2; exit 1; }
command -v update-mime-database >/dev/null || {
  echo 'Install shared-mime-info (update-mime-database) first.' >&2; exit 1;
}

SOURCES=(
  "$ROOT/src/sashimi.js"
  "$ROOT/src/sashimi-data-preview/renderer.js"
  "$ROOT/src/sashimi-data-preview/parser.js"
  "$ROOT/src/sashimi-data-preview/formats.js"
)
PLUGIN_FILES=(
  sashimi-data-preview.js
  sashimi-data-preview/renderer.js
  sashimi-data-preview/parser.js
  sashimi-data-preview/formats.js
)
for source in "${SOURCES[@]}" "$ROOT/mime/sashimi.xml"; do
  [[ -s "$source" ]] || { echo "Missing Sashimi source: $source" >&2; exit 1; }
done

STATE_ROOT="$HOST_DATA/sashimi"
STATE="$STATE_ROOT/installed"
BACKUP="$STATE_ROOT/backup"
KIND=''
ACTIVE=0
if [[ -s "$STATE" ]]; then
  KIND="$(awk '$1 == "kind" {print $2; exit}' "$STATE")"
  [[ "$KIND" == flatpak || "$KIND" == native ]] || {
    echo "Invalid Sashimi installation record: $STATE" >&2; exit 1;
  }
  ACTIVE=1
  if [[ "$KIND" == flatpak ]]; then
    if ! command -v flatpak >/dev/null || ! flatpak info "$APP" >/dev/null 2>&1; then
      echo 'Recorded Flatpak Sushi installation is no longer available.' >&2
      exit 1
    fi
    version="$(flatpak list --app --columns=application,version 2>/dev/null |
      awk -v app="$APP" '$1 == app {print $2; exit}')"
    if ! [[ "$version" =~ ^([0-9]+) ]] || (( BASH_REMATCH[1] < 51 )); then
      echo 'Sashimi requires Sushi 51 or newer; the recorded Flatpak is incompatible.' >&2
      exit 1
    fi
  else
    native_api=0
    if command -v sushi >/dev/null && command -v gresource >/dev/null; then
      IFS=: read -r -a dataDirs <<< "${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
      for dataDir in "${dataDirs[@]}"; do
        [[ -n "$dataDir" ]] || continue
        resource="$dataDir/sushi/org.gnome.NautilusPreviewer.src.gresource"
        if [[ -f "$resource" ]] && gresource list "$resource" 2>/dev/null |
            grep -Fxq '/org/gnome/NautilusPreviewer/plugin-api-1.js'; then
          native_api=1
          break
        fi
      done
    fi
    if [[ "$native_api" != 1 ]]; then
      echo 'Recorded native Sushi installation no longer exposes plugin-api-1.' >&2
      exit 1
    fi
  fi
else
  if command -v flatpak >/dev/null && flatpak info "$APP" >/dev/null 2>&1; then
    version="$(flatpak list --app --columns=application,version 2>/dev/null |
      awk -v app="$APP" '$1 == app {print $2; exit}')"
    if [[ "$version" =~ ^([0-9]+) ]] && (( BASH_REMATCH[1] >= 51 )); then
      KIND=flatpak
    fi
  fi
  if [[ -z "$KIND" ]] && command -v sushi >/dev/null && command -v gresource >/dev/null; then
    IFS=: read -r -a dataDirs <<< "${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
    for dataDir in "${dataDirs[@]}"; do
      [[ -n "$dataDir" ]] || continue
      resource="$dataDir/sushi/org.gnome.NautilusPreviewer.src.gresource"
      if [[ -f "$resource" ]] && gresource list "$resource" 2>/dev/null |
          grep -Fxq '/org/gnome/NautilusPreviewer/plugin-api-1.js'; then
        KIND=native
        break
      fi
    done
  fi
  [[ -n "$KIND" ]] || {
    echo 'Sushi 51+ was not found or its plugin-api-1 could not be verified.' >&2
    exit 1
  }
fi

case "$KIND" in
  flatpak)
    APP_DATA="$HOME/.var/app/$APP/data"
    DATA_ROOT="$APP_DATA/sushi"
    MIME_BASE="$APP_DATA/mime"
    ;;
  native)
    APP_DATA=''
    DATA_ROOT="$HOST_DATA/sushi"
    MIME_BASE="$HOST_DATA/mime"
    ;;
esac
PLUGIN_DIR="$DATA_ROOT/plugins-1"
MIME_TARGET="$MIME_BASE/packages/sashimi.xml"

installed_hash() {
  awk -v category="$1" -v path="$2" \
    '$1 == category && $2 == path {print $3; exit}' "$STATE"
}

matches_hash() {
  local path="$1" expected="$2" actual
  [[ -f "$path" && ! -L "$path" && -n "$expected" ]] || return 1
  actual="$(sha256sum -- "$path" | awk '{print $1}')"
  [[ "$actual" == "$expected" ]]
}

check_destination() {
  local category="$1" relative="$2" path="$3" source="$4" expected current
  if [[ "$ACTIVE" == 1 ]]; then
    expected="$(installed_hash "$category" "$relative")"
    current="$(sha256sum -- "$source" | awk '{print $1}')"
    if [[ -e "$path" || -L "$path" ]] &&
        ! matches_hash "$path" "$expected" && ! matches_hash "$path" "$current"; then
      echo "Preserved changed file; resolve it before reinstalling: $path" >&2
      exit 1
    fi
  elif [[ -e "$path" || -L "$path" ]]; then
    echo "Preserved unowned file; cannot install over it: $path" >&2
    exit 1
  fi
}

for index in "${!PLUGIN_FILES[@]}"; do
  check_destination plugin "${PLUGIN_FILES[$index]}" \
    "$PLUGIN_DIR/${PLUGIN_FILES[$index]}" "${SOURCES[$index]}"
done
check_destination mime sashimi.xml "$MIME_TARGET" "$ROOT/mime/sashimi.xml"
if [[ "$ACTIVE" == 0 && -e "$PLUGIN_DIR/sashimi-data-preview" ]]; then
  echo "Preserved existing directory; cannot install Sashimi helpers: $PLUGIN_DIR/sashimi-data-preview" >&2
  exit 1
fi

mkdir -p "$STATE_ROOT" "$BACKUP" "$PLUGIN_DIR" "$MIME_BASE/packages"

write_state() {
  local temp="$STATE.tmp"
  {
    printf 'kind %s\n' "$KIND"
    for index in "${!PLUGIN_FILES[@]}"; do
      printf 'plugin %s %s\n' "${PLUGIN_FILES[$index]}" \
        "$(sha256sum -- "${SOURCES[$index]}" | awk '{print $1}')"
    done
    printf 'mime sashimi.xml %s\n' "$(sha256sum -- "$ROOT/mime/sashimi.xml" | awk '{print $1}')"
  } > "$temp"
  mv -f -- "$temp" "$STATE"
}

[[ "$ACTIVE" == 1 ]] || write_state
for index in "${!PLUGIN_FILES[@]}"; do
  destination="$PLUGIN_DIR/${PLUGIN_FILES[$index]}"
  mkdir -p "$(dirname -- "$destination")"
  install -m 0644 "${SOURCES[$index]}" "$destination"
done
install -m 0644 "$ROOT/mime/sashimi.xml" "$MIME_TARGET"
[[ "$ACTIVE" == 0 ]] || write_state
if [[ "$KIND" == flatpak ]]; then
  XDG_DATA_HOME="$APP_DATA" update-mime-database "$MIME_BASE"
else
  XDG_DATA_HOME="$HOST_DATA" update-mime-database "$MIME_BASE"
fi
echo "Sashimi installed for Sushi 51+ ($KIND). Restart Sushi to apply."
