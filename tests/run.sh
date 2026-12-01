#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

bash -n install.sh uninstall.sh tests/*.sh
for file in src/sashimi.js src/sashimi-data-preview/*.js tests/gtk-smoke.mjs; do
  node --check "$file"
done
node tests/parser.test.mjs
node tests/renderer.test.mjs
bash tests/install.test.sh
bash tests/mime.test.sh
bash tests/gtk-smoke.test.sh
