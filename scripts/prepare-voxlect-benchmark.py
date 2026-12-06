"""Freeze Voxlect's label mapping and real-audio inputs before inference.

Reuse the already saved/hash-verified human corpus. No audio is selected by a
prediction. Additional 15s views are duration checks, not independent people.
"""

import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
OUT.mkdir(exist_ok=True)
sys.path.insert(0, str(ROOT / "model"))
from accent import AccentInputError, read_accent_audio

LABELS = [
    "East Asia",
    "English",
    "Germanic",
    "Irish",
    "North America",
    "Northern Irish",
    "Oceania",
    "Other",
    "Romance",
    "Scottish",
    "Semitic",
    "Slavic",
    "South African",
    "Southeast Asia",
    "South Asia",
    "Welsh",
]
protocol = {
    "createdBeforeAnyVoxlectInference": True,
    "model": "tiantiaf/voxlect-english-dialect-whisper-small",
    "revision": "86fef94538084e67319b85c997e8a1f167df7a93",
    "labelsInPublishedOrder": LABELS,
    "execution": {
        "device": "cpu",
        "threads": 4,
        "batchSize": 1,
        "precision": "float32 original weights",
        "trainingSteps": 0,
        "optimizer": None,
        "networkDuringInference": "blocked",
        "fullWhisperWeights": "not downloaded",
    },
    "cohort": "All 233 distinct real speakers' existing first10s recordings, plus all available first15s SAA views. Same source audio/hashes as the completed lightweight comparison.",
    "mapping": {
        "us": ["North America"],
        "uk": ["English", "Northern Irish", "Scottish", "Welsh"],
        "ko": ["East Asia"],
        "mandarin-adult": ["East Asia"],
        "mandarin-child": ["East Asia"],
    },
    "meaning": "North America is broader than US; East Asia cannot distinguish Korean, Mandarin or Japanese. Match counts describe broad label compatibility with background metadata, not nationality, expert accent strength, or Korean-vs-Chinese accuracy.",
    "dataCaveats": "Existing development-visible reading corpora; no claim of sealed blind testing or absence from all pretraining/fine-tuning sources. SpeechOcean10s consists of same-speaker concatenated utterances.",
    "inputGate": "Production shared 10-30s/quality gate is still applied; Voxlect has an additional 3-15s model limit. Rejections stay in denominators. Do not silently crop 20/30s recordings.",
    "durationChecks": "Only SAA sources >=15s receive a 15s view; paired views are not new speakers. Compare raw top-label stability and broad-family stability.",
    "controls": ["silence", "noise", "short", "clipped"],
    "timing": "Separate model load and warmup. Warm CPU inference includes WAV decoding, published feature extraction, encoder, pooling and classification; excludes hashing and shared quality gate. Report runtime/library and peak whole-process RSS.",
    "completionRule": "Run every fixed input regardless of classification correctness. Preserve errors and partial reports. Do not tune thresholds, weights, classes or prompts on these inputs.",
    "optionalOnnx": {
        "requiredBeforeUsingConvertedResults": "Compare original CPU forward against FP32 and Q8 on all 90 earlier first10s SAA recordings.",
        "minTop1Agreement": 0.98,
        "minTop3SetAgreement": 0.98,
        "maxSoftmaxDelta": 0.03,
        "onFailure": "Keep original/FP32 inference. Never substitute a bad conversion for the original model.",
    },
}
path = OUT / "protocol.json"
if path.exists():
    assert json.loads(path.read_text()) == protocol
else:
    path.write_text(json.dumps(protocol, indent=2) + "\n")
old = json.loads(
    (ROOT / "benchmarks/light-accent-2026-12-05/audio-selection.json").read_text()
)
clips = [{**c, "view": "primary10s"} for c in old if c["seconds"] == 10]
assert len(clips) == 233
sources = {}
for p in [
    ROOT / "benchmarks/american-accent-2026-12-05/selection.json",
    ROOT / "benchmarks/light-accent-2026-12-05/novel-korean-selection.json",
]:
    for c in json.loads(p.read_text())["records"]:
        sources[c["id"]] = c
unavailable = []
for source in sorted(sources.values(), key=lambda r: r["id"]):
    path = ROOT / source["audio"]
    with path.open("rb") as handle:
        assert (
            hashlib.file_digest(handle, "sha256").hexdigest() == source["sourceSha256"]
        )
    x, sr = sf.read(path, dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    g = math.gcd(sr, 16000)
    x = resample_poly(x, 16000 // g, sr // g).astype(np.float32)
    if len(x) < 240000:
        unavailable.append(source["id"])
        continue
    base = next(c for c in clips if c["id"] == source["id"])
    target = ROOT / "benchmarks/private/voxlect-small" / (source["id"] + "-15s.wav")
    target.parent.mkdir(exist_ok=True)
    sf.write(target, x[:240000], 16000, subtype="PCM_16")
    clips.append(
        {
            **base,
            "caseId": base["caseId"].rsplit(":", 1)[0] + ":15",
            "seconds": 15,
            "view": "duration15s",
            "audio": str(target.relative_to(ROOT)),
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        }
    )
for clip in clips:
    raw = (ROOT / clip["audio"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
    clip["expectedVoxlectLabels"] = protocol["mapping"][clip["group"]]
    clip.pop("inputRejected", None)
    try:
        read_accent_audio(raw)
    except AccentInputError as error:
        clip["inputRejected"] = str(error)
(OUT / "audio-selection.json").write_text(
    json.dumps(clips, ensure_ascii=False, indent=2) + "\n"
)
(OUT / "corpus.json").write_text(
    json.dumps(
        {
            "uniqueSpeakers": 233,
            "primary10s": 233,
            "duration15s": len(clips) - 233,
            "no15sSource": unavailable,
            "rawAudioStoredLocallyOnly": True,
        },
        indent=2,
    )
    + "\n"
)
print("Frozen real inputs", len(clips), "speakers", 233, "15s views", len(clips) - 233)
