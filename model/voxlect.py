"""Offline Voxlect Small: NumPy Whisper frontend and a pinned ONNX encoder.

Published weights are inference-only, with LoRA folded into the encoder. Labels
describe broad accent families, never a person's nationality. See the bundled
model card and noncommercial terms; these weights are not covered by app MIT.
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

from accent import AccentInputError, read_accent_audio

ort.disable_telemetry_events()


def whisper_features(x: np.ndarray, window: np.ndarray, mel: np.ndarray):
    """Match WhisperFeatureExtractor(chunk_length=15), without Torch/librosa."""
    if x.ndim != 1 or not 48000 <= len(x) <= 240000 or not np.isfinite(x).all():
        raise ValueError("Expected finite 3–15s mono 16kHz audio")
    padded = np.pad(np.asarray(x, dtype=np.float32), (0, 240000 - len(x)))
    padded = np.pad(padded, (200, 200), mode="reflect")
    frames = np.lib.stride_tricks.sliding_window_view(padded, 400)[::160][:-1]
    spectrum = np.fft.rfft(frames * window, axis=-1).astype(np.complex64)
    power = spectrum.real**2 + spectrum.imag**2
    energies = power @ mel
    logmel = np.log10(np.maximum(energies, np.float32(1e-10)))
    logmel = np.maximum(logmel, logmel.max() - np.float32(8))
    return np.ascontiguousarray(((logmel + 4) / 4).T[None], dtype=np.float32)


def accent_windows(x: np.ndarray):
    """Cover every sample of 10–30s; at most two overlapping 15s windows."""
    if not 160000 <= len(x) <= 480000:
        raise ValueError("Expected 10–30s audio")
    if len(x) <= 240000:
        return [(0, x)]
    return [(0, x[:240000]), (len(x) - 240000, x[-240000:])]


class VoxlectModel:
    def __init__(self, folder: Path, manifest: dict | None = None):
        self.manifest = manifest or json.loads(
            Path(__file__).with_name("voxlect-manifest.json").read_text()
        )
        for name, digest in self.manifest["files"].items():
            with (folder / name).open("rb") as handle:
                if hashlib.file_digest(handle, "sha256").hexdigest() != digest:
                    raise RuntimeError("Voxlect model checksum mismatch")
        self.labels = json.loads((folder / "labels.json").read_text())
        if self.labels != self.manifest["labels"]:
            raise RuntimeError("Voxlect label mismatch")
        with np.load(folder / "frontend.npz", allow_pickle=False) as data:
            self.window = data["window"].copy()
            self.mel = data["mel"].copy()
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(folder / "model.onnx"),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )

    def logits(self, x: np.ndarray):
        values = self.session.run(
            None,
            {
                "input_features": whisper_features(x, self.window, self.mel),
                "valid_frames": np.array([(len(x) // 160 - 1) // 2 + 1], np.int64),
            },
        )[0][0]
        if values.shape != (16,) or not np.isfinite(values).all():
            raise RuntimeError("Invalid Voxlect output")
        return values

    def predict(self, audio: bytes):
        from pronunciada.quality import check as check_quality

        started = time.perf_counter()
        x, duration = read_accent_audio(audio)
        windows = accent_windows(x)
        logits, segments = [], []
        for start, part in windows:
            # The whole-clip gate can pass a recording with an unusable end.
            # Never turn a silent/noisy segment into an accent candidate.
            if len(windows) > 1 and check_quality(part)["retry_recommended"]:
                continue
            values = self.logits(part)
            logits.append(values)
            if len(windows) > 1:
                segments.append(
                    {
                        "startSeconds": start / 16000,
                        "durationSeconds": len(part) / 16000,
                        "label": self.labels[int(np.argmax(values))],
                    }
                )
        if not logits:
            raise AccentInputError(
                "구간의 목소리가 충분히 들리지 않아요. 조용한 곳에서 다시 녹음해 주세요."
            )
        values = np.mean(np.asarray(logits, dtype=np.float64), axis=0)
        scores = np.exp(values - values.max())
        scores /= scores.sum()
        order = np.argsort(-scores, kind="stable")[:3]
        candidates = [
            {"label": self.labels[i], "score": float(scores[i])} for i in order
        ]
        segment_check = "not-run"
        if len(windows) > 1:
            segment_check = (
                "insufficient"
                if len(segments) < 2
                else "consistent"
                if segments[0]["label"]
                == segments[1]["label"]
                == candidates[0]["label"]
                else "varied"
            )
        return {
            "provider": "local",
            "modelVersion": self.manifest["version"],
            "durationSeconds": duration,
            "runtimeMs": (time.perf_counter() - started) * 1000,
            "candidates": candidates,
            "segments": segments,
            "segmentCheck": segment_check,
        }
