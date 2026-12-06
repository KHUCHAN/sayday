"""Research-only E16 screen on the existing fixed 90-speaker accent cohort."""

import hashlib
import json
import os
import subprocess
import sys
import time
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/model-selection-2026-12-05"
OUT.mkdir(exist_ok=True)
SOURCE = ROOT / "benchmarks/vendor/accentedness/submission"
sys.path.insert(0, str(SOURCE))
os.environ.update(
    OMP_NUM_THREADS="4",
    MKL_NUM_THREADS="4",
    HF_HUB_OFFLINE="1",
    ACCENT_MODEL_DIR=str(SOURCE / "model"),
    UV_CACHE_DIR=str(ROOT / "benchmarks/cache/uv"),
)


def no_network(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network disabled during inference")


sys.addaudithook(no_network)
import torch
import inference
from accent_score.g2p import text_to_phonemes

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
inference._select_device = lambda: torch.device("cpu")
expected = "ead3144c82ab87ad9d6406511c6348a99c944a9f8ac1097756a6a61d78e80338"
assert (
    hashlib.file_digest(
        (SOURCE / "model/model.safetensors").open("rb"), "sha256"
    ).hexdigest()
    == expected
)
data = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/prefixes.json").read_text()
)
text = data["text"]
phones = text_to_phonemes(text)
records = []
for i, row in enumerate(data["records"]):
    base = {k: row[k] for k in ["id", "group"]}
    try:
        path = ROOT / row["audio"]
        assert (
            hashlib.file_digest(path.open("rb"), "sha256").hexdigest() == row["sha256"]
        )
        t = time.perf_counter()
        with warnings.catch_warnings(record=True) as captured:
            scores = inference.score_phonemes(str(path), phones)
        assert len(scores) == len(phones) and all(0 <= s <= 100 for s in scores)
        records.append(
            {
                **base,
                "phoneScores": scores,
                "meanScore": sum(scores) / len(scores),
                "runtimeMs": (time.perf_counter() - t) * 1000,
                "warnings": [str(w.message) for w in captured],
            }
        )
    except Exception as e:
        records.append({**base, "error": repr(e)})
    if (i + 1) % 10 == 0:
        print(i + 1, "/", len(data["records"]), flush=True)
    (OUT / "e16.json").write_text(
        json.dumps(
            {
                "model": "E16",
                "checkpointSha256": expected,
                "sourceCommit": "2211f19be4abc6cdfb7908eb9bbb34f9dcccb550",
                "text": text,
                "expectedPhones": phones,
                "device": "cpu",
                "threads": 4,
                "scope": "Research screen only. Explicit reusable source/model license not established; not a production selection.",
                "records": records,
            },
            indent=2,
        )
        + "\n"
    )
freeze = subprocess.check_output(
    [
        str(ROOT / ".venv-bench-e16-bootstrap/bin/uv"),
        "pip",
        "freeze",
        "--python",
        sys.executable,
    ],
    text=True,
)
(OUT / "e16-requirements.txt").write_text(freeze)
