#!/usr/bin/env sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
DEST="${1:-$ROOT/restored-static-pages}"
mkdir -p "$DEST"
tar -xzf "$ROOT/archive/static-page-snapshots.tar.gz" -C "$DEST"
echo "Static page snapshots extracted to: $DEST"
