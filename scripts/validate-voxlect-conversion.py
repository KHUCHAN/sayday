"""Compare every predeclared ONNX variant to the frozen native human logits."""

import argparse
import hashlib
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "model"))
from voxlect_runtime import CACHE as SOURCE, torch
from transformers import WhisperFeatureExtractor
import numpy as np
import onnxruntime as ort
import soundfile as sf
from voxlect import whisper_features

parser = argparse.ArgumentParser()
parser.add_argument(
    "--out-dir", type=Path, default=ROOT / "benchmarks/runs/voxlect-onnx"
)
args = parser.parse_args()
OUT = args.out_dir
CACHE = ROOT / "benchmarks/cache/voxlect-onnx"
protocol = json.loads((OUT / "conversion-protocol.json").read_text())
native_path = ROOT / "benchmarks/voxlect-small-2026-12-05/native-attempt2.json"
native = {
    r["caseId"]: r
    for r in json.loads(native_path.read_text())["records"]
    if "logits" in r
}
clips = json.loads(
    (ROOT / "benchmarks/voxlect-small-2026-12-05/audio-selection.json").read_text()
)
clips = [r for r in clips if r["caseId"] in native]
assert len(clips) == 339
torch.set_num_threads(4)
torch.set_num_interop_threads(1)
fe = WhisperFeatureExtractor.from_dict(
    json.loads((SOURCE / "openai--whisper-tiny--preprocessor_config.json").read_text()),
    chunk_length=15,
)
with np.load(CACHE / "frontend.npz", allow_pickle=False) as data:
    window, mel = data["window"], data["mel"]
report = {
    "nativeSha256": hashlib.sha256(native_path.read_bytes()).hexdigest(),
    "protocol": protocol,
    "featureMaxAbsoluteDelta": 0.0,
    "variants": {},
    "trainingSteps": 0,
}
target = OUT / "conversion.json"
assert not target.exists(), "Preserve previous validation"
features = []
for clip in clips:
    path = ROOT / clip["audio"]
    assert hashlib.sha256(path.read_bytes()).hexdigest() == clip["sha256"]
    x, sr = sf.read(path, dtype="float32")
    assert sr == 16000 and x.ndim == 1
    values = whisper_features(x, window, mel)
    expected = fe(
        x, sampling_rate=16000, return_tensors="np", max_length=240000
    ).input_features
    delta = float(np.max(np.abs(values - expected)))
    report["featureMaxAbsoluteDelta"] = max(report["featureMaxAbsoluteDelta"], delta)
    features.append((clip, values, np.array([(len(x) // 160 - 1) // 2 + 1], np.int64)))


def softmax(x):
    e = np.exp(np.asarray(x, np.float64) - np.max(x))
    return e / e.sum()


for name in protocol["variants"]:
    options = ort.SessionOptions()
    options.intra_op_num_threads, options.inter_op_num_threads = 4, 1
    path = CACHE / f"{name}.onnx"
    started = time.perf_counter()
    session = ort.InferenceSession(
        str(path), options, providers=["CPUExecutionProvider"]
    )
    result = {
        "bytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "loadMs": (time.perf_counter() - started) * 1000,
        "records": [],
    }
    for clip, feat, frames in features:
        began = time.perf_counter()
        logits = session.run(None, {"input_features": feat, "valid_frames": frames})[0][
            0
        ]
        elapsed = (time.perf_counter() - began) * 1000
        assert logits.shape == (16,) and np.isfinite(logits).all()
        ref = softmax(native[clip["caseId"]]["logits"])
        pred = softmax(logits)
        order, expected = np.argsort(-pred), np.argsort(-ref)
        result["records"].append(
            {
                "caseId": clip["caseId"],
                "sha256": clip["sha256"],
                "top1Matches": bool(order[0] == expected[0]),
                "top3SetMatches": set(order[:3]) == set(expected[:3]),
                "softmaxMaxDelta": float(np.abs(ref - pred).max()),
                "logits": logits.tolist(),
                "runtimeMsExcludingFrontend": elapsed,
            }
        )
    rows = result["records"]
    result.update(
        count=len(rows),
        top1Matches=sum(r["top1Matches"] for r in rows),
        top3SetMatches=sum(r["top3SetMatches"] for r in rows),
        maxSoftmaxDelta=max(r["softmaxMaxDelta"] for r in rows),
    )
    thresholds = protocol["thresholds"]
    result["passed"] = (
        result["top1Matches"] / len(rows) >= thresholds["minTop1"]
        and result["top3SetMatches"] / len(rows) >= thresholds["minTop3Set"]
        and result["maxSoftmaxDelta"] <= thresholds["maxSoftmaxDelta"]
    )
    report["variants"][name] = result
    print(
        json.dumps({name: {k: v for k, v in result.items() if k != "records"}}),
        flush=True,
    )
    del session
    target.with_suffix(".part").write_text(json.dumps(report, indent=2) + "\n")
    target.with_suffix(".part").replace(target)
eligible = [name for name, result in report["variants"].items() if result["passed"]]
assert eligible, "No conversion passed; do not ship"
report["selected"] = min(eligible, key=lambda name: report["variants"][name]["bytes"])
report["passed"] = True
target.write_text(json.dumps(report, indent=2) + "\n")
print(
    "Selected:", report["selected"], "feature delta:", report["featureMaxAbsoluteDelta"]
)
