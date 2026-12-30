#!/usr/bin/env python3
"""Download the public Supabase Storage assets listed in storage.inventory.json."""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "supabase" / "storage.inventory.json"
OUTPUT = ROOT / "restored-assets"

def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    project_ref = manifest["project_ref"]
    base_url = os.environ.get("SUPABASE_URL", f"https://{project_ref}.supabase.co").rstrip("/")
    objects = manifest.get("public_objects") or []
    if not objects:
        raise SystemExit("No public Storage objects found in manifest.")
    completed = 0
    for item in objects:
        bucket = item["bucket"]
        object_path = item["path"]
        destination = (OUTPUT / bucket / object_path).resolve()
        if OUTPUT.resolve() not in destination.parents:
            raise SystemExit(f"Unsafe object path in manifest: {object_path}")
        destination.parent.mkdir(parents=True, exist_ok=True)
        expected_size = item.get("size_bytes")
        if destination.exists() and expected_size and destination.stat().st_size == expected_size:
            completed += 1
            continue
        url = f"{base_url}/storage/v1/object/public/{quote(bucket, safe='')}/{quote(object_path, safe='/')}"
        request = Request(url, headers={"User-Agent": "Ayusokti-Recovery/1.0"})
        with urlopen(request, timeout=90) as response, destination.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
        if expected_size and destination.stat().st_size != expected_size:
            destination.unlink(missing_ok=True)
            raise RuntimeError(f"Size mismatch after download: {bucket}/{object_path}")
        completed += 1
        print(f"[{completed}/{len(objects)}] {bucket}/{object_path}")
    print(f"Restored {completed} public assets into {OUTPUT}")

if __name__ == "__main__":
    main()
