#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
APP=org.gnome.NautilusPreviewer
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT

make_tools() {
  local home="$1"
  mkdir -p "$home/bin" "$home/.local/share/mime/packages"
  cat > "$home/bin/flatpak" <<'EOF'
#!/usr/bin/env bash
case "$1" in
  info) [[ "${FAKE_FLATPAK:-0}" == 1 ]];;
  list) [[ "${FAKE_FLATPAK:-0}" == 1 ]] && printf 'org.gnome.NautilusPreviewer\t%s\n' "${FAKE_FLATPAK_VERSION:-51.0}";;
esac
EOF
  cat > "$home/bin/update-mime-database" <<'EOF'
#!/usr/bin/env bash
test -d "$1"
[[ "${XDG_DATA_HOME:-}" == "$(dirname -- "$1")" ]]
EOF
  chmod +x "$home/bin/flatpak" "$home/bin/update-mime-database"
}

run_install() {
  local home="$1" xdg="$2" data_dirs="$3"
  shift 3
  env HOME="$home" XDG_DATA_HOME="$xdg" XDG_DATA_DIRS="$data_dirs" PATH="$home/bin:$PATH" \
    "$@" bash "$ROOT/install.sh"
}

run_uninstall() {
  local home="$1" xdg="$2" data_dirs="$3"
  shift 3
  env HOME="$home" XDG_DATA_HOME="$xdg" XDG_DATA_DIRS="$data_dirs" PATH="$home/bin:$PATH" \
    "$@" bash "$ROOT/uninstall.sh"
}

home="$tmp/flatpak"
xdg="$home/.local/share"
make_tools "$home"
appdata="$home/.var/app/$APP/data"
mkdir -p "$appdata"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
plugins="$appdata/sushi/plugins-1"
test -s "$plugins/sashimi-data-preview.js"
test -s "$plugins/sashimi-data-preview/renderer.js"
test -s "$plugins/sashimi-data-preview/parser.js"
test -s "$plugins/sashimi-data-preview/formats.js"
test -s "$appdata/mime/packages/sashimi.xml"
test ! -e "$xdg/mime/packages/sashimi.xml"
printf 'unrelated plugin\n' > "$plugins/other.js"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
test -s "$plugins/sashimi-data-preview.js"
test -s "$plugins/other.js"
run_uninstall "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
test ! -e "$plugins/sashimi-data-preview.js"
test -s "$plugins/other.js"
test ! -e "$appdata/mime/packages/sashimi.xml"

# An existing unowned entry is preserved and blocks installation.
printf 'user plugin\n' > "$plugins/sashimi-data-preview.js"
if run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2 >/dev/null 2>&1; then
  echo 'installer replaced an unowned plugin' >&2; exit 1
fi
[[ $(cat "$plugins/sashimi-data-preview.js") == 'user plugin' ]]
rm "$plugins/sashimi-data-preview.js"

# Native Sushi is accepted only when its installed resource exposes plugin-api-1.
home="$tmp/native"
xdg="$home/custom-data"
make_tools "$home"
mkdir -p "$home/native/share/sushi" "$home/bin"
touch "$home/native/share/sushi/org.gnome.NautilusPreviewer.src.gresource"
cat > "$home/bin/sushi" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
cat > "$home/bin/gresource" <<'EOF'
#!/usr/bin/env bash
printf '/org/gnome/NautilusPreviewer/plugin-api-1.js\n'
EOF
chmod +x "$home/bin/sushi" "$home/bin/gresource"
run_install "$home" "$xdg" "$home/native/share" FAKE_FLATPAK=0
test -s "$xdg/sushi/plugins-1/sashimi-data-preview.js"
test -s "$xdg/mime/packages/sashimi.xml"
run_uninstall "$home" "$xdg" "$home/native/share" FAKE_FLATPAK=0
test ! -e "$xdg/sushi/plugins-1/sashimi-data-preview.js"
test ! -e "$xdg/mime/packages/sashimi.xml"

# User edits after install survive uninstall.
home="$tmp/changed"
xdg="$home/.local/share"
make_tools "$home"
mkdir -p "$home/.var/app/$APP/data"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.1
printf 'user edit\n' > "$home/.var/app/$APP/data/sushi/plugins-1/sashimi-data-preview.js"
run_uninstall "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.1
[[ $(cat "$home/.var/app/$APP/data/sushi/plugins-1/sashimi-data-preview.js") == 'user edit' ]]

# Existing files and backups from an older install remain untouched.
home="$tmp/legacy-files"
xdg="$home/.local/share"
make_tools "$home"
appdata="$home/.var/app/$APP/data"
old="$appdata/sushi"
backup="$old/bioinfo-preview-backup"
mkdir -p "$old/plugins-1" "$backup" "$appdata/mime/packages" "$xdg/mime/packages"
printf 'installed legacy table\n' > "$old/plugins-1/lab-table-preview.js"
printf 'installed legacy document\n' > "$old/plugins-1/lab-document-preview.js"
printf 'legacy project MIME\n' > "$appdata/mime/packages/sushi-bioinfo-preview.xml"
printf 'legacy project MIME\n' > "$xdg/mime/packages/sushi-bioinfo-preview.xml"
printf 'saved legacy table\n' > "$backup/plugins-1-lab-table-preview.js"
printf 'saved legacy document\n' > "$backup/plugins-1-lab-document-preview.js"
printf 'saved host MIME\n' > "$backup/host-existing-mime.xml"
cp "$old/plugins-1/lab-table-preview.js" "$tmp/expected-legacy-table"
cp "$old/plugins-1/lab-document-preview.js" "$tmp/expected-legacy-document"
cp "$appdata/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-flatpak-mime"
cp "$xdg/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-host-mime"
cp "$backup/plugins-1-lab-table-preview.js" "$tmp/expected-saved-table"
cp "$backup/plugins-1-lab-document-preview.js" "$tmp/expected-saved-document"
cp "$backup/host-existing-mime.xml" "$tmp/expected-saved-host-mime"
table_hash="$(sha256sum "$old/plugins-1/lab-table-preview.js" | cut -d' ' -f1)"
document_hash="$(sha256sum "$old/plugins-1/lab-document-preview.js" | cut -d' ' -f1)"
mime_hash="$(sha256sum "$appdata/mime/packages/sushi-bioinfo-preview.xml" | cut -d' ' -f1)"
printf 'plugins-1 51\nlab-table-preview.js %s\nlab-document-preview.js %s\nsushi-bioinfo-preview.xml %s\n' \
  "$table_hash" "$document_hash" "$mime_hash" > "$backup/.installed"
cp "$backup/.installed" "$tmp/legacy-installed-record"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
cmp -s "$old/plugins-1/lab-table-preview.js" "$tmp/expected-legacy-table"
cmp -s "$old/plugins-1/lab-document-preview.js" "$tmp/expected-legacy-document"
cmp -s "$appdata/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-flatpak-mime"
cmp -s "$xdg/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-host-mime"
cmp -s "$backup/.installed" "$tmp/legacy-installed-record"
cmp -s "$backup/plugins-1-lab-table-preview.js" "$tmp/expected-saved-table"
cmp -s "$backup/plugins-1-lab-document-preview.js" "$tmp/expected-saved-document"
cmp -s "$backup/host-existing-mime.xml" "$tmp/expected-saved-host-mime"
test ! -e "$backup/.migrated"
run_uninstall "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
cmp -s "$old/plugins-1/lab-table-preview.js" "$tmp/expected-legacy-table"
cmp -s "$old/plugins-1/lab-document-preview.js" "$tmp/expected-legacy-document"
cmp -s "$appdata/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-flatpak-mime"
cmp -s "$xdg/mime/packages/sushi-bioinfo-preview.xml" "$tmp/expected-legacy-host-mime"
cmp -s "$backup/.installed" "$tmp/legacy-installed-record"
cmp -s "$backup/plugins-1-lab-table-preview.js" "$tmp/expected-saved-table"
cmp -s "$backup/plugins-1-lab-document-preview.js" "$tmp/expected-saved-document"
cmp -s "$backup/host-existing-mime.xml" "$tmp/expected-saved-host-mime"
test ! -e "$backup/.migrated"

# An existing installation must still reject Sushi 50 after a downgrade.
home="$tmp/downgraded-sushi"
xdg="$home/.local/share"
make_tools "$home"
mkdir -p "$home/.var/app/$APP/data"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
appdata="$home/.var/app/$APP/data"
installed_plugin="$appdata/sushi/plugins-1/sashimi-data-preview.js"
installed_mime="$appdata/mime/packages/sashimi.xml"
cp "$installed_plugin" "$tmp/downgrade-expected-plugin"
cp "$installed_mime" "$tmp/downgrade-expected-mime"
cp "$xdg/sashimi/installed" "$tmp/downgrade-expected-state"
if run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=50.0 >/dev/null 2>&1; then
  echo 'installer accepted an existing installation after downgrade to Sushi 50' >&2; exit 1
fi
cmp -s "$installed_plugin" "$tmp/downgrade-expected-plugin"
cmp -s "$installed_mime" "$tmp/downgrade-expected-mime"
cmp -s "$xdg/sashimi/installed" "$tmp/downgrade-expected-state"
run_uninstall "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=50.0
test ! -e "$installed_plugin"
test ! -e "$installed_mime"

# An interrupted source update can be retried without accepting other edits.
home="$tmp/interrupted-update"
xdg="$home/.local/share"
make_tools "$home"
repo="$tmp/update-repo"
mkdir -p "$repo/src/sashimi-data-preview" "$repo/mime"
cp "$ROOT/install.sh" "$repo/install.sh"
cp "$ROOT/uninstall.sh" "$repo/uninstall.sh"
cp "$ROOT/mime/sashimi.xml" "$repo/mime/sashimi.xml"
cp "$ROOT/src/sashimi.js" "$repo/src/sashimi.js"
cp "$ROOT/src/sashimi-data-preview/"*.js "$repo/src/sashimi-data-preview/"
cat > "$home/bin/install" <<'EOF'
#!/usr/bin/env bash
if [[ "${FAIL_INSTALL_AFTER_FIRST:-0}" == 1 ]]; then
  call_count=0
  [[ ! -f "$INSTALL_COUNT_FILE" ]] || read -r call_count < "$INSTALL_COUNT_FILE"
  call_count=$((call_count + 1))
  printf '%s\n' "$call_count" > "$INSTALL_COUNT_FILE"
  if (( call_count > 1 )); then
    echo 'simulated install interruption' >&2
    exit 1
  fi
fi
exec /usr/bin/install "$@"
EOF
chmod +x "$home/bin/install"
original_root="$ROOT"
ROOT="$repo"
mkdir -p "$home/.var/app/$APP/data"
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
printf '\n// source update\n' >> "$repo/src/sashimi.js"
if run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2 \
    FAIL_INSTALL_AFTER_FIRST=1 INSTALL_COUNT_FILE="$tmp/install-count" >/dev/null 2>&1; then
  echo 'installer did not stop at the simulated partial update' >&2; exit 1
fi
run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
cmp -s "$repo/src/sashimi.js" "$home/.var/app/$APP/data/sushi/plugins-1/sashimi-data-preview.js"
run_uninstall "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=51.2
ROOT="$original_root"

# Sushi 50 is never modified.
home="$tmp/old-sushi"
xdg="$home/.local/share"
make_tools "$home"
mkdir -p "$home/.var/app/$APP/data"
if run_install "$home" "$xdg" '' FAKE_FLATPAK=1 FAKE_FLATPAK_VERSION=50.0 >/dev/null 2>&1; then
  echo 'installer accepted GTK3 Sushi' >&2; exit 1
fi
test ! -e "$home/.var/app/$APP/data/sushi/plugins-1/sashimi-data-preview.js"

echo 'Flatpak/native install, idempotence, and user-file safety passed.'
