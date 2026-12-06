"""Optional research setup: retrieve only pinned, hash-checked source artifacts.

The application/build needs only setup-model.py and the portable release archive.
This script is for reproducing the Torch/export/original-version experiments.
"""

import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / "model/l1-manifest.json").read_text())
for name, spec in manifest["models"].items():
    folder = (
        ROOT / "benchmarks/cache/l1-models" / ("w2" if name == "wav2vec2" else "distil")
    )
    folder.mkdir(parents=True, exist_ok=True)
    for filename, expected in spec["sourceFiles"].items():
        target = folder / filename
        if (
            not target.exists()
            or hashlib.sha256(target.read_bytes()).hexdigest() != expected
        ):
            temporary = target.with_name(filename + ".part")
            subprocess.run(
                [
                    "/usr/bin/curl",
                    "--fail",
                    "--location",
                    "--retry",
                    "3",
                    f"https://huggingface.co/{spec['repo']}/resolve/{spec['revision']}/{filename}",
                    "--output",
                    str(temporary),
                ],
                check=True,
            )
            if hashlib.sha256(temporary.read_bytes()).hexdigest() != expected:
                raise RuntimeError("Original L1 source checksum mismatch")
            temporary.replace(target)
    print("Verified original research sources:", name, spec["revision"])
