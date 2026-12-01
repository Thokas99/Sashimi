#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
command -v update-mime-database >/dev/null || {
  echo 'shared-mime-info (update-mime-database) is required for MIME tests' >&2
  exit 1
}
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/data/mime/packages"
cp "$ROOT/mime/sashimi.xml" "$tmp/data/mime/packages/"
XDG_DATA_HOME="$tmp/data" update-mime-database "$tmp/data/mime" >/dev/null
globs="$tmp/data/mime/globs2"
for pattern in '*.bed' '*.bedgraph' '*.narrowpeak' '*.broadpeak' '*.gff' '*.gff3' '*.gtf' '*.vcf'; do
  grep -Fq ":$pattern" "$globs" || { echo "Missing MIME glob: $pattern" >&2; exit 1; }
done
for pattern in '*.csv' '*.tsv' '*.txt' '*.md' '*.mtx' '*.vcf.gz' '*.parquet' '*.h5ad'; do
  if grep -Fq ":$pattern" "$globs"; then
    echo "Sashimi must not register generic or unsupported MIME type: $pattern" >&2
    exit 1
  fi
done
grep -Fq 'text/x-sashimi-bed' "$ROOT/mime/sashimi.xml"
grep -Fq 'text/x-sashimi-gff' "$ROOT/mime/sashimi.xml"
grep -Fq 'text/x-sashimi-vcf' "$ROOT/mime/sashimi.xml"
echo 'Sashimi MIME XML compiled with only the supported custom types.'
