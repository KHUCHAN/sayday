"""Summarize completed receipts without changing any predictions/thresholds."""

import json
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
protocol = json.loads((OUT / "protocol.json").read_text())
clips = json.loads((OUT / "audio-selection.json").read_text())
summary = {
    "scope": "Measured local development comparison, not population accuracy, expert accent strength or nationality inference.",
    "uniqueSpeakers": len({(c["cohort"], c["id"]) for c in clips}),
    "audioViews": len(clips),
    "models": {},
    "allRuntimeInferenceOffline": True,
    "allRuntimeInferenceCpuOnly": True,
}
selectors = {
    "novelKorean30": lambda r: r["novelKorean"] and r["seconds"] == 10,
    "externalMandarin125": lambda r: r["cohort"] == "SpeechOcean762",
    "externalMandarinAdult61": lambda r: r["group"] == "mandarin-adult",
    "externalMandarinChild64": lambda r: r["group"] == "mandarin-child",
    "olderKorean30": lambda r: (
        r["cohort"] == "SAA90" and r["group"] == "ko" and r["seconds"] == 10
    ),
    "olderKorean20s": lambda r: (
        r["cohort"] == "SAA90" and r["group"] == "ko" and r["seconds"] == 20
    ),
    "us30": lambda r: (
        r["cohort"] == "SAA90" and r["group"] == "us" and r["seconds"] == 10
    ),
    "uk30": lambda r: (
        r["cohort"] == "SAA90" and r["group"] == "uk" and r["seconds"] == 10
    ),
    "usUk60": lambda r: (
        r["cohort"] == "SAA90" and r["group"] in ["us", "uk"] and r["seconds"] == 10
    ),
}
for name in protocol["candidates"] + protocol["baselines"]:
    report = json.loads((OUT / (name + "-benchmark.json")).read_text())
    assert report["status"] == "complete" and len(report["records"]) == len(clips)
    assert (
        report["networkBlocked"]
        and not report["gpuUsed"]
        and not report["torchImported"]
    )
    assert all(c["appGate"] == "rejected" for c in report["controls"])
    rows = report["records"]
    groups = {}
    for subset, predicate in selectors.items():
        data = [r for r in rows if predicate(r)]
        l1_supported = any("correctL1" in r for r in data)
        regional_supported = any("correctRegional" in r for r in data)
        certain = [r for r in data if r.get("uncertain") is False]
        groups[subset] = {
            "total": len(data),
            "accepted": sum("rawLabel" in r for r in data),
            "inputRejected": sum("inputRejected" in r for r in data),
            "modelRejected": sum("modelRejected" in r for r in data),
            "correctL1": sum(r.get("correctL1", False) for r in data)
            if l1_supported
            else None,
            "top3CorrectL1": sum(r.get("top3CorrectL1", False) for r in data)
            if l1_supported
            else None,
            "correctRegional": sum(r.get("correctRegional", False) for r in data)
            if regional_supported
            else None,
            "uncertain": sum(r.get("uncertain", False) for r in data)
            if name == "wavlm6-knn"
            else None,
            "notFlaggedUncertain": len(certain) if name == "wavlm6-knn" else None,
            "correctL1WhenNotFlagged": sum(r.get("correctL1", False) for r in certain)
            if name == "wavlm6-knn"
            else None,
            "predictions": dict(Counter(r.get("rawLabel", "rejected") for r in data)),
        }
    timings = [r["runtimeMs"] for r in rows if r["seconds"] == 10 and "runtimeMs" in r]
    pairs = []
    for speaker in sorted({r["id"] for r in rows if r["cohort"] == "SAA90"}):
        views = [
            r
            for r in rows
            if r["id"] == speaker and r["cohort"] == "SAA90" and "rawLabel" in r
        ]
        if len(views) == 2:
            pairs.append(
                {
                    "id": speaker,
                    "sameTopLabel": views[0]["rawLabel"] == views[1]["rawLabel"],
                }
            )
    summary["models"][name] = {
        "selectedVariant": report.get("selectedVariant", "existing production ONNX"),
        "encoderBytes": report["encoderBytes"],
        "totalRuntimeArtifactBytes": report["totalRuntimeArtifactBytes"],
        "loadMs": report["loadMs"],
        "warmupMs": report["warmupMs"],
        "peakProcessRssBytes": report["peakProcessRssBytes"],
        "tenSecondMedianMs": float(np.median(timings)),
        "tenSecondP95Ms": float(np.percentile(timings, 95)),
        "subsets": groups,
        "tenTwentyStability": {
            "acceptedPairs": len(pairs),
            "sameTopLabel": sum(p["sameTopLabel"] for p in pairs),
        },
        "controls": report["controls"],
        "receipt": name + "-benchmark.json",
    }
summary["actualRuntimeRequests"] = sum(
    len(json.loads((OUT / (n + "-benchmark.json")).read_text())["records"])
    - sum(
        "inputRejected" in r
        for r in json.loads((OUT / (n + "-benchmark.json")).read_text())["records"]
    )
    + len(protocol["controls"])
    + 1
    for n in summary["models"]
)
(OUT / "summary.json").write_text(
    json.dumps(summary, ensure_ascii=False, indent=2) + "\n"
)
for name, model in summary["models"].items():
    print(
        name,
        "MB",
        round(model["totalRuntimeArtifactBytes"] / 1e6, 2),
        "Korean",
        model["subsets"]["novelKorean30"]["correctL1"],
        "/30",
        "Mandarin",
        model["subsets"]["externalMandarin125"]["correctL1"],
        "/125",
        "US/UK",
        model["subsets"]["usUk60"]["correctRegional"],
        "/60",
        "median/p95 ms",
        round(model["tenSecondMedianMs"]),
        round(model["tenSecondP95Ms"]),
        "RSS MiB",
        round(model["peakProcessRssBytes"] / 1024**2),
    )
