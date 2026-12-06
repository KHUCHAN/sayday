"""Original -> FP32/Q8 checks on all 90 frozen real SAA recordings.

Use the existing .venv-bench-e16 (Torch/Transformers/ONNX). CPU, four threads.
No dependencies are installed. Quantization is accepted only by the frozen
fidelity limits, independently of whether the labels match the test metadata.
"""

import argparse
import gc
import hashlib
import json
import os
import sys
import time
from pathlib import Path

os.environ.update(
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    TOKENIZERS_PARALLELISM="false",
)
import numpy as np
import onnx
import soundfile as sf
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoFeatureExtractor, AutoModelForAudioClassification
from light_accent_runtime import CACHE, ROOT, WavLMKNN, session, softmax

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
parser = argparse.ArgumentParser()
parser.add_argument(
    "--model",
    choices=["wavlm6-knn", "distil-regional", "wav2vec-regional"],
    required=True,
)
args = parser.parse_args()
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
target = OUT / (args.model + "-fidelity.json")
if target.exists():
    parser.error(
        "Preserve the completed fidelity receipt; choose a new attempt explicitly"
    )
protocol = json.loads((OUT / "protocol.json").read_text())
source = json.loads((OUT / "sources.json").read_text())["models"][args.model]
folder = CACHE / args.model
for f in source["files"]:
    with (folder / f["rfilename"]).open("rb") as handle:
        assert hashlib.file_digest(handle, "sha256").hexdigest() == f["verifiedSha256"]


def offline(event, arguments):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network blocked during model conversion and inference")


sys.addaudithook(offline)
clips = [
    c
    for c in json.loads((OUT / "audio-selection.json").read_text())
    if c["cohort"] == "SAA90" and c["seconds"] == 10
]
assert len(clips) == 90
excluded = [c["id"] for c in clips]
fp32 = folder / (
    "wavlm_l6_pooled.onnx" if args.model == "wavlm6-knn" else "encoder-fp32.onnx"
)
q8 = folder / "encoder-q8.onnx"
wrapper = None
if args.model != "wavlm6-knn":
    fe = AutoFeatureExtractor.from_pretrained(folder, local_files_only=True)
    model = (
        AutoModelForAudioClassification.from_pretrained(
            folder,
            local_files_only=True,
            trust_remote_code=False,
            attn_implementation="eager",
        )
        .cpu()
        .eval()
    )
    assert not any(p.device.type != "cpu" for p in model.parameters())
    use_mask = fe.return_attention_mask

    class Export(torch.nn.Module):
        def __init__(self, inner):
            super().__init__()
            self.inner = inner

        def forward(self, input_values):
            mask = torch.ones_like(input_values, dtype=torch.long) if use_mask else None
            return self.inner(input_values, attention_mask=mask).logits

    wrapper = Export(model).eval()
    first, sr = sf.read(ROOT / clips[0]["audio"], dtype="float32")
    sample = fe(first, sampling_rate=sr, return_tensors="pt").input_values
    with torch.inference_mode():
        torch.onnx.export(
            wrapper,
            (sample,),
            str(fp32),
            input_names=["input_values"],
            output_names=["logits"],
            dynamic_axes={"input_values": {1: "samples"}},
            opset_version=17,
            dynamo=False,
            external_data=False,
        )
onnx.checker.check_model(str(fp32))
quantize_dynamic(
    str(fp32),
    str(q8),
    weight_type=QuantType.QUInt8,
    op_types_to_quantize=["MatMul", "Gemm"],
)
if args.model == "wavlm6-knn":
    original = WavLMKNN("fp32", excluded)
    quantized = WavLMKNN("q8", excluded)
else:
    original, quantized = session(fp32), session(q8)
records = []
for i, clip in enumerate(clips):
    raw = (ROOT / clip["audio"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
    x, sr = sf.read(ROOT / clip["audio"], dtype="float32")
    if args.model == "wavlm6-knn":
        speech, bounds, _ = original.prepare(x)
        p, _, va = original.predict_prepared(speech, bounds)
        z, _, vb = quantized.predict_prepared(speech, bounds)
        native = p
        extra = {"maxEmbeddingDelta": float(np.max(np.abs(va - vb)))}
    else:
        values = fe(x, sampling_rate=sr, return_tensors="np").input_values
        with torch.inference_mode():
            native = softmax(wrapper(torch.from_numpy(values)).numpy()[0])
        p = softmax(original.run(None, {"input_values": values})[0][0])
        z = softmax(quantized.run(None, {"input_values": values})[0][0])
        extra = {}
    records.append(
        {
            "id": clip["id"],
            "original": native.tolist(),
            "fp32": p.tolist(),
            "q8": z.tolist(),
            **extra,
        }
    )
    if (i + 1) % 15 == 0:
        print(args.model, "real-audio fidelity", i + 1, "/ 90", flush=True)
metrics = {}
for variant in ["fp32", "q8"]:
    metrics[variant] = {
        "top1Agreement": sum(
            np.argmax(r["original"]) == np.argmax(r[variant]) for r in records
        )
        / len(records),
        "top3SetAgreement": sum(
            set(np.argsort(-np.array(r["original"]))[:3])
            == set(np.argsort(-np.array(r[variant]))[:3])
            for r in records
        )
        / len(records),
        "maxSoftmaxDelta": max(
            float(np.max(np.abs(np.array(r["original"]) - r[variant]))) for r in records
        ),
    }
limits = protocol["quantization"]


def eligible(m):
    return (
        m["top1Agreement"] >= limits["minimumTop1Agreement"]
        and m["top3SetAgreement"] >= limits["minimumTop3SetAgreement"]
        and m["maxSoftmaxDelta"] <= limits["maximumSoftmaxDelta"]
    )


assert eligible(metrics["fp32"]), "FP32 export does not preserve source predictions"
selected = "q8" if eligible(metrics["q8"]) else "fp32"
report = {
    "model": args.model,
    "status": "complete",
    "sourceRevision": source["revision"],
    "comparison": "Published original ONNX classifier with excluded references"
    if args.model == "wavlm6-knn"
    else "Original float32 Transformers classifier",
    "networkBlocked": True,
    "device": "cpu",
    "threads": 4,
    "records": records,
    "metrics": metrics,
    "selectedVariant": selected,
    "files": {
        variant: {
            "path": str(p.relative_to(ROOT)),
            "bytes": p.stat().st_size,
            "sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
        }
        for variant, p in [("fp32", fp32), ("q8", q8)]
    },
}
target.write_text(json.dumps(report, indent=2) + "\n")
print(args.model, "selected", selected, metrics, flush=True)
