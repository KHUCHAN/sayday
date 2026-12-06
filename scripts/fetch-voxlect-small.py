"""Pinned Voxlect Small assets; never fetch full Whisper or any large model.

Use .venv-model (Python 3.12). Model weights are <500MB; source and two tiny
upstream configuration files enable constructing the encoder locally/offline.
"""

import hashlib
import json
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "benchmarks/cache/voxlect-small"
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
OUT.mkdir(parents=True, exist_ok=True)
CACHE.mkdir(parents=True, exist_ok=True)
MODEL = "tiantiaf/voxlect-english-dialect-whisper-small"
REVISION = "86fef94538084e67319b85c997e8a1f167df7a93"
CODE_REVISION = "271ae21e8d54947941874a172d32ed2ea2ebf479"
BASE_CONFIGS = [
    ("openai/whisper-small", "973afd24965f72e36ca33b3055d56a652f456b4d", "config.json"),
    (
        "openai/whisper-tiny",
        "169d4a4341b33bc18d8881c4b69c2e104e1cc0af",
        "preprocessor_config.json",
    ),
]


def get(url, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url, timeout=25) as response:
        path.write_bytes(response.read())
    return {
        "url": url,
        "path": str(path.relative_to(ROOT)),
        "bytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }


api = json.loads(
    urllib.request.urlopen(
        f"https://huggingface.co/api/models/{MODEL}/revision/{REVISION}?blobs=true",
        timeout=25,
    ).read()
)
assert api["sha"] == REVISION
files = [
    f
    for f in api["siblings"]
    if f["rfilename"] in ["README.md", "config.json", "model.safetensors"]
]
assert sum(f["size"] for f in files) < 500_000_000
report = {
    "model": MODEL,
    "revision": REVISION,
    "codeRevision": CODE_REVISION,
    "sourceDeclaredLicense": "OpenRAIL; source/model card also states no commercial use",
    "fullWhisperWeightsDownloaded": False,
    "files": [],
    "sourceCode": [],
    "baseConfigurations": [],
}
for item in files:
    name = item["rfilename"]
    path = CACHE / name
    expected = item.get("lfs", {}).get("sha256")
    url = f"https://huggingface.co/{MODEL}/resolve/{REVISION}/{name}"
    if name == "model.safetensors":
        valid = path.exists() and path.stat().st_size == item["size"]
        if valid:
            with path.open("rb") as handle:
                valid = hashlib.file_digest(handle, "sha256").hexdigest() == expected
        if not valid:
            part = path.with_suffix(".safetensors.part")
            subprocess.run(
                [
                    "/usr/bin/curl",
                    "--fail",
                    "--silent",
                    "--show-error",
                    "--location",
                    "--retry",
                    "4",
                    "--continue-at",
                    "-",
                    url,
                    "--output",
                    str(part),
                ],
                check=True,
            )
            assert part.stat().st_size == item["size"]
            with part.open("rb") as handle:
                assert hashlib.file_digest(handle, "sha256").hexdigest() == expected
            part.replace(path)
        entry = {
            "url": url,
            "path": str(path.relative_to(ROOT)),
            "bytes": path.stat().st_size,
            "sha256": expected,
        }
    else:
        entry = get(url, path)
    report["files"].append(entry)
    print("Verified", name, entry["bytes"], flush=True)
for name in [
    "src/model/dialect/whisper_dialect.py",
    "src/model/revgrad.py",
    "src/model/revgrad_func.py",
    "requirements.txt",
    "LICENSE",
]:
    report["sourceCode"].append(
        get(
            f"https://raw.githubusercontent.com/tiantiaf0627/voxlect/{CODE_REVISION}/{name}",
            CACHE / "upstream" / name,
        )
    )
for repo, revision, name in BASE_CONFIGS:
    report["baseConfigurations"].append(
        get(
            f"https://huggingface.co/{repo}/resolve/{revision}/{name}",
            CACHE / (repo.replace("/", "--") + "--" + name),
        )
    )
(OUT / "sources.json").write_text(json.dumps(report, indent=2) + "\n")
print(
    "Voxlect Small complete and SHA-256 verified; no extra base-model weights",
    flush=True,
)
