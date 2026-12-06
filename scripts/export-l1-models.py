"""Research-only Torch -> portable ONNX export, pinned sources, measured fidelity.

Run in .venv-bench-e16 (Torch 2.12.1 / Transformers 5.14.1), never the app venv.
No remote Python code or pickle checkpoint is loaded.
"""

import gc
import hashlib
import json
import math
import os
import shutil
import time
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
import numpy as np
import onnx
import onnxruntime as ort
import soundfile as sf
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from scipy.signal import resample_poly
from transformers import AutoModelForAudioClassification

ort.disable_telemetry_events()
torch.set_num_threads(4)
torch.set_num_interop_threads(1)
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/l1-accent-2026-12-05"
SOURCES = json.loads((OUT / "protocol.json").read_text())["models"]
CACHE = ROOT / "benchmarks/cache/l1-models"
TARGET = ROOT / "model-cache/l1"
TARGET.mkdir(parents=True, exist_ok=True)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalize(x):
    # Wav2Vec2FeatureExtractor's unpadded single-utterance normalization.
    return np.ascontiguousarray(
        ((x - x.mean()) / np.sqrt(x.var() + 1e-7))[None], dtype=np.float32
    )


def load(source):
    path = ROOT / "benchmarks/private/american-accent/flac" / (source["id"] + ".flac")
    assert digest(path) == source["sourceSha256"]
    x, rate = sf.read(path, dtype="float32", always_2d=True)
    x = x.mean(1)
    g = math.gcd(rate, 16000)
    return resample_poly(x, 16000 // g, rate // g).astype(np.float32)


def probs(v):
    v = v.reshape(-1).astype(np.float64)
    p = np.exp(v - v.max())
    return p / p.sum()


def rank(v):
    return np.argsort(-np.asarray(v), kind="stable").tolist()


selection = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/selection.json").read_text()
)["records"]
clips = [(s, load(s)) for s in selection]
manifest = {
    "version": "sayday-l1-v1",
    "sampleRate": 16000,
    "normalization": "zero_mean_unit_variance_eps1e-7",
    "models": {},
    "files": {},
}
shutil.copyfile(ROOT / "model/licenses/Kokoro-LICENSE.txt", TARGET / "Apache-2.0.txt")
manifest["files"]["Apache-2.0.txt"] = digest(TARGET / "Apache-2.0.txt")
for name, source in SOURCES.items():
    tag = "w2" if name == "wav2vec2" else "distil"
    folder = CACHE / tag
    model = AutoModelForAudioClassification.from_pretrained(
        folder, local_files_only=True, attn_implementation="eager"
    ).eval()
    if name == "distilhubert":
        assert [model.config.id2label[i] for i in range(6)] == source["labels"]

    class Export(torch.nn.Module):
        def __init__(self, inner):
            super().__init__()
            self.inner = inner

        def forward(self, input_values):
            # DistilHuBERT's published feature extractor returns an all-ones
            # attention mask for a single unpadded utterance. W2 base uses none.
            mask = (
                torch.ones_like(input_values, dtype=torch.long)
                if name == "distilhubert"
                else None
            )
            return self.inner(input_values, attention_mask=mask).logits

    wrapper = Export(model).eval()
    original = CACHE / f"{name}-fp32.onnx"
    quantized = CACHE / f"{name}-q8.onnx"
    sample = torch.from_numpy(normalize(clips[0][1][:160000]))
    if not original.exists():
        with torch.inference_mode():
            torch.onnx.export(
                wrapper,
                (sample,),
                str(original),
                input_names=["input_values"],
                output_names=["logits"],
                dynamic_axes={"input_values": {1: "samples"}},
                opset_version=17,
                dynamo=False,
                external_data=False,
            )
        onnx.checker.check_model(str(original))
    if not quantized.exists():
        quantize_dynamic(
            str(original),
            str(quantized),
            weight_type=QuantType.QUInt8,
            op_types_to_quantize=["MatMul", "Gemm"],
        )
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    fp = ort.InferenceSession(
        str(original), options, providers=["CPUExecutionProvider"]
    )
    q = ort.InferenceSession(
        str(quantized), options, providers=["CPUExecutionProvider"]
    )
    records = []
    for i, (s, x) in enumerate(clips):
        a = normalize(x[:160000])
        with torch.inference_mode():
            t0 = time.perf_counter()
            native = probs(wrapper(torch.from_numpy(a)).numpy())
            torch_ms = (time.perf_counter() - t0) * 1000
        t0 = time.perf_counter()
        p = probs(fp.run(None, {"input_values": a})[0])
        fp_ms = (time.perf_counter() - t0) * 1000
        t0 = time.perf_counter()
        z = probs(q.run(None, {"input_values": a})[0])
        q_ms = (time.perf_counter() - t0) * 1000
        records.append(
            {
                "id": s["id"],
                "group": s["group"],
                "torch": native.tolist(),
                "fp32": p.tolist(),
                "q8": z.tolist(),
                "torchMs": torch_ms,
                "fp32Ms": fp_ms,
                "q8Ms": q_ms,
            }
        )
        if (i + 1) % 15 == 0:
            print(name, i + 1, "/", len(clips), flush=True)
    fidelity = {}
    for variant in ["fp32", "q8"]:
        fidelity[variant] = {
            "top1Agreement": sum(
                rank(r["torch"])[0] == rank(r[variant])[0] for r in records
            )
            / len(records),
            "top3SetAgreement": sum(
                set(rank(r["torch"])[:3]) == set(rank(r[variant])[:3]) for r in records
            )
            / len(records),
            "maxProbabilityDelta": max(
                float(np.max(np.abs(np.array(r["torch"]) - r[variant])))
                for r in records
            ),
        }
    assert (
        fidelity["fp32"]["top1Agreement"] == 1
        and fidelity["fp32"]["maxProbabilityDelta"] < 0.0001
    ), fidelity
    f = fidelity["q8"]
    use_q = (
        f["top1Agreement"] >= 0.98
        and f["top3SetAgreement"] >= 0.98
        and f["maxProbabilityDelta"] <= 0.03
    )
    chosen = quantized if use_q else original
    session = q if use_q else fp
    dynamic = []
    # First qualifying source in each frozen group, never chosen by its result.
    for group in ["us", "uk", "ko"]:
        s, x = next(
            (s, x) for s, x in clips if s["group"] == group and len(x) >= 480000
        )
        for seconds in [20, 30]:
            a = normalize(x[: seconds * 16000])
            with torch.inference_mode():
                native = probs(wrapper(torch.from_numpy(a)).numpy())
            p = probs(session.run(None, {"input_values": a})[0])
            dynamic.append(
                {
                    "id": s["id"],
                    "seconds": seconds,
                    "top1MatchesTorch": rank(p)[0] == rank(native)[0],
                    "maxProbabilityDelta": float(np.abs(p - native).max()),
                }
            )
    assert all(r["top1MatchesTorch"] for r in dynamic), dynamic
    filename = f"{name}.onnx"
    shutil.copyfile(chosen, TARGET / filename)
    cardname = f"{name}-MODEL-CARD.md"
    shutil.copyfile(folder / "README.md", TARGET / cardname)
    data = {
        **source,
        "file": filename,
        "precision": "dynamic QUInt8 MatMul/Gemm" if use_q else "float32",
        "bytes": chosen.stat().st_size,
        "sourceFiles": {p.name: digest(p) for p in folder.iterdir() if p.is_file()},
    }
    manifest["models"][name] = data
    for path in [TARGET / filename, TARGET / cardname]:
        manifest["files"][path.name] = digest(path)
    report = {
        "model": name,
        "source": data,
        "fidelity": fidelity,
        "selected": "q8" if use_q else "fp32",
        "dynamicLengthChecks": dynamic,
        "records": records,
    }
    (OUT / f"{name}-export.json").write_text(json.dumps(report, indent=2) + "\n")
    print(name, "selected", report["selected"], fidelity, flush=True)
    del fp, q, session, wrapper, model
    gc.collect()
(ROOT / "model/l1-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
