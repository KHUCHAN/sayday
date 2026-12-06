"""Deterministic, licensed offline voice asset for builds."""

import gzip
import hashlib
import io
import json
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT / "model-cache/tts"
path = ROOT / "model/tts-manifest.json"
manifest = json.loads(path.read_text())
proof = json.loads(
    (ROOT / "benchmarks/tts-2026-12-05/g2p-equivalence.json").read_text()
)
assert proof["passed"] and proof["matchingPhonemeStrings"] == 210
assert json.loads(
    (ROOT / "benchmarks/tts-2026-12-05/source-voice-runtime.json").read_text()
)["passed"]
destination = ROOT / "release/sayday-voices-v1.tar.gz"
with (
    destination.open("wb") as stream,
    gzip.GzipFile(filename="", mode="wb", fileobj=stream, mtime=0) as zipped,
    tarfile.open(fileobj=zipped, mode="w") as archive,
):
    for name, digest in sorted(manifest["files"].items()):
        data = (folder / name).read_bytes()
        assert hashlib.sha256(data).hexdigest() == digest
        info = tarfile.TarInfo(name)
        info.size = len(data)
        info.mtime = 0
        info.mode = 0o644
        archive.addfile(info, io.BytesIO(data))
manifest["archive"] = {
    "url": "https://github.com/KHUCHAN/sayday/releases/download/models-voices-v1/"
    + destination.name,
    "sha256": hashlib.file_digest(destination.open("rb"), "sha256").hexdigest(),
    "bytes": destination.stat().st_size,
}
path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(manifest["archive"], indent=2))
