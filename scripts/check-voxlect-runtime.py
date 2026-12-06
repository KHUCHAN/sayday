"""Audit actual input tensors, offline guard and preserved original weights.

Use .venv-bench-accent. Tests the pinned source's real CPU forward, not a mock.
No export/quantization, optimizer or additional base model is used.
"""

import hashlib
import json
import socket
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
sources = json.loads((OUT / "sources.json").read_text())
for item in sources["files"] + sources["sourceCode"] + sources["baseConfigurations"]:
    with (ROOT / item["path"]).open("rb") as handle:
        assert hashlib.file_digest(handle, "sha256").hexdigest() == item["sha256"]


def offline(event, arguments):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network forbidden in Voxlect runtime audit")


sys.addaudithook(offline)
blocked = []
for name in ["dns", "tcp"]:
    try:
        if name == "dns":
            socket.getaddrinfo("example.invalid", 443)
        else:
            with socket.socket() as sock:
                sock.connect(("127.0.0.1", 9))
    except RuntimeError as error:
        assert str(error) == "Network forbidden in Voxlect runtime audit"
        blocked.append(name)
assert blocked == ["dns", "tcp"]
import numpy as np
import soundfile as sf
from voxlect_runtime import infer_native, load_native, torch, transformers

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
model, info = load_native()
observed = []


def input_hook(module, args, kwargs):
    value = args[0] if args else kwargs["input_features"]
    assert list(value.shape) == [1, 80, 1500] and value.device.type == "cpu"
    assert value.dtype == torch.float32 and torch.isfinite(value).all()
    observed.append(
        {
            "shape": list(value.shape),
            "device": str(value.device),
            "dtype": str(value.dtype),
            "sha256": hashlib.sha256(value.detach().numpy().tobytes()).hexdigest(),
        }
    )


handle = model.backbone_model.encoder.register_forward_pre_hook(
    input_hook, with_kwargs=True
)
checks = []
logits_by_audio = []
for name in ["english173", "english460", "korean61", "so-0024"]:
    path = ROOT / "benchmarks/private/l1" / (name + "-10s.wav")
    x, rate = sf.read(path, dtype="float32")
    assert rate == 16000
    logits, details = infer_native(model, x)
    logits_by_audio.append(logits)
    checks.append(
        {
            "id": name,
            "input": observed[-1],
            "finiteLogits": bool(np.isfinite(logits).all()),
            **details,
        }
    )
assert len({row["input"]["sha256"] for row in checks}) == 4
assert all(np.max(np.abs(logits_by_audio[0] - v)) > 1e-4 for v in logits_by_audio[1:])
x, _ = sf.read(
    ROOT / "benchmarks/private/voxlect-small/english173-15s.wav", dtype="float32"
)
infer_native(model, x)
checks.append(
    {"id": "english173-15s", "input": observed[-1], "publishedMaximumLengthWorks": True}
)
handle.remove()
receipt = json.loads((OUT / "native-attempt2.json").read_text())
assert receipt["status"] == "complete" and len(receipt["records"]) == 341
assert (
    receipt["stateFingerprintAfterWarmup"] == receipt["stateFingerprintAfterInference"]
)
assert receipt["allWeightsUnchangedDuringInference"] and receipt["noGradients"]
assert (
    receipt["provenance"]["scriptSha256"]
    == hashlib.sha256(
        (ROOT / "scripts/benchmark-voxlect-small.py").read_bytes()
    ).hexdigest()
)
assert (
    receipt["provenance"]["adapterSha256"]
    == hashlib.sha256((ROOT / "scripts/voxlect_runtime.py").read_bytes()).hexdigest()
)
assert (
    receipt["provenance"]["protocolSha256"]
    == hashlib.sha256((OUT / "protocol.json").read_bytes()).hexdigest()
)
assert (
    receipt["provenance"]["audioSelectionSha256"]
    == hashlib.sha256((OUT / "audio-selection.json").read_bytes()).hexdigest()
)
assert (
    all(p.grad is None and p.device.type == "cpu" for p in model.parameters())
    and not model.training
)
assert not (ROOT / "benchmarks/cache/bigtech-models").exists()
report = {
    "status": "passed",
    "networkProbesBlocked": blocked,
    "actualFeatureTensorChecks": checks,
    "audioDependentFeaturesAndLogits": True,
    "strictCheckpointLoad": info,
    "all341ReceiptAndCodeHashesVerified": True,
    "noTrainingStateChange": True,
    "publishedCheckpointSha256": sources["files"][-1]["sha256"],
    "largeCancelledModelsStillAbsent": True,
    "additionalBaseWeightsDownloaded": False,
    "environment": {
        "torch": torch.__version__,
        "transformers": transformers.__version__,
        "precision": "float32",
        "device": "cpu",
    },
}
(OUT / "runtime-audit.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))
