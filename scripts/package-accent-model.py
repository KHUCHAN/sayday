"""Package the verified ONNX model and notices into an immutable build-time asset."""

import gzip
import hashlib
import io
import json
import shutil
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT / "model-cache/accent"
path = ROOT / "model/accent-manifest.json"
manifest = json.loads(path.read_text())
proof = json.loads(
    (ROOT / "benchmarks/model-selection-2026-12-05/onnx-equivalence.json").read_text()
)
assert proof["passed"] and proof["matchingTopLabels"] == 270
for name in [
    "CommonAccent-LICENSE.txt",
    "CommonAccent-MODEL-CARD.md",
    "SpeechBrain-LICENSE.txt",
]:
    shutil.copyfile(ROOT / "model/licenses" / name, folder / name)
    manifest["files"][name] = hashlib.sha256((folder / name).read_bytes()).hexdigest()
for name, digest in manifest["files"].items():
    assert hashlib.sha256((folder / name).read_bytes()).hexdigest() == digest
destination = ROOT / "release/commonaccent-ecapa-onnx-v1.tar.gz"
destination.parent.mkdir(exist_ok=True)
with (
    destination.open("wb") as stream,
    gzip.GzipFile(filename="", mode="wb", fileobj=stream, mtime=0) as zipped,
    tarfile.open(fileobj=zipped, mode="w") as archive,
):
    for name in sorted(manifest["files"]):
        data = (folder / name).read_bytes()
        info = tarfile.TarInfo(name)
        info.size = len(data)
        info.mtime = 0
        info.mode = 0o644
        archive.addfile(info, io.BytesIO(data))
manifest["archive"] = {
    "url": "https://github.com/KHUCHAN/sayday/releases/download/models-commonaccent-v1/"
    + destination.name,
    "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    "bytes": destination.stat().st_size,
}
path.write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps(manifest["archive"], indent=2))
