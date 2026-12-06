"""Create the deterministic, checksummed build-time model asset."""

import gzip
import hashlib
import json
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "model/l1-manifest.json"
manifest = json.loads(path.read_text())
out = ROOT / "benchmarks/cache/sayday-l1-v1.tar.gz"
with (
    out.open("wb") as raw,
    gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed,
    tarfile.open(fileobj=compressed, mode="w") as tar,
):
    for name, expected in sorted(manifest["files"].items()):
        source = ROOT / "model-cache/l1" / name
        assert hashlib.sha256(source.read_bytes()).hexdigest() == expected
        info = tar.gettarinfo(str(source), arcname=name)
        info.mtime = info.uid = info.gid = 0
        info.uname = info.gname = ""
        info.mode = 0o644
        with source.open("rb") as handle:
            tar.addfile(info, handle)
manifest["archive"] = {
    "url": "https://github.com/KHUCHAN/sayday/releases/download/models-l1-v1/sayday-l1-v1.tar.gz",
    "sha256": hashlib.sha256(out.read_bytes()).hexdigest(),
    "bytes": out.stat().st_size,
}
path.write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps(manifest["archive"], indent=2))
