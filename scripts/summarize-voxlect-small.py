"""Summarize fixed Voxlect cases without changing weights or label mappings."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
parser = argparse.ArgumentParser()
parser.add_argument("--report", required=True, type=Path)
args = parser.parse_args()
report = json.loads(args.report.read_text())
assert report["status"] == "complete" and report["trainingSteps"] == 0
assert report["allWeightsUnchangedDuringInference"] and report[
    "allParameterDevices"
] == ["cpu"]
clips = json.loads((OUT / "audio-selection.json").read_text())
rows = report["records"]
assert len(rows) == len(clips) == 341
selectors = {
    "us10s": lambda r: r["group"] == "us" and r["seconds"] == 10,
    "uk10s": lambda r: r["group"] == "uk" and r["seconds"] == 10,
    "usUk10s": lambda r: r["group"] in ["us", "uk"] and r["seconds"] == 10,
    "olderKorean30_10s": lambda r: (
        r["cohort"] == "SAA90" and r["group"] == "ko" and r["seconds"] == 10
    ),
    "koreanSubset30_10s": lambda r: r["novelKorean"] and r["seconds"] == 10,
    "allKorean48_10s": lambda r: r["group"] == "ko" and r["seconds"] == 10,
    "mandarin125_10s": lambda r: r["cohort"] == "SpeechOcean762",
    "mandarinAdult61_10s": lambda r: r["group"] == "mandarin-adult",
    "mandarinChild64_10s": lambda r: r["group"] == "mandarin-child",
    "us15s": lambda r: r["group"] == "us" and r["seconds"] == 15,
    "uk15s": lambda r: r["group"] == "uk" and r["seconds"] == 15,
    "usUk15s": lambda r: r["group"] in ["us", "uk"] and r["seconds"] == 15,
    "koreanSubset30_15s": lambda r: r["novelKorean"] and r["seconds"] == 15,
    "allKorean48_15s": lambda r: r["group"] == "ko" and r["seconds"] == 15,
}
groups = {}
for name, select in selectors.items():
    data = [r for r in rows if select(r)]
    groups[name] = {
        "total": len(data),
        "accepted": sum("prediction" in r for r in data),
        "rejected": sum("inputRejected" in r for r in data),
        "top1BroadFamilyMatch": sum(r.get("broadFamilyMatch", False) for r in data),
        "top3BroadFamilyMatch": sum(r.get("top3BroadFamilyMatch", False) for r in data),
        "predictions": dict(Counter(r.get("prediction", "rejected") for r in data)),
    }
timing = {}
for seconds in [10, 15]:
    values = [
        r["runtimeMs"] for r in rows if r["seconds"] == seconds and "runtimeMs" in r
    ]
    timing[str(seconds)] = {
        "acceptedInputs": len(values),
        "medianMs": float(np.median(values)),
        "p95Ms": float(np.percentile(values, 95)),
    }
pairs = []
for speaker in sorted({r["id"] for r in rows if r["seconds"] == 15}):
    data = [r for r in rows if r["id"] == speaker and "prediction" in r]
    if len(data) == 2:
        pairs.append(
            {
                "id": speaker,
                "sameRawLabel": data[0]["prediction"] == data[1]["prediction"],
                "bothBroadFamilyMatch": data[0]["broadFamilyMatch"]
                and data[1]["broadFamilyMatch"],
            }
        )
summary = {
    "scope": "Development regression on real public reading speech. Broad-family matches only: North America is not US-specific and East Asia cannot identify Korean versus Mandarin.",
    "model": report["model"],
    "revision": report["revision"],
    "report": args.report.name,
    "uniqueSpeakers": 233,
    "views": len(rows),
    "acceptedClassificationInputs": sum("prediction" in r for r in rows),
    "sharedGateRejectedInputs": sum("inputRejected" in r for r in rows),
    "checkpointBytes": report["checkpointBytes"],
    "device": "cpu",
    "threads": 4,
    "trainingSteps": 0,
    "allWeightsUnchanged": True,
    "runtime": {
        "torch": report["torch"],
        "transformers": report["transformers"],
        "precision": report["precision"],
    },
    "loadMs": report["loadMs"],
    "warmupMs": report["warmupMs"],
    "peakWholeProcessRssBytes": report["peakProcessRssBytes"],
    "timing": timing,
    "groups": groups,
    "tenFifteenStability": {
        "acceptedPairs": len(pairs),
        "sameRawLabel": sum(p["sameRawLabel"] for p in pairs),
    },
    "uniqueHumanLogitVectors": len({tuple(r["logits"]) for r in rows if "logits" in r}),
    "controls": report["controls"],
    "probabilitiesAreNotCalibratedConfidence": True,
}
(OUT / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
for name, g in groups.items():
    print(
        name,
        g["top1BroadFamilyMatch"],
        "/",
        g["total"],
        "top3",
        g["top3BroadFamilyMatch"],
        flush=True,
    )
print("Timing", timing, "RSS MiB", summary["peakWholeProcessRssBytes"] / 1024**2)
