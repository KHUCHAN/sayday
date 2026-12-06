"""Measure the selected production-only NumPy/ORT runtime on all human views.

No Torch/Transformers import, training or network. The same 339 accepted views
are reused for conversion fidelity, not a new unseen-speaker accuracy estimate.
"""

import hashlib
import json
import platform
import resource
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "model"))


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network disabled in production benchmark")


sys.addaudithook(offline)
began = time.perf_counter()
import numpy as np
import soundfile as sf
import onnxruntime as ort
from voxlect import VoxlectModel

OUT = ROOT / "benchmarks/voxlect-integration-2026-12-05"
model = VoxlectModel(ROOT / "model-cache/voxlect")
load_ms = (time.perf_counter() - began) * 1000
selection = json.loads(
    (ROOT / "benchmarks/voxlect-small-2026-12-05/audio-selection.json").read_text()
)
native = {
    r["caseId"]: r
    for r in json.loads(
        (ROOT / "benchmarks/voxlect-small-2026-12-05/native-attempt2.json").read_text()
    )["records"]
    if "logits" in r
}
model.logits(np.zeros(160000, np.float32))
rows = []
for clip in selection:
    if clip["caseId"] not in native:
        continue
    path = ROOT / clip["audio"]
    assert hashlib.sha256(path.read_bytes()).hexdigest() == clip["sha256"]
    start = time.perf_counter()
    x, sr = sf.read(path, dtype="float32")
    assert sr == 16000
    logits = model.logits(x)
    elapsed = (time.perf_counter() - start) * 1000
    ref = native[clip["caseId"]]
    assert int(np.argmax(logits)) == int(np.argmax(ref["logits"]))
    rows.append(
        {
            "caseId": clip["caseId"],
            "seconds": clip["seconds"],
            "sha256": clip["sha256"],
            "label": model.labels[int(np.argmax(logits))],
            "runtimeMs": elapsed,
        }
    )
assert len(rows) == 339
assert "torch" not in sys.modules and "transformers" not in sys.modules
timing = {}
for duration in [10, 15]:
    values = [r["runtimeMs"] for r in rows if r["seconds"] == duration]
    timing[str(duration)] = {
        "count": len(values),
        "medianMs": float(np.median(values)),
        "p95Ms": float(np.percentile(values, 95)),
    }
report = {
    "passed": True,
    "platform": platform.platform(),
    "python": platform.python_version(),
    "onnxruntime": ort.__version__,
    "numpy": np.__version__,
    "device": "CPUExecutionProvider",
    "threads": 4,
    "precision": model.manifest["precision"],
    "loadMsIncludingImportsAndChecksums": load_ms,
    "peakRssMiB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    / (1024 * 1024 if sys.platform == "darwin" else 1024),
    "timing": timing,
    "timingScope": "WAV decoding, NumPy frontend, ONNX encoder/pooling/head; after warmup, excludes quality gate, checksum, Electron and Pronunciada. Whole assessment worker measured separately.",
    "nativeTop1Matches": 339,
    "trainingSteps": 0,
    "networkBlocked": True,
    "torchLoaded": False,
    "transformersLoaded": False,
    "records": rows,
}
(OUT / "production-runtime.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps({k: v for k, v in report.items() if k != "records"}, indent=2))
