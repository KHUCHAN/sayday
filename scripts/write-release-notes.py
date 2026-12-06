"""Describe the actually tested archive, including its own checksum and CI run."""

import hashlib
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
version = json.loads((ROOT / "package.json").read_text())["version"]
archive = ROOT / f"release/Sayday-{version}-arm64-mac.zip"
with archive.open("rb") as handle:
    digest = hashlib.file_digest(handle, "sha256").hexdigest()
notes = (ROOT / f"docs/release-notes-v{version}.md").read_text()
if os.environ.get("GITHUB_RUN_ID"):
    notes += f"\nBuilt and tested from `{os.environ['GITHUB_SHA']}` in [this macOS run](https://github.com/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}).\n"
notes += f"\nArchive: `{archive.name}` · {archive.stat().st_size:,} bytes\n\nSHA256: `{digest}`\n"
(archive.parent / "NOTES.md").write_text(notes)
(archive.parent / "SHA256SUMS.txt").write_text(f"{digest}  {archive.name}\n")
print(digest)
