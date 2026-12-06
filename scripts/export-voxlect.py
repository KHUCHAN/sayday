"""Export pinned native Voxlect to ONNX; no training or new model downloads.

Run with .venv-bench-accent. The native adapter and original receipts are left
unchanged. Evaluation/selection is a separate, predeclared fidelity check.
"""

import argparse
import json
import sys
from pathlib import Path

from voxlect_runtime import load_native, infer_native, torch

import numpy as np
from onnxruntime.quantization import quantize_dynamic, QuantType

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument(
    "--out-dir", type=Path, default=ROOT / "benchmarks/runs/voxlect-onnx"
)
args = parser.parse_args()
OUT = args.out_dir
CACHE = ROOT / "benchmarks/cache/voxlect-onnx"
OUT.mkdir(parents=True, exist_ok=True)
CACHE.mkdir(exist_ok=True)
protocol = {
    "declaredBeforeExport": True,
    "trainingSteps": 0,
    "sourceRevision": "86fef94538084e67319b85c997e8a1f167df7a93",
    "variants": ["fp32", "q8-per-tensor", "q8-per-channel"],
    "quantization": "Dynamic QUInt8 MatMul/Gemm weights; no calibration/training",
    "fidelityCohort": "All 339 accepted 10/15s human views in native-attempt2.json; exact WAV hashes rechecked",
    "thresholds": {"minTop1": 0.98, "minTop3Set": 0.98, "maxSoftmaxDelta": 0.03},
    "selection": "Smallest passing model; FP32 fallback. No task-accuracy tuning.",
    "longInput": "10–15s one window; >15–30s first/last15s, mean logits, quality gate per window, no silent truncation",
}
target = OUT / "conversion-protocol.json"
assert not target.exists(), "Preserve prior conversion; do not overwrite protocol"
target.write_text(json.dumps(protocol, indent=2) + "\n")
torch.set_num_threads(4)
torch.set_num_interop_threads(1)
model, info = load_native()
infer_native(model, np.zeros(160000, np.float32))  # native positional alias setup


class ExportModel(torch.nn.Module):
    def __init__(self, original):
        super().__init__()
        self.encoder = original.backbone_model.encoder
        self.convs = original.model_seq
        self.head = original.out_layer

    def forward(self, input_features, valid_frames):
        h = self.encoder(input_features, output_hidden_states=False).last_hidden_state
        h = self.convs(h.transpose(1, 2)).transpose(1, 2)
        mask = (torch.arange(750, device=h.device)[None] < valid_frames[:, None]).to(
            h.dtype
        )
        pooled = (h * mask[:, :, None]).sum(dim=1) / valid_frames[:, None].to(h.dtype)
        return self.head(pooled)


wrapper = ExportModel(model).eval()
frontend = model.feature_extractor
np.savez(
    CACHE / "frontend.npz",
    window=torch.hann_window(400).numpy(),
    mel=np.asarray(frontend.mel_filters, np.float32),
)
with torch.inference_mode():
    torch.onnx.export(
        wrapper,
        (torch.zeros(1, 80, 1500), torch.tensor([500], dtype=torch.int64)),
        str(CACHE / "fp32.onnx"),
        input_names=["input_features", "valid_frames"],
        output_names=["logits"],
        opset_version=17,
        dynamo=False,
    )
for name, per_channel in [("q8-per-tensor", False), ("q8-per-channel", True)]:
    quantize_dynamic(
        str(CACHE / "fp32.onnx"),
        str(CACHE / f"{name}.onnx"),
        per_channel=per_channel,
        weight_type=QuantType.QUInt8,
        op_types_to_quantize=["MatMul", "Gemm"],
    )
(OUT / "export.json").write_text(
    json.dumps(
        {
            "loader": info,
            "trainingSteps": 0,
            "files": {p.name: p.stat().st_size for p in CACHE.iterdir()},
        },
        indent=2,
    )
    + "\n"
)
print("Exported FP32 and two Q8 variants; run fidelity validation before use.")
