"""Check 20/30s production aggregation against actual original native forwards."""

import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from voxlect_runtime import load_native, infer_native, torch

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-integration-2026-12-05"
source = json.loads((OUT / "source-accent-runtime.json").read_text())
cases = {r["case"]: r["result"] for r in source["cases"] if "result" in r}
labels = json.loads((ROOT / "model/voxlect-manifest.json").read_text())["labels"]
torch.set_num_threads(4)
torch.set_num_interop_threads(1)
model, info = load_native()
rows = []
for name in ["english173-20s", "english173-repeated-30s"]:
    path = ROOT / f"tmp/accent-tests/{name}.wav"
    x, rate = sf.read(path, dtype="float32")
    assert rate == 16000
    native = []
    windows = []
    for start, part in [(0, x[:240000]), (len(x) - 240000, x[-240000:])]:
        logits, _ = infer_native(model, part)
        native.append(logits.astype(np.float64))
        windows.append(
            {
                "startSeconds": start / rate,
                "durationSeconds": len(part) / rate,
                "label": labels[int(np.argmax(logits))],
            }
        )
    mean = np.mean(native, axis=0)
    scores = np.exp(mean - mean.max())
    scores /= scores.sum()
    order = np.argsort(-scores)[:3]
    result = cases[name]
    assert windows == result["segments"]
    assert [labels[i] for i in order] == [c["label"] for c in result["candidates"]]
    delta = max(
        abs(scores[i] - c["score"]) for i, c in zip(order, result["candidates"])
    )
    assert delta < 0.0001
    rows.append(
        {
            "file": name,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "windows": windows,
            "aggregateTop3": [labels[i] for i in order],
            "maxSoftmaxDelta": float(delta),
            "wholeInputCovered": True,
        }
    )
(OUT / "long-input-fidelity.json").write_text(
    json.dumps(
        {
            "passed": True,
            "trainingSteps": 0,
            "loader": info,
            "cases": rows,
            "scope": "Runtime coverage and aggregate numerical fidelity; repeated 30s is not a new person or an accuracy estimate.",
        },
        indent=2,
    )
    + "\n"
)
print("Original native vs production 20/30s aggregation passed")
