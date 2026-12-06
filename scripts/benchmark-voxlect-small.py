"""Real, offline, no-training inference of Voxlect Small on this Mac's CPU.

Use .venv-bench-accent and the isolated published-version compatibility wheels.
Preserve failed attempts. No optimizer, GPU, base-weight download or app change.
"""

import argparse
import hashlib
import importlib.metadata
import json
import platform
import resource
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
parser = argparse.ArgumentParser()
parser.add_argument("--out", required=True, type=Path)
args = parser.parse_args()
if args.out.exists():
    parser.error("Preserve the prior attempt; choose a fresh output path")
protocol = json.loads((OUT / "protocol.json").read_text())
clips = json.loads((OUT / "audio-selection.json").read_text())
sources = json.loads((OUT / "sources.json").read_text())
labels = protocol["labelsInPublishedOrder"]
report = {
    "status": "validating-assets",
    "model": protocol["model"],
    "revision": protocol["revision"],
    "platform": platform.platform(),
    "python": platform.python_version(),
    "device": "cpu",
    "threads": 4,
    "precision": "original float32 published checkpoint",
    "trainingSteps": 0,
    "networkBlocked": True,
    "qualityGate": "Checked in the production .venv-model during corpus preparation; each exact WAV hash is reverified here. Rejections remain in denominators.",
    "timing": protocol["timing"],
    "labels": labels,
    "records": [],
    "controls": [],
    "provenance": {
        "scriptSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        "adapterSha256": hashlib.sha256(
            Path(__file__).with_name("voxlect_runtime.py").read_bytes()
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
    part = args.out.with_suffix(".part")
    part.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    )
    part.replace(args.out)


def offline(event, arguments):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network blocked throughout Voxlect inference")


save()
for item in sources["files"] + sources["sourceCode"] + sources["baseConfigurations"]:
    with (ROOT / item["path"]).open("rb") as handle:
        assert hashlib.file_digest(handle, "sha256").hexdigest() == item["sha256"]
sys.addaudithook(offline)
try:
    began = time.perf_counter()
    import numpy as np
    import soundfile as sf
    from voxlect_runtime import load_native, infer_native, torch, transformers

    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    model, info = load_native()
    report.update(
        loader=info,
        loadMs=(time.perf_counter() - began) * 1000,
        torch=torch.__version__,
        transformers=transformers.__version__,
        loralib=importlib.metadata.version("loralib"),
        numpy=np.__version__,
        checkpointBytes=(ROOT / "benchmarks/cache/voxlect-small/model.safetensors")
        .stat()
        .st_size,
    )

    def probabilities(logits):
        e = np.exp(logits.astype(np.float64) - logits.max())
        return e / e.sum()

    def fingerprint():
        digest = hashlib.sha256()
        for name, tensor in sorted(model.state_dict().items()):
            digest.update(name.encode())
            digest.update(tensor.detach().cpu().contiguous().numpy().tobytes())
        return digest.hexdigest()

    x, _ = sf.read(ROOT / "benchmarks/private/l1/english173-10s.wav", dtype="float32")
    began = time.perf_counter()
    logits, _ = infer_native(model, x)
    report["warmupMs"] = (time.perf_counter() - began) * 1000
    report["stateFingerprintAfterWarmup"] = fingerprint()
    report["status"] = "running"
    save()
    print(
        "Voxlect original CPU loaded",
        report["loadMs"],
        "ms; warmup",
        report["warmupMs"],
        flush=True,
    )
    for i, clip in enumerate(clips):
        row = {
            k: clip[k]
            for k in [
                "caseId",
                "id",
                "cohort",
                "group",
                "seconds",
                "view",
                "novelKorean",
                "expectedVoxlectLabels",
            ]
        }
        raw = (ROOT / clip["audio"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
        if "inputRejected" in clip:
            row["inputRejected"] = clip["inputRejected"]
        else:
            began = time.perf_counter()
            x, sr = sf.read(ROOT / clip["audio"], dtype="float32")
            assert sr == 16000
            logits, extra = infer_native(model, x)
            elapsed = (time.perf_counter() - began) * 1000
            values = probabilities(logits)
            order = np.argsort(-values, kind="stable")
            ranked = [labels[int(index)] for index in order]
            row.update(
                prediction=ranked[0],
                top3=ranked[:3],
                scores=values.tolist(),
                logits=logits.tolist(),
                broadFamilyMatch=ranked[0] in clip["expectedVoxlectLabels"],
                top3BroadFamilyMatch=bool(
                    set(ranked[:3]) & set(clip["expectedVoxlectLabels"])
                ),
                runtimeMs=elapsed,
                **extra,
            )
        report["records"].append(row)
        save()
        if (i + 1) % 20 == 0:
            print("Voxlect actual inputs", i + 1, "/", len(clips), flush=True)
    for name in protocol["controls"]:
        path = ROOT / "tmp/accent-tests" / (name + ".wav")
        x, sr = sf.read(path, dtype="float32")
        logits, extra = infer_native(model, x)
        p = probabilities(logits)
        report["controls"].append(
            {
                "id": name,
                "scope": "raw diagnostic bypasses app quality gate",
                "rawLabel": labels[int(np.argmax(p))],
                "scores": p.tolist(),
                **extra,
            }
        )
    x, _ = sf.read(ROOT / "tmp/accent-tests/english173-20s.wav", dtype="float32")
    try:
        infer_native(model, x)
    except ValueError as error:
        report["controls"].append(
            {"id": "real-human-20s", "modelGate": "rejected", "reason": str(error)}
        )
    else:
        raise AssertionError(
            "Do not silently accept/crop audio beyond the published 15s limit"
        )
    report["stateFingerprintAfterInference"] = fingerprint()
    assert (
        report["stateFingerprintAfterInference"]
        == report["stateFingerprintAfterWarmup"]
    )
    assert not model.training and all(p.grad is None for p in model.parameters())
    assert all(p.device.type == "cpu" for p in model.parameters())
    report.update(
        status="complete",
        allWeightsUnchangedDuringInference=True,
        allParameterDevices=["cpu"],
        noGradients=True,
    )
    save()
    print(
        "Voxlect real CPU evaluation complete; no training; RSS MiB",
        round(report["peakProcessRssBytes"] / 1024**2),
        flush=True,
    )
except Exception as error:
    report.update(
        status="failed", fatalError=type(error).__name__ + ": " + str(error)[:6000]
    )
    save()
    raise
