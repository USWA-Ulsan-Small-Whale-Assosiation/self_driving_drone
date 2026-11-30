"""Download and verify the official pinned metric depth weights."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1] / "models/depth-anything-v2"


def download(entry):
    target = ROOT / entry["file"]
    expected = entry["sha256"]
    if target.exists():
        with target.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() == expected:
                print("Verified:", target.name)
                return
    if "repo" not in entry:
        raise SystemExit(f"{target.name}은 내려받을 주소가 없습니다. 직접 models/depth-anything-v2에 넣으세요. SHA-256: {expected}")
    url = "https://huggingface.co/{repo}/resolve/{revision}/{source_file}".format(**entry)
    print("Downloading:", target.name, flush=True)
    with NamedTemporaryFile(dir=ROOT, delete=False) as temp:
        path = Path(temp.name)
    try:
        digest = hashlib.sha256()
        with urlopen(url, timeout=120) as response, path.open("wb") as out:
            while chunk := response.read(1024 * 1024):
                out.write(chunk)
                digest.update(chunk)
        if digest.hexdigest() != expected:
            raise ValueError("SHA-256 mismatch: " + target.name)
        os.replace(path, target)
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["indoor", "outdoor", "all"], default="indoor", nargs="?")
    mode = parser.parse_args().mode
    entries = json.loads((ROOT / "manifest.json").read_text())["models"]
    for name in (entries if mode == "all" else [mode]):
        download(entries[name])
