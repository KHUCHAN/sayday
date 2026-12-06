"""Rerun the selected offline engines without overwriting frozen reference results."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.environ.update(
    PRONUNCIADA_CACHE=str(ROOT / "model-cache"), PRONUNCIADA_NATIVENESS="0"
)


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Reference inference is offline")


sys.addaudithook(offline)
import numpy as np
import pyarrow.parquet as pq
import soundfile as sf
from scipy.signal import resample_poly
from pronunciada import Scorer, __version__

sys.path.insert(0, str(ROOT / "model"))
from accent import AccentModel, AccentInputError

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--out",
    type=Path,
    required=True,
    help="New output JSON; existing files are never overwritten",
)
args = parser.parse_args()
if args.out.exists():
    parser.error("Choose a fresh output path to preserve earlier evidence")
baseline = json.loads(
    (ROOT / "benchmarks/model-selection-2026-12-05/baseline.json").read_text()
)
for name, digest in baseline["referenceSha256"].items():
    assert (
        hashlib.file_digest((ROOT / name).open("rb"), "sha256").hexdigest() == digest
    ), name
assert __version__ == baseline["production"]["pronunciation"]["version"]

report = {
    "scope": "Development regression benchmark, not a new blind test or nationality detector",
    "records": {},
}
path = ROOT / "benchmarks/private/speechocean762-test.parquet"
assert (
    hashlib.file_digest(path.open("rb"), "sha256").hexdigest()
    == baseline["speechOceanDatasetSha256"]
)
dataset = pq.read_table(path).to_pylist()
reference = json.loads((ROOT / "benchmarks/local-1.1.7/predictions.json").read_text())
started = time.perf_counter()
scorer = Scorer("en", threads=4, cache_size=1)
report["pronunciationLoadMs"] = (time.perf_counter() - started) * 1000
records = []
for old in reference:
    row = dataset[old["index"]]
    item = {"index": old["index"], "speaker": row["speaker"]}
    try:
        started = time.perf_counter()
        result = scorer.score(io.BytesIO(row["audio"]["bytes"]), row["text"])
        item.update(
            runtimeMs=(time.perf_counter() - started) * 1000,
            predictedTotal=result.scores["total"] * 100,
            humanTotal=row["total"] * 10,
            retryRecommended=bool((result.audio or {}).get("retry_recommended")),
            words=[],
        )
        for human, word in zip(row["words"], result.words):
            if human["text"].casefold().strip(".,?!") == word.text.casefold().strip(
                ".,?!"
            ):
                item["words"].append(
                    {
                        "text": word.text,
                        "humanAccuracy": human["accuracy"],
                        "acceptability": word.prob,
                    }
                )
    except Exception as error:
        item["error"] = repr(error)
    records.append(item)
good = [r for r in records if "error" not in r]
words = [w for r in good for w in r["words"]]
bad = np.array([w["humanAccuracy"] < 8 for w in words])
flag = np.array([w["acceptability"] < 0.6 for w in words])
tp, fp, fn = (int(np.sum(mask)) for mask in (bad & flag, ~bad & flag, bad & ~flag))
report["records"]["pronunciation"] = records
report["pronunciation"] = {
    "requested": 250,
    "succeeded": len(good),
    "matchedWords": len(words),
    "sentencePearson": float(
        np.corrcoef(
            [r["humanTotal"] for r in good], [r["predictedTotal"] for r in good]
        )[0, 1]
    ),
    "sentenceMAE": float(
        np.mean([abs(r["humanTotal"] - r["predictedTotal"]) for r in good])
    ),
    "wordErrorPrecision": tp / (tp + fp),
    "wordErrorRecall": tp / (tp + fn),
    "runtimeP50Ms": float(np.median([r["runtimeMs"] for r in good])),
}

started = time.perf_counter()
accent = AccentModel(ROOT / "model-cache/accent")
report["accentLoadMs"] = (time.perf_counter() - started) * 1000
records = []
selection = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/selection.json").read_text()
)["records"]
for row in selection:
    item = {"id": row["id"], "group": row["group"]}
    try:
        path = ROOT / row["audio"]
        assert (
            hashlib.file_digest(path.open("rb"), "sha256").hexdigest()
            == row["sourceSha256"]
        )
        x, rate = sf.read(path, dtype="float32", always_2d=True)
        x = x.mean(1)
        if rate != 16000:
            divisor = math.gcd(rate, 16000)
            x = resample_poly(x, 16000 // divisor, rate // divisor).astype("float32")
        x = x[:160000]
        values = accent.scores(x)
        item["rawTopLabel"] = accent.labels[int(np.argmax(values))]
        stream = io.BytesIO()
        sf.write(stream, x, 16000, format="WAV", subtype="PCM_16")
        try:
            item["appResult"] = accent.predict(stream.getvalue())
        except AccentInputError as error:
            item["qualityRejection"] = str(error)
    except Exception as error:
        item["error"] = repr(error)
    records.append(item)
native = [r for r in records if r["group"] in ("us", "uk")]


def correct(row, label):
    return (
        label == "us"
        if row["group"] == "us"
        else label in ("england", "scotland", "wales")
    )


accepted = [r for r in native if "appResult" in r]
report["records"]["accent"] = records
report["accent"] = {
    "requested": 90,
    "rawSucceeded": sum("rawTopLabel" in r for r in records),
    "appAccepted": sum("appResult" in r for r in records),
    "appQualityRejected": sum("qualityRejection" in r for r in records),
    "rawNativeFamilyCorrect": sum(correct(r, r.get("rawTopLabel")) for r in native),
    "nativeFamilyDenominator": len(native),
    "acceptedNativeFamilyCorrect": sum(
        correct(r, r["appResult"]["candidates"][0]["label"]) for r in accepted
    ),
    "acceptedNativeFamilyDenominator": len(accepted),
    "koreanL1Unsupported": True,
}
args.out.parent.mkdir(parents=True, exist_ok=True)
args.out.write_text(
    json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
)
print(
    json.dumps(
        {key: value for key, value in report.items() if key != "records"}, indent=2
    )
)
assert len(good) == 250 and len(words) == 1558, "Pronunciation coverage regression"
assert report["accent"]["rawSucceeded"] == 90, "Accent coverage regression"
assert report["accent"]["rawNativeFamilyCorrect"] == 55, (
    "Frozen reference top-label regression"
)
