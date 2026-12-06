"""Actual CPU-only inference: each model in its own small app-runtime process.

Use .venv-model. Does not import Torch, load a GPU model, train on test data,
change the app, or send audio anywhere. All raw rankings/errors are preserved.
"""

import argparse
import hashlib
import json
import os
import platform
import resource
import sys
import time
from pathlib import Path

os.environ.update(
    OMP_NUM_THREADS="4",
    OPENBLAS_NUM_THREADS="1",
    VECLIB_MAXIMUM_THREADS="1",
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
)
import numpy as np
import soundfile as sf
import onnxruntime as ort
from light_accent_runtime import CACHE, ROOT, WavLMKNN, normalized, session, softmax

sys.path.insert(0, str(ROOT / "model"))
from accent import AccentModel, AccentInputError, read_accent_audio
from l1 import L1Model

parser = argparse.ArgumentParser()
parser.add_argument(
    "--model",
    required=True,
    choices=[
        "wavlm6-knn",
        "distil-regional",
        "wav2vec-regional",
        "commonaccent-ecapa",
        "existing-wav2vec2",
        "existing-distilhubert",
    ],
)
args = parser.parse_args()
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
target = OUT / (args.model + "-benchmark.json")
if target.exists():
    parser.error("Keep the existing benchmark; use a distinct attempt for a retry")
clips = json.loads((OUT / "audio-selection.json").read_text())
protocol = json.loads((OUT / "protocol.json").read_text())
report = {
    "model": args.model,
    "status": "loading",
    "device": "cpu",
    "gpuUsed": False,
    "threads": 4,
    "python": platform.python_version(),
    "platform": platform.platform(),
    "onnxruntime": ort.__version__,
    "networkBlocked": True,
    "torchImported": False,
    "records": [],
    "controls": [],
    "timingScope": "WAV decoding + model's complete preprocessing/inference/ranking. Source hashing and shared app quality gate excluded from timings; gates are still actually verified for every clip.",
    "provenance": {
        "scriptSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        "adapterSha256": hashlib.sha256(
            Path(__file__).with_name("light_accent_runtime.py").read_bytes()
        ).hexdigest(),
        "protocolSha256": hashlib.sha256(
            (OUT / "protocol.json").read_bytes()
        ).hexdigest(),
        "audioSelectionSha256": hashlib.sha256(
            (OUT / "audio-selection.json").read_bytes()
        ).hexdigest(),
    },
}


def save():
    report["peakProcessRssBytes"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    temp = target.with_suffix(".part")
    temp.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    )
    temp.replace(target)


def offline(event, arguments):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network blocked throughout actual model inference")


sys.addaudithook(offline)
save()
try:
    began = time.perf_counter()
    regional_mapping = protocol["regionalMapping"].get(args.model, {})
    is_l1 = args.model in ["wavlm6-knn", "existing-wav2vec2", "existing-distilhubert"]
    if args.model in ["wavlm6-knn", "distil-regional", "wav2vec-regional"]:
        fidelity = json.loads((OUT / (args.model + "-fidelity.json")).read_text())
        variant = fidelity["selectedVariant"]
        file = ROOT / fidelity["files"][variant]["path"]
        with file.open("rb") as handle:
            assert (
                hashlib.file_digest(handle, "sha256").hexdigest()
                == fidelity["files"][variant]["sha256"]
            )
        report.update(selectedVariant=variant, encoderBytes=file.stat().st_size)
        if args.model == "wavlm6-knn":
            excluded = sorted({c["id"] for c in clips if c["cohort"] == "SAA90"})
            model = WavLMKNN(variant, excluded)
            labels = model.labels
            report.update(
                referenceRowsRemoved=model.removed,
                referenceRowsRetained=int(model.keep.sum()),
                totalRuntimeArtifactBytes=file.stat().st_size
                + sum(
                    (CACHE / args.model / f).stat().st_size
                    for f in ["silero_vad.onnx", "refdb.json", "refdb.bin"]
                ),
            )

            def infer(x):
                return model.predict(x)
        else:
            model = session(file)
            config = json.loads((CACHE / args.model / "config.json").read_text())
            labels = [
                config["id2label"][str(i)] for i in range(len(config["id2label"]))
            ]
            report["totalRuntimeArtifactBytes"] = file.stat().st_size + sum(
                (CACHE / args.model / f).stat().st_size
                for f in ["config.json", "preprocessor_config.json"]
            )

            def infer(x):
                return softmax(
                    model.run(None, {"input_values": normalized(x)})[0][0]
                ), {}
    elif args.model == "commonaccent-ecapa":
        model = AccentModel(ROOT / "model-cache/accent")
        labels = model.labels
        report["encoderBytes"] = (ROOT / "model-cache/accent/model.onnx").stat().st_size
        report["totalRuntimeArtifactBytes"] = sum(
            p.stat().st_size
            for p in (ROOT / "model-cache/accent").iterdir()
            if p.is_file()
        )

        def infer(x):
            return model.scores(x), {}
    else:
        name = args.model.removeprefix("existing-")
        model = L1Model(ROOT / "model-cache/l1", name)
        labels = model.labels
        report["encoderBytes"] = (ROOT / f"model-cache/l1/{name}.onnx").stat().st_size
        report["totalRuntimeArtifactBytes"] = report["encoderBytes"]

        def infer(x):
            return softmax(model.scores(x)), {}

    report["loadMs"] = (time.perf_counter() - began) * 1000
    report["labels"] = labels
    report["providers"] = ["CPUExecutionProvider"]
    warm, _ = sf.read(
        ROOT / "benchmarks/private/l1/english173-10s.wav", dtype="float32"
    )
    began = time.perf_counter()
    infer(warm)
    report["warmupMs"] = (time.perf_counter() - began) * 1000
    report["status"] = "running"
    save()
    for i, clip in enumerate(clips):
        record = {
            k: clip[k]
            for k in [
                "caseId",
                "id",
                "cohort",
                "group",
                "seconds",
                "novelKorean",
                "referenceOverlap",
            ]
        }
        raw = (ROOT / clip["audio"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
        try:
            read_accent_audio(raw)
        except AccentInputError as e:
            record["inputRejected"] = str(e)
        else:
            began = time.perf_counter()
            x, sr = sf.read(ROOT / clip["audio"], dtype="float32")
            assert sr == 16000 and x.ndim == 1
            try:
                values, extra = infer(x)
            except ValueError as e:
                record["modelRejected"] = str(e)
            else:
                elapsed = (time.perf_counter() - began) * 1000
                assert np.isfinite(values).all() and len(values) == len(labels)
                order = np.argsort(-values, kind="stable")
                raw_label = labels[int(order[0])]
                record.update(
                    rawLabel=raw_label,
                    top3=[labels[int(j)] for j in order[:3]],
                    scores=[float(v) for v in values],
                    runtimeMs=elapsed,
                    **extra,
                )
                if is_l1:
                    expected = clip["expected"].casefold()
                    lower = [v.casefold() for v in labels]
                    if expected in lower:
                        record.update(
                            expectedL1=expected,
                            correctL1=raw_label.casefold() == expected,
                            top3CorrectL1=expected
                            in [v.casefold() for v in record["top3"]],
                        )
                    else:
                        record["unsupportedL1"] = expected
                else:
                    record["unsupportedL1"] = clip["expected"].casefold()
                    for family, members in regional_mapping.items():
                        if int(order[0]) in members or raw_label in members:
                            record["regionalPrediction"] = family
                if clip["group"] in ["us", "uk"]:
                    expected_region = "American" if clip["group"] == "us" else "British"
                    if regional_mapping or args.model == "wavlm6-knn":
                        record.update(
                            expectedRegional=expected_region,
                            correctRegional=record.get("regionalPrediction")
                            == expected_region,
                        )
        report["records"].append(record)
        if (i + 1) % 30 == 0:
            print(args.model, "real CPU inputs", i + 1, "/", len(clips), flush=True)
        save()
    for name in protocol["controls"]:
        raw = (ROOT / "tmp/accent-tests" / (name + ".wav")).read_bytes()
        control = {"id": name}
        try:
            read_accent_audio(raw)
            control["appGate"] = "accepted"
        except AccentInputError as e:
            control.update(appGate="rejected", reason=str(e))
        x, _ = sf.read(ROOT / "tmp/accent-tests" / (name + ".wav"), dtype="float32")
        try:
            values, extra = infer(x)
            control.update(
                rawProbeBypassingAppGate=labels[int(np.argmax(values))],
                rawProbeUncertain=extra.get("uncertain"),
            )
        except ValueError as e:
            control["rawProbeRejection"] = str(e)
        report["controls"].append(control)
    report.update(status="complete", torchImported="torch" in sys.modules)
    assert not report["torchImported"]
    save()
    print(
        args.model,
        "complete",
        "RSS MiB",
        round(report["peakProcessRssBytes"] / 1024**2, 1),
        flush=True,
    )
except Exception as error:
    report.update(status="failed", fatalError=type(error).__name__ + ": " + str(error))
    save()
    raise
