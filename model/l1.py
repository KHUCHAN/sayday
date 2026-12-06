"""Two closed-set L1 accent classifiers. Labels are not speaker identity."""

import hashlib
import json
import time
from pathlib import Path
import numpy as np
import onnxruntime as ort
from accent import read_accent_audio

ort.disable_telemetry_events()


class L1Model:
    def __init__(self, folder: Path, model: str, manifest: dict | None = None):
        self.manifest = manifest or json.loads(
            Path(__file__).with_name("l1-manifest.json").read_text()
        )
        if model not in ("wav2vec2", "distilhubert"):
            raise ValueError("Unsupported L1 model")
        self.model = model
        spec = self.manifest["models"][model]
        self.labels = spec["labels"]
        path = folder / spec["file"]
        with path.open("rb") as handle:
            if (
                hashlib.file_digest(handle, "sha256").hexdigest()
                != self.manifest["files"][spec["file"]]
            ):
                raise RuntimeError("L1 model checksum mismatch")
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(path), options, providers=["CPUExecutionProvider"]
        )

    def scores(self, x):
        x = np.asarray(x, dtype=np.float32)
        values = np.ascontiguousarray(
            ((x - x.mean()) / np.sqrt(x.var() + 1e-7))[None], dtype=np.float32
        )
        logits = self.session.run(None, {"input_values": values})[0].reshape(-1)
        if len(logits) != len(self.labels) or not np.isfinite(logits).all():
            raise RuntimeError("Invalid L1 model output")
        return logits

    def predict(self, audio):
        started = time.perf_counter()
        x, duration = read_accent_audio(audio)
        order = np.argsort(-self.scores(x), kind="stable")
        return {
            "provider": "local",
            "model": self.model,
            "modelVersion": self.manifest["version"],
            "durationSeconds": duration,
            "runtimeMs": (time.perf_counter() - started) * 1000,
            # Softmax is not calibrated nationality confidence. Expose ranks only.
            "candidates": [{"label": self.labels[i]} for i in order[:3]],
        }
