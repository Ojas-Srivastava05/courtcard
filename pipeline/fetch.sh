#!/bin/bash
# Download SC judgments (AWS Open Data, CC-BY-4.0) for years, extract text, discard PDFs.
# usage: pipeline/fetch.sh 2015 2025 [workers=3]
# Years are claimed with a lock directory, so several workers can run at once.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="https://indian-supreme-court-judgments.s3.amazonaws.com"
WORKERS="${3:-3}"

one_year() {
  y=$1
  [ -f "$ROOT/data/text/$y/.done" ] && return
  mkdir "$ROOT/data/raw/$y.lock" 2>/dev/null || return   # another worker has it
  mkdir -p "$ROOT/data/raw/$y" "$ROOT/data/text/$y" "$ROOT/data/meta"
  curl -sf -o "$ROOT/data/meta/$y.parquet" "$BASE/metadata/parquet/year=$y/metadata.parquet"
  curl -sf --retry 3 "$BASE/data/tar/year=$y/english/english.tar" | tar x -C "$ROOT/data/raw/$y"
  for f in "$ROOT/data/raw/$y"/*.pdf; do
    pdftotext "$f" "$ROOT/data/text/$y/$(basename "${f%.pdf}").txt" 2>/dev/null
  done
  rm -rf "$ROOT/data/raw/$y" "$ROOT/data/raw/$y.lock"
  touch "$ROOT/data/text/$y/.done"
  echo "$y: $(ls "$ROOT/data/text/$y" | wc -l | tr -d ' ') texts"
}
export -f one_year; export ROOT BASE
mkdir -p "$ROOT/data/raw"
seq "$1" "$2" | xargs -P "$WORKERS" -I{} bash -c 'one_year {}'
