"""Fetch only three small, pinned audio classifiers (never a generative model).

Each source bundle is capped at 500 MB. Raw weights stay in the ignored cache.
No remote Python or pickle is executed, and no research dependency is installed.
"""

import concurrent.futures
import hashlib
import json
import subprocess
import threading
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
CACHE = ROOT / "benchmarks/cache/light-accent-models"
OUT.mkdir(parents=True, exist_ok=True)
SPECS = {
    "wavlm6-knn": (
        "alfstg/accent-id-web",
        "1442212228d0ca547862e510ed612dc54c2b8328",
        [
            "README.md",
            "refdb.json",
            "refdb.bin",
            "silero_vad.onnx",
            "wavlm_l6_pooled.onnx",
        ],
    ),
    "distil-regional": (
        "ummonk/distilhubert-finetuned-accents",
        "d988f693b96b2796657752ec37e1d74b4dddbcf7",
        ["README.md", "config.json", "preprocessor_config.json", "model.safetensors"],
    ),
    "wav2vec-regional": (
        "MilesPurvis/english-accent-classifier",
        "9e7824c8960837662fb44c4a441ffd5cbe72efd6",
        ["README.md", "config.json", "preprocessor_config.json", "model.safetensors"],
    ),
}
report = {"sourceBundleLimitBytes": 500_000_000, "models": {}}
for name, (repo, revision, wanted) in SPECS.items():
    with urllib.request.urlopen(
        f"https://huggingface.co/api/models/{repo}/revision/{revision}?blobs=true",
        timeout=40,
    ) as response:
        api = json.load(response)
    assert api["sha"] == revision
    files = [f for f in api["siblings"] if f["rfilename"] in wanted]
    assert {f["rfilename"] for f in files} == set(wanted)
    total = sum(f["size"] for f in files)
    assert total <= report["sourceBundleLimitBytes"], (name, total)
    report["models"][name] = {
        "repo": repo,
        "revision": revision,
        "license": api.get("cardData", {}).get("license"),
        "totalBytes": total,
        "files": files,
    }

lock = threading.Lock()


def save():
    temp = OUT / "sources.json.part"
    temp.write_text(json.dumps(report, indent=2) + "\n")
    temp.replace(OUT / "sources.json")


save()


def download(job):
    name, spec, item = job
    path = CACHE / name / item["rfilename"]
    path.parent.mkdir(parents=True, exist_ok=True)
    expected = item.get("lfs", {}).get("sha256")

    def valid(file):
        if not file.exists() or file.stat().st_size != item["size"]:
            return False
        with file.open("rb") as handle:
            return (
                not expected
                or hashlib.file_digest(handle, "sha256").hexdigest() == expected
            )

    if not valid(path):
        part = path.with_name(path.name + ".part")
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
                f"https://huggingface.co/{spec['repo']}/resolve/{spec['revision']}/{item['rfilename']}",
                "--output",
                str(part),
            ],
            check=True,
        )
        assert valid(part), "Model integrity mismatch: " + str(part)
        part.replace(path)
    with path.open("rb") as handle:
        digest = hashlib.file_digest(handle, "sha256").hexdigest()
    with lock:
        item["verifiedSha256"] = digest
        save()
        print(name, item["rfilename"], item["size"], "verified", flush=True)


jobs = [
    (name, spec, f) for name, spec in report["models"].items() for f in spec["files"]
]
jobs.sort(key=lambda j: j[2]["size"])
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(download, jobs))
print("All three lightweight source bundles verified", flush=True)
