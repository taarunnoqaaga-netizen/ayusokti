#!/usr/bin/env python3
"""Download public Supabase Storage assets and verify their recorded checksums."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "supabase" / "storage.inventory.json"
CHECKSUMS = ROOT / "docs" / "storage-assets.sha256"
OUTPUT = ROOT / "restored-assets"


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_checksums() -> dict[str, str]:
    result: dict[str, str] = {}
    if not CHECKSUMS.exists():
        return result
    for line in CHECKSUMS.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(maxsplit=1)
        if len(parts) == 2:
            result[parts[1].lstrip("*")] = parts[0].lower()
    return result


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    project_ref = manifest["project_ref"]
    base_url = os.environ.get("SUPABASE_URL", f"https://{project_ref}.supabase.co").rstrip("/")
    objects = manifest.get("public_objects") or []
    checksums = read_checksums()
    if not objects:
        raise SystemExit("No public Storage objects found in manifest.")

    for index, item in enumerate(objects, start=1):
        bucket = item["bucket"]
        object_path = item["path"]
        destination = (OUTPUT / bucket / object_path).resolve()
        if OUTPUT.resolve() not in destination.parents:
            raise SystemExit(f"Unsafe object path in manifest: {object_path}")
        destination.parent.mkdir(parents=True, exist_ok=True)
        expected_size = item.get("size_bytes")
        expected_hash = checksums.get(f"{bucket}/{object_path}")

        def is_verified() -> bool:
            if not destination.exists():
                return False
            if expected_size and destination.stat().st_size != expected_size:
                return False
            if expected_hash and file_sha256(destination) != expected_hash:
                return False
            return True

        if not is_verified():
            url = f"{base_url}/storage/v1/object/public/{quote(bucket, safe='')}/{quote(object_path, safe='/')}"
            request = Request(url, headers={"User-Agent": "Ayusokti-Recovery/1.0"})
            temporary = destination.with_suffix(destination.suffix + ".download")
            try:
                with urlopen(request, timeout=90) as response, temporary.open("wb") as output:
                    while chunk := response.read(1024 * 1024):
                        output.write(chunk)
                if expected_size and temporary.stat().st_size != expected_size:
                    raise RuntimeError(f"Size mismatch for {bucket}/{object_path}")
                if expected_hash and file_sha256(temporary) != expected_hash:
                    raise RuntimeError(f"SHA-256 mismatch for {bucket}/{object_path}")
                temporary.replace(destination)
            finally:
                temporary.unlink(missing_ok=True)

        print(f"[{index}/{len(objects)}] verified {bucket}/{object_path}")

    print(f"Verified {len(objects)} public assets in {OUTPUT}")


if __name__ == "__main__":
    main()
