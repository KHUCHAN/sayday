"""Freeze metadata-only cohorts, then save/verify real human audio.

Run in .venv-model. Never select recordings based on a model prediction.
Existing reference-overlapping SAA examples remain development evidence. A
separate 30-speaker Korean cohort is absent from the published WavLM reference DB.
"""

import concurrent.futures
import hashlib
import json
import math
import random
import runpy
import sys
from pathlib import Path

import soundfile as sf
import numpy as np
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
OUT.mkdir(exist_ok=True)
sys.path.insert(0, str(ROOT / "model"))
from accent import read_accent_audio, AccentInputError

helpers = runpy.run_path(str(ROOT / "scripts/prepare-american-accent.py"))
private = ROOT / "benchmarks/private/american-accent"
ref = json.loads((ROOT / "benchmarks/cache/light-accent-models/wavlm6-knn/refdb.json").read_text())
refs = {r["rec_id"] for r in ref["meta"]}
listing = json.loads((private / "listing-targets.json").read_text())
rows = helpers["read_metadata"](private / "speaker_information.xlsx")
num = helpers["number"]
eligible = []
for row in rows:
    name = (row.get("speech_sample") or "").rsplit(".", 1)[0]
    if (
        row.get("native_language") == "korean"
        and row.get("country") == "south korea"
        and 18 <= num(row.get("age")) <= 60
        and num(row.get("onset_age")) >= 5
        and name not in refs
        and name + ".flac" in listing
    ):
        eligible.append(row)

selection_path = OUT / "novel-korean-selection.json"
if selection_path.exists():
    selection = json.loads(selection_path.read_text())
else:
    rng = random.Random(20261206)
    selected = []
    for sex, n in [("male", 13), ("female", 17)]:
        pool = sorted(
            [r for r in eligible if r["gender"] == sex],
            key=lambda r: int(r["speakerid"]),
        )
        rng.shuffle(pool)
        assert len(pool) >= n
        for row in pool[:n]:
            name = row["speech_sample"].rsplit(".", 1)[0]
            item = listing[name + ".flac"]
            selected.append(
                {
                    "id": name,
                    "group": "ko",
                    "age": num(row["age"]),
                    "gender": sex,
                    "speakerId": row["speakerid"],
                    "onsetAge": num(row["onset_age"]),
                    "sourceUrl": item["links"]["download"],
                    "sourceBytes": item["attributes"]["size"],
                    "sourceSha256": item["attributes"]["extra"]["hashes"]["sha256"],
                    "audio": str(
                        (private / "flac" / (name + ".flac")).relative_to(ROOT)
                    ),
                }
            )
    selection = {
        "seed": 20261206,
        "selectedBeforeInference": True,
        "eligible": len(eligible),
        "criterion": "Korean L1, born South Korea, age 18-60, English onset >=5, official FLAC available, absent from ALL 2134 WavLM reference/scaler speakers.",
        "genderCounts": {"male": 13, "female": 17},
        "records": selected,
        "source": "https://accent.gmu.edu/download/",
        "license": "CC BY-NC-SA 4.0; evaluation only",
    }
    selection_path.write_text(json.dumps(selection, indent=2) + "\n")

old = json.loads(
    (ROOT / "benchmarks/l1-accent-2026-12-05/audio-selection.json").read_text()
)
novel_ids = {r["id"] for r in selection["records"]}
old_ids = {r["id"] for r in old if r["cohort"] == "SAA90"}
assert novel_ids.isdisjoint(refs) and len(novel_ids) == 30
protocol = {
    "createdBeforeInference": True,
    "limits": {
        "sourceBundleBytesPerModel": 500_000_000,
        "cpuThreads": 4,
        "gpu": False,
        "batchSize": 1,
    },
    "candidates": ["wavlm6-knn", "distil-regional", "wav2vec-regional"],
    "baselines": ["commonaccent-ecapa", "existing-wav2vec2", "existing-distilhubert"],
    "primaryL1": "30 metadata-selected Korean speakers absent from WavLM refdb AND scaler source rows; plus all 125 external SpeechOcean Mandarin speakers.",
    "novelKoreanOverlapWithEarlierCohort": sorted(novel_ids & old_ids),
    "development": "All earlier 215 real speakers at 10s and all 76 available SAA 20s views. Repeated views/subsets are not new speakers. Labels are L1/birth-residence proxies, not expert accent strength or citizenship.",
    "referenceExclusion": "Remove ALL earlier 90 SAA IDs from every kNN L1/variety head and retrieval before ANY scored inference. Published scaler cannot be refitted from already L2-normalized reference vectors. Therefore the overlapping older SAA subset remains development-only. Novel Korean30 and SpeechOcean do not enter the original scaler or reference set.",
    "knn": {
        "k": 10,
        "temperature": 0.1,
        "smoothing": 0.01,
        "minTop1": 0.35,
        "oodCosineDistance": ref["ood_threshold"],
    },
    "regionalMapping": {
        "distil-regional": {"American": [2, 3, 5, 6, 8, 10, 11], "British": [4, 7, 9]},
        "wav2vec-regional": {"American": [5], "British": [2]},
        "commonaccent-ecapa": {
            "American": ["us"],
            "British": ["england", "scotland", "wales"],
        },
    },
    "unsupported": "Regional-only models have no Korean/Mandarin L1 head; report unsupported and forced-label counts, never count their regional labels as L1 identity accuracy.",
    "quantization": {
        "method": "Dynamic QUInt8 MatMul/Gemm only",
        "fidelityInputs": "All 90 earlier SAA first10s, regardless of their quality gate",
        "minimumTop1Agreement": 0.98,
        "minimumTop3SetAgreement": 0.98,
        "maximumSoftmaxDelta": 0.03,
        "onFailure": "Keep original FP32 under the 500MB cap; do not relabel bad conversion as source accuracy.",
    },
    "metrics": [
        "top1/top3 by cohort, including gate rejections",
        "uncertain and OOD counts",
        "US/UK regional correctness",
        "4-thread CPU median/p95",
        "model bytes",
        "peak process RSS",
        "offline inference",
        "source/ONNX fidelity",
        "10/20s stability",
    ],
    "controls": ["silence", "noise", "short", "clipped"],
    "selectionPolicy": "No training on test audio, no tuned thresholds, no dropping misclassified speakers. Freeze protocol/cohort before inference. Full benchmark runs even when a candidate is inaccurate.",
}
protocol_path = OUT / "protocol.json"
if protocol_path.exists():
    assert json.loads(protocol_path.read_text()) == protocol
else:
    protocol_path.write_text(json.dumps(protocol, indent=2) + "\n")


def fetch(record):
    path = ROOT / record["audio"]
    data = helpers["fetch"](record["sourceUrl"], path)
    assert len(data) == record["sourceBytes"]
    assert hashlib.sha256(data).hexdigest() == record["sourceSha256"]
    return record["id"]


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    for name in pool.map(fetch, selection["records"]):
        print("Real recording verified", name, flush=True)

clips = []
for row in old:
    clips.append(
        {
            **row,
            "caseId": f"{row['cohort']}:{row['id']}:{row['seconds']}",
            "novelKorean": row["id"] in novel_ids and row["cohort"] == "SAA90",
            "referenceOverlap": row["id"] in refs and row["cohort"] == "SAA90",
        }
    )
for row in selection["records"]:
    if any(
        c["id"] == row["id"] and c["seconds"] == 10 and c["cohort"] == "SAA90"
        for c in clips
    ):
        continue
    data, sr = sf.read(ROOT / row["audio"], dtype="float32", always_2d=True)
    data = data.mean(axis=1)
    g = math.gcd(sr, 16000)
    data = resample_poly(data, 16000 // g, sr // g).astype(np.float32)
    sr = 16000
    assert len(data) >= 160000
    path = ROOT / "benchmarks/private/light-accent" / (row["id"] + "-10s.wav")
    path.parent.mkdir(exist_ok=True)
    sf.write(path, data[:160000], sr, subtype="PCM_16")
    clips.append(
        {
            **row,
            "caseId": f"NovelKorean:{row['id']}:10",
            "cohort": "NovelKorean",
            "seconds": 10,
            "expected": "Korean",
            "novelKorean": True,
            "referenceOverlap": False,
            "audio": str(path.relative_to(ROOT)),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
    )
for clip in clips:
    raw = (ROOT / clip["audio"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
    try:
        read_accent_audio(raw)
    except AccentInputError as e:
        clip["inputRejected"] = str(e)
(OUT / "audio-selection.json").write_text(
    json.dumps(clips, ensure_ascii=False, indent=2) + "\n"
)
print(
    "Frozen cases",
    len(clips),
    "novel Korean10s",
    sum(c["novelKorean"] and c["seconds"] == 10 for c in clips),
    flush=True,
)
