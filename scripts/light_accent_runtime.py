"""CPU-only research adapters. No app dependencies or network calls.

WavLM front-end and kNN equations follow the MIT accent-id implementation:
https://github.com/alfonsostg/accent-id/tree/798d8003c3c4fbe34cbe68113f2397172513a4f8
and its published ONNX worker. Frozen parameters come from the pinned refdb.json.
"""

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from scipy.signal import lfilter

ort.disable_telemetry_events()
ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "benchmarks/cache/light-accent-models"


def session(path):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])


def softmax(x):
    e = np.exp(np.asarray(x, dtype=np.float64) - np.max(x, axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)


def normalized(x):
    return np.ascontiguousarray(
        ((x - x.mean()) / np.sqrt(x.var() + 1e-7))[None], dtype=np.float32
    )


def loudness(x, fe):
    if len(x) < 6400 or not np.any(x):
        return x.copy()
    data = x.astype(np.float64)
    for f in fe["loudness_filters"]:
        data = lfilter(f["b"], f["a"], data) * f["gain"]
    block, step, sr = fe["loudness_block_s"], 1 - fe["loudness_overlap"], 16000
    n = round((len(data) / sr - block) / (block * step)) + 1
    power = np.array(
        [
            np.sum(
                data[
                    int(block * j * step * sr) : min(
                        int(block * (j * step + 1) * sr), len(data)
                    )
                ]
                ** 2
            )
            / (block * sr)
            for j in range(n)
        ]
    )
    with np.errstate(divide="ignore", invalid="ignore"):
        level = -0.691 + 10 * np.log10(power)
        absolute = power[level >= -70]
        relative = (
            -0.691 + 10 * np.log10(absolute.mean()) - 10 if len(absolute) else np.nan
        )
        gated = power[(level > relative) & (level > -70)]
        value = -0.691 + 10 * np.log10(gated.mean()) if len(gated) else -np.inf
    if not np.isfinite(value):
        return x.copy()
    gain = 10 ** ((fe["target_lufs"] - value) / 20)
    peak = np.max(np.abs(x)) * gain
    if peak > fe["peak_limit"]:
        gain *= fe["peak_limit"] / peak
    return x * np.float32(gain)


def timestamps(probs, n, cfg):
    minimum = 16 * cfg["min_speech_ms"]
    silence = 16 * cfg["min_silence_ms"]
    pad = 16 * cfg["speech_pad_ms"]
    negative = max(cfg["threshold"] - 0.15, 0.01)
    start, end, segments = None, 0, []
    for i, prob in enumerate(probs):
        s = 512 * i
        if prob >= cfg["threshold"] and end:
            end = 0
        if prob >= cfg["threshold"] and start is None:
            start = s
            continue
        if prob < negative and start is not None:
            if not end:
                end = s
            if s - end < silence:
                continue
            if end - start > minimum:
                segments.append([start, end])
            start, end = None, 0
    if start is not None and n - start > minimum:
        segments.append([start, n])
    for i, seg in enumerate(segments):
        if i == 0:
            seg[0] = max(0, seg[0] - pad)
        if i < len(segments) - 1:
            gap = segments[i + 1][0] - seg[1]
            if gap < 2 * pad:
                seg[1] += gap // 2
                segments[i + 1][0] = max(0, segments[i + 1][0] - gap // 2)
            else:
                seg[1] = min(n, seg[1] + pad)
                segments[i + 1][0] = max(0, segments[i + 1][0] - pad)
        else:
            seg[1] = min(n, seg[1] + pad)
    return segments


def windows(n, cfg):
    length, hop, last = [
        round(cfg[k] * 16000) for k in ["length_s", "hop_s", "min_last_s"]
    ]
    if n <= 0:
        return []
    if n <= length:
        return [(0, n)]
    result = [(s, s + length) for s in range(0, n - length + 1, hop)]
    if n - result[-1][1] >= last:
        result.append((n - length, n))
    return result


class WavLMKNN:
    def __init__(self, variant="fp32", exclude=()):
        folder = CACHE / "wavlm6-knn"
        self.db = json.loads((folder / "refdb.json").read_text())
        self.labels = self.db["l1"]["classes"]
        self.references = np.fromfile(folder / "refdb.bin", dtype="<f4").reshape(
            self.db["n"], self.db["d"]
        )
        self.keep = np.array([m["rec_id"] not in set(exclude) for m in self.db["meta"]])
        self.removed = [
            m["rec_id"] for i, m in enumerate(self.db["meta"]) if not self.keep[i]
        ]
        self.mean = np.array(self.db["scaler_mean"])
        self.scale = np.array(self.db["scaler_scale"])
        self.encoder = session(
            folder
            / ("wavlm_l6_pooled.onnx" if variant == "fp32" else "encoder-q8.onnx")
        )
        self.vad = session(folder / "silero_vad.onnx")

    def prepare(self, x):
        x = loudness(x, self.db["front_end"])
        state = np.zeros((2, 1, 128), dtype=np.float32)
        context = np.zeros(64, dtype=np.float32)
        probs = []
        for start in range(0, len(x), 512):
            chunk = np.zeros(576, dtype=np.float32)
            chunk[:64] = context
            part = x[start : start + 512]
            chunk[64 : 64 + len(part)] = part
            out, state = self.vad.run(
                None,
                {
                    "input": chunk[None],
                    "state": state,
                    "sr": np.array(16000, dtype=np.int64),
                },
            )
            probs.append(float(out[0, 0]))
            context = chunk[-64:]
        segments = timestamps(probs, len(x), self.db["front_end"]["vad"])
        if not segments:
            raise ValueError(
                "No speech detected by the model's published Silero front end"
            )
        speech = np.concatenate([x[s:e] for s, e in segments])[:960000]
        bounds = windows(len(speech), self.db["front_end"]["windows"])
        return (
            speech,
            bounds,
            {
                "speechSeconds": len(speech) / 16000,
                "segments": segments,
                "windows": bounds,
            },
        )

    def reduce(self, v):
        z = (v.astype(np.float64) - self.mean) / self.scale
        return (
            z / np.maximum(np.linalg.norm(z, axis=-1, keepdims=True), 1e-12)
        ).astype(np.float32)

    def head(self, q, spec):
        rows = np.array(spec["rows"])
        y = np.array(spec["y"])
        mask = self.keep[rows]
        rows, y = rows[mask], y[mask]
        sims = q @ self.references[rows].T
        k = min(self.db["knn"]["k"], len(rows))
        top = np.argpartition(-sims, k - 1, axis=1)[:, :k]
        nearest = np.take_along_axis(sims, top, axis=1)
        weights = softmax(nearest / self.db["knn"]["temperature"])
        votes = np.full(
            (len(q), len(spec["classes"])),
            self.db["knn"]["smoothing"],
            dtype=np.float64,
        )
        np.add.at(
            votes, (np.repeat(np.arange(len(q)), k), y[top].ravel()), weights.ravel()
        )
        votes /= votes.sum(axis=1, keepdims=True)
        return softmax(np.log(votes).mean(axis=0))

    def predict_prepared(self, speech, bounds):
        v = np.stack(
            [
                self.encoder.run(
                    None, {"wav": np.ascontiguousarray(speech[s:e][None])}
                )[0]
                for s, e in bounds
            ]
        )
        assert v.shape[1] == 1536 and np.isfinite(v).all()
        z = self.reduce(v)
        p = self.head(z, self.db["l1"])
        winner = self.labels[int(np.argmax(p))]
        distance = float(
            1 - np.max(self.references[self.keep] @ self.reduce(v.mean(axis=0)))
        )
        details = {
            "nearestReferenceDistance": distance,
            "uncertain": bool(
                p.max() < self.db["predict"]["min_top1_prob"]
                or distance > self.db["ood_threshold"]
            ),
            "regionalPrediction": None,
        }
        if winner == "english" and "english" in self.db["variety"]:
            head = self.db["variety"]["english"]
            regional = head["classes"][int(np.argmax(self.head(z, head)))]
            details["regionalRawLabel"] = regional
            details["regionalPrediction"] = (
                "American"
                if regional.startswith("usa/")
                else "British"
                if regional == "uk"
                else regional
            )
        return p, details, v

    def predict(self, x):
        speech, bounds, info = self.prepare(x)
        p, details, _ = self.predict_prepared(speech, bounds)
        return p, {**info, **details}
