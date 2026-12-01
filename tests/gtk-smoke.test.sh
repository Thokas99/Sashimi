#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if ! command -v gjs >/dev/null; then
  if [[ "${SASHIMI_GTK_SMOKE_REQUIRED:-0}" == 1 ]]; then
    echo 'GTK smoke checks require gjs.' >&2
    exit 1
  fi
  echo 'Skipped GTK smoke checks (gjs is unavailable).'
  exit 0
fi
if command -v xvfb-run >/dev/null; then
  USE_XVFB=1
elif gjs -c "imports.gi.versions.Gtk = '4.0'; print(imports.gi.Gtk.init_check());" 2>/dev/null | grep -qx true; then
  USE_XVFB=0
else
  if [[ "${SASHIMI_GTK_SMOKE_REQUIRED:-0}" == 1 ]]; then
    echo 'GTK smoke checks require xvfb-run or an available display.' >&2
    exit 1
  fi
  echo 'Skipped GTK smoke checks (xvfb-run or a GTK display is unavailable).'
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/plugin/sashimi-data-preview"
cp "$ROOT/src/sashimi.js" "$tmp/plugin/sashimi-data-preview.js"
cp "$ROOT/src/sashimi-data-preview/"*.js "$tmp/plugin/sashimi-data-preview/"
sed -i \
  -e "s|import {Renderer, ResizePolicy} from 'resource://org/gnome/NautilusPreviewer/plugin-api-1.js';|const Renderer = {}; const ResizePolicy = {MAX_SIZE: 0, NAT_SIZE: 1};|" \
  -e 's/Implements: \[Renderer\]/Implements: []/' \
  "$tmp/plugin/sashimi-data-preview/renderer.js"
node --input-type=module - "$tmp/input.csv" <<'EOF'
import {writeFileSync} from 'node:fs';
writeFileSync(process.argv[2], Buffer.concat([
    Buffer.from('id,value\n1,'), Buffer.alloc(65_521, 120), Buffer.from('\n2,'),
    Buffer.from([0xc3, 0xa9]), Buffer.from('\n'),
]));
EOF
node --input-type=module - "$tmp/wide.csv" <<'EOF'
import {writeFileSync} from 'node:fs';
const columns = Array.from({length: 6}, (_, i) => `column${i}`);
const values = Array.from({length: 6}, () => 'x'.repeat(300));
writeFileSync(process.argv[2], `id,${columns.join(',')}\n1,${values.join(',')}\n`);
EOF
node --input-type=module - "$tmp/large.csv" <<'EOF'
import {openSync, writeSync, closeSync} from 'node:fs';
const path = process.argv[2];
const fd = openSync(path, 'w');
const block = Buffer.from('x\n'.repeat(32_768));
writeSync(fd, Buffer.from('id\n'));
for (let size = 3; size < 12 * 1024 * 1024 + 65_536; size += block.length)
    writeSync(fd, block);
closeSync(fd);
EOF
node --input-type=module - "$tmp/exact.gff3" <<'EOF'
import {writeFileSync} from 'node:fs';
const bytes = 12 * 1024 * 1024;
writeFileSync(process.argv[2], Buffer.concat([Buffer.from('#'), Buffer.alloc(bytes - 1, 120)]));
EOF
node --input-type=module - "$tmp/over.gff3" <<'EOF'
import {writeFileSync} from 'node:fs';
const bytes = 12 * 1024 * 1024;
writeFileSync(process.argv[2], Buffer.concat([Buffer.from('#'), Buffer.alloc(bytes, 120)]));
EOF
if [[ "$USE_XVFB" == 1 ]]; then
  xvfb-run -a gjs --module "$ROOT/tests/gtk-smoke.mjs" \
    "$tmp/plugin/sashimi-data-preview.js" "$tmp/input.csv" "$tmp/large.csv" "$tmp/wide.csv" "$tmp/exact.gff3" "$tmp/over.gff3"
else
  gjs --module "$ROOT/tests/gtk-smoke.mjs" \
    "$tmp/plugin/sashimi-data-preview.js" "$tmp/input.csv" "$tmp/large.csv" "$tmp/wide.csv" "$tmp/exact.gff3" "$tmp/over.gff3"
fi
