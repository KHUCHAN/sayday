"""Run the actual app classifiers on saved, attributed real recordings offline."""

import hashlib
import io
import json
import math
import os
import platform
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
import soundfile as sf
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "model"))
from l1 import L1Model
from accent import AccentInputError


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Benchmark inference is offline")


sys.addaudithook(offline)
OUT = ROOT / "benchmarks/l1-accent-2026-12-05"
PRIVATE = ROOT / "benchmarks/private/l1"
PRIVATE.mkdir(exist_ok=True)


def sha(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def read(audio):
    x, rate = sf.read(audio, dtype="float32", always_2d=True)
    x = x.mean(1)
    g = math.gcd(rate, 16000)
    return resample_poly(x, 16000 // g, rate // g).astype(np.float32)


clips = []
selection = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/selection.json").read_text()
)["records"]
for s in selection:
    source = ROOT / s["audio"]
    assert sha(source) == s["sourceSha256"]
    x = read(source)
    for seconds in [10, 20]:
        if len(x) < seconds * 16000:
            continue
        path = PRIVATE / f"{s['id']}-{seconds}s.wav"
        sf.write(path, x[: seconds * 16000], 16000, subtype="PCM_16")
        clips.append(
            {
                "id": s["id"],
                "cohort": "SAA90",
                "group": s["group"],
                "expected": "Korean" if s["group"] == "ko" else "English",
                "seconds": seconds,
                "sourceUrl": s["sourceUrl"],
                "sourceSha256": s["sourceSha256"],
                "audio": str(path.relative_to(ROOT)),
                "sha256": sha(path),
            }
        )
source = ROOT / "benchmarks/private/speechocean762-test.parquet"
baseline = json.loads(
    (ROOT / "benchmarks/model-selection-2026-12-05/baseline.json").read_text()
)
assert sha(source) == baseline["speechOceanDatasetSha256"]
speakers = defaultdict(list)
for index, row in enumerate(pq.read_table(source).to_pylist()):
    speakers[row["speaker"]].append((index, row))
for speaker, rows in sorted(speakers.items()):
    parts, used = [], []
    for index, row in rows:
        parts.append(read(io.BytesIO(row["audio"]["bytes"])))
        used.append(index)
        if sum(map(len, parts)) >= 160000:
            break
    x = np.concatenate(parts)
    assert len(x) >= 160000, speaker
    path = PRIVATE / f"so-{speaker}-10s.wav"
    sf.write(path, x[:160000], 16000, subtype="PCM_16")
    clips.append(
        {
            "id": speaker,
            "cohort": "SpeechOcean762",
            "group": "mandarin-child" if row["age"] < 18 else "mandarin-adult",
            "expected": "Mandarin",
            "seconds": 10,
            "sourceRows": used,
            "sourceSha256": baseline["speechOceanDatasetSha256"],
            "audio": str(path.relative_to(ROOT)),
            "sha256": sha(path),
        }
    )
(OUT / "audio-selection.json").write_text(json.dumps(clips, indent=2) + "\n")
report = {
    "platform": platform.platform(),
    "python": platform.python_version(),
    "threads": 4,
    "rawAudioStoredLocallyOnly": True,
    "protocol": "protocol.json",
    "models": {},
}
for name in ["wav2vec2", "distilhubert"]:
    t0 = time.perf_counter()
    model = L1Model(ROOT / "model-cache/l1", name)
    load_ms = (time.perf_counter() - t0) * 1000
    records = []
    for i, clip in enumerate(clips):
        item = {
            "id": clip["id"],
            "cohort": clip["cohort"],
            "group": clip["group"],
            "seconds": clip["seconds"],
        }
        try:
            result = model.predict((ROOT / clip["audio"]).read_bytes())
            item.update(result)
            expected = clip["expected"]
            if expected in model.labels:
                labels = [c["label"] for c in result["candidates"]]
                item.update(
                    expected=expected,
                    correct=labels[0] == expected,
                    top3Correct=expected in labels,
                )
            else:
                item["unsupportedExpected"] = expected
        except AccentInputError as e:
            item["rejected"] = str(e)
        records.append(item)
        if (i + 1) % 30 == 0:
            print(name, i + 1, "/", len(clips), flush=True)
    groups = {}
    for key in sorted({(r["cohort"], r["group"], r["seconds"]) for r in records}):
        rows = [r for r in records if (r["cohort"], r["group"], r["seconds"]) == key]
        valid = [r for r in rows if "candidates" in r]
        supported = any("correct" in r for r in valid)
        groups["/".join(map(str, key))] = {
            "total": len(rows),
            "accepted": len(valid),
            "rejected": len(rows) - len(valid),
            "top1Counts": dict(Counter(r["candidates"][0]["label"] for r in valid)),
            "correctIncludingRejections": sum(r.get("correct", False) for r in rows)
            if supported
            else None,
            "top3CorrectIncludingRejections": sum(
                r.get("top3Correct", False) for r in rows
            )
            if supported
            else None,
            "medianMs": float(np.median([r["runtimeMs"] for r in valid]))
            if valid
            else None,
            "p95Ms": float(np.percentile([r["runtimeMs"] for r in valid], 95))
            if valid
            else None,
        }
    stability = []
    for s in selection:
        pair = [
            r
            for r in records
            if r["cohort"] == "SAA90" and r["id"] == s["id"] and "candidates" in r
        ]
        if len(pair) == 2:
            stability.append(
                pair[0]["candidates"][0]["label"] == pair[1]["candidates"][0]["label"]
            )
    report["models"][name] = {
        "loadMs": load_ms,
        "bytes": (ROOT / "model-cache/l1" / f"{name}.onnx").stat().st_size,
        "groups": groups,
        "lengthStability": {"pairs": len(stability), "sameTop1": sum(stability)},
        "records": records,
    }
    (OUT / "benchmark.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    )
    print(name, json.dumps(groups), flush=True)
    del model
