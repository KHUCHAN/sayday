"""Cross-check original Transformers 4.50.2 against export-toolchain 5.14.1.

Run in .venv-bench-accent, never production. Original checkpoint is safetensors.
"""

import hashlib
import json
import math
import os
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
import numpy as np
import soundfile as sf
import torch
import transformers
from scipy.signal import resample_poly
from transformers import AutoModelForAudioClassification, Wav2Vec2FeatureExtractor

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/l1-accent-2026-12-05"
selection = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/selection.json").read_text()
)["records"]
report = {
    "torch": torch.__version__,
    "transformers": transformers.__version__,
    "models": {},
}
for name, tag in [("wav2vec2", "w2"), ("distilhubert", "distil")]:
    folder = ROOT / "benchmarks/cache/l1-models" / tag
    model = AutoModelForAudioClassification.from_pretrained(
        folder, local_files_only=True, attn_implementation="eager"
    ).eval()
    processor = (
        Wav2Vec2FeatureExtractor.from_pretrained(folder, local_files_only=True)
        if tag == "distil"
        else Wav2Vec2FeatureExtractor(
            do_normalize=True, return_attention_mask=False, sampling_rate=16000
        )
    )
    old = json.loads((OUT / f"{name}-export.json").read_text())
    reference = {r["id"]: np.asarray(r["torch"]) for r in old["records"]}
    records = []
    for i, s in enumerate(selection):
        path = ROOT / s["audio"]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == s["sourceSha256"]
        x, rate = sf.read(path, dtype="float32", always_2d=True)
        x = x.mean(1)
        g = math.gcd(rate, 16000)
        x = resample_poly(x, 16000 // g, rate // g).astype(np.float32)[:160000]
        inputs = processor(x, sampling_rate=16000, return_tensors="pt")
        manual = ((x - x.mean()) / np.sqrt(x.var() + 1e-7))[None]
        with torch.inference_mode():
            logits = model(**inputs).logits.numpy().reshape(-1).astype(np.float64)
        probs = np.exp(logits - logits.max())
        probs /= probs.sum()
        records.append(
            {
                "id": s["id"],
                "processorMaxDelta": float(
                    np.abs(inputs["input_values"].numpy() - manual).max()
                ),
                "probabilities": probs.tolist(),
                "top1Matches": int(probs.argmax()) == int(reference[s["id"]].argmax()),
                "maxProbabilityDelta": float(np.abs(probs - reference[s["id"]]).max()),
            }
        )
        if (i + 1) % 30 == 0:
            print(name, i + 1, flush=True)
    summary = {
        "cases": len(records),
        "top1Matches": sum(r["top1Matches"] for r in records),
        "maxProbabilityDelta": max(r["maxProbabilityDelta"] for r in records),
        "processorMaxDelta": max(r["processorMaxDelta"] for r in records),
        "records": records,
    }
    assert summary["top1Matches"] == 90 and summary["maxProbabilityDelta"] < 0.001, (
        summary
    )
    report["models"][name] = summary
    (OUT / "original-version-check.json").write_text(
        json.dumps(report, indent=2) + "\n"
    )
    print(name, {k: v for k, v in summary.items() if k != "records"}, flush=True)
    del model
