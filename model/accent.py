"""Portable CommonAccent inference. Accent families, never nationality or identity."""

from __future__ import annotations
import hashlib
import io
import json
import time
from pathlib import Path
import numpy as np
import onnxruntime as ort

ort.disable_telemetry_events()
import soundfile as sf


class AccentInputError(ValueError):
    pass


def read_accent_audio(audio: bytes):
    """One input gate for regional and L1 exploration; no candidates on failure."""
    from pronunciada.quality import check as check_quality

    try:
        x, rate = sf.read(io.BytesIO(audio), dtype="float32")
    except Exception as e:
        raise AccentInputError("음성 파일을 읽지 못했어요. 다시 가져와 주세요.") from e
    if rate != 16000 or x.ndim != 1 or not np.isfinite(x).all():
        raise AccentInputError("16kHz 모노 음성으로 다시 시도해 주세요.")
    duration = len(x) / rate
    if not 10 <= duration <= 30:
        raise AccentInputError("악센트 탐색에는 10~30초 길이의 영어 음성이 필요해요.")
    quality = check_quality(x)
    if quality["retry_recommended"]:
        if "clipped" in quality["issues"]:
            message = "녹음이 찌그러져요. 마이크에서 조금 떨어져 다시 말해 주세요."
        elif "too_noisy" in quality["issues"]:
            message = "주변 소음이 커요. 조용한 곳에서 다시 말해 주세요."
        else:
            message = (
                "목소리가 충분히 들리지 않아요. 마이크를 가까이 두고 다시 말해 주세요."
            )
        raise AccentInputError(message)
    return x, duration


class AccentModel:
    def __init__(self, folder: Path, manifest: dict | None = None):
        self.manifest = manifest or json.loads(
            Path(__file__).with_name("accent-manifest.json").read_text()
        )
        for name, digest in self.manifest["files"].items():
            if hashlib.sha256((folder / name).read_bytes()).hexdigest() != digest:
                raise RuntimeError("Accent model checksum mismatch")
        self.labels = json.loads((folder / "labels.json").read_text())
        if self.labels != self.manifest["labels"]:
            raise RuntimeError("Accent label mismatch")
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

    def features(self, waveform):
        x = np.asarray(waveform, dtype=np.float32)
        if x.ndim != 1 or len(x) < 400 or not np.isfinite(x).all():
            raise AccentInputError(
                "음성을 읽지 못했어요. WAV 파일로 다시 시도해 주세요."
            )
        frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (200, 200)), 400)[
            ::160
        ]
        spectrum = np.fft.rfft(frames * self.window, n=400).astype(np.complex64)
        power = spectrum.real * spectrum.real + spectrum.imag * spectrum.imag
        fbanks = power @ self.mel
        values = 10 * np.log10(np.maximum(fbanks, np.float32(1e-10)))
        values = np.maximum(values, values.max() - np.float32(80))
        values = values - values.mean(axis=0, keepdims=True, dtype=np.float32)
        return np.ascontiguousarray(values[None], dtype=np.float32)

    def scores(self, waveform):
        values = self.session.run(None, {"features": self.features(waveform)})[
            0
        ].reshape(-1)
        if (
            len(values) != 16
            or not np.isfinite(values).all()
            or np.abs(values).max() > 1.001
        ):
            raise RuntimeError("Invalid accent model output")
        return values

    def predict(self, audio: bytes):
        from pronunciada.quality import check as check_quality

        started = time.perf_counter()
        x, duration = read_accent_audio(audio)
        values = self.scores(x)
        order = np.argsort(-values, kind="stable")
        candidates = [
            {"label": self.labels[i], "score": float(values[i])} for i in order[:3]
        ]
        segments = []
        segment_check = "not-run"
        if duration >= 20:
            for start, part in [(0, x[:160000]), (duration - 10, x[-160000:])]:
                if not check_quality(part)["retry_recommended"]:
                    label = self.labels[int(np.argmax(self.scores(part)))]
                    segments.append(
                        {
                            "startSeconds": round(start, 3),
                            "durationSeconds": 10,
                            "label": label,
                        }
                    )
            segment_check = (
                (
                    "consistent"
                    if segments[0]["label"]
                    == segments[1]["label"]
                    == candidates[0]["label"]
                    else "varied"
                )
                if len(segments) == 2
                else "insufficient"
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
