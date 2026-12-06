"""Export the pinned MIT checkpoint; verify all 270 stored original outputs."""

import hashlib
import importlib.util
import json
import sys
from pathlib import Path
import numpy as np
import torch
from hyperpyyaml import load_hyperpyyaml
from speechbrain.inference.classifiers import EncoderClassifier
from speechbrain.utils.fetching import LocalStrategy

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "model"))
from accent import AccentModel

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
source = ROOT / "benchmarks/cache/commonaccent-ecapa"
provenance = json.loads((source / "provenance.json").read_text())
assert provenance["revision"] == "14bebf44b7e7a34204d0acc2c897935945fb5c51"
for name, digest in provenance["sha256"].items():
    assert (
        hashlib.file_digest((source / name).open("rb"), "sha256").hexdigest() == digest
    )
h = load_hyperpyyaml(
    (source / "hyperparams.yaml").read_text(), {"pretrained_path": str(source)}
)
h["pretrainer"].collect_files(
    default_source=str(source), local_strategy=LocalStrategy.COPY
)
h["pretrainer"].load_collected()
model = EncoderClassifier(modules=h["modules"], hparams=h, run_opts={"device": "cpu"})
folder = ROOT / "model-cache/accent"
folder.mkdir(exist_ok=True)
labels = [model.hparams.label_encoder.ind2lab[i] for i in range(16)]
(folder / "labels.json").write_text(json.dumps(labels, indent=2) + "\n")
features = model.mods.compute_features
bank = features.compute_fbanks
central = bank.f_central.repeat(bank.all_freqs_mat.shape[1], 1).T
band = bank.band.repeat(bank.all_freqs_mat.shape[1], 1).T
matrix = bank._create_fbank_matrix(central, band).detach().cpu().numpy()
np.savez(
    folder / "frontend.npz",
    window=features.compute_STFT.window.cpu().numpy(),
    mel=matrix,
)


class Portable(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = model.mods.embedding_model
        self.classifier = model.mods.classifier

    def forward(self, features):
        hidden = self.embedding(features, torch.ones(1, device=features.device))
        return self.classifier(hidden).squeeze(1)


wrapper = Portable().eval()
with torch.inference_mode():
    torch.onnx.export(
        wrapper,
        torch.zeros(1, 1001, 80),
        str(folder / "model.onnx"),
        input_names=["features"],
        output_names=["scores"],
        dynamic_axes={"features": {1: "frames"}},
        opset_version=17,
        dynamo=False,
    )
manifest = {
    "version": "commonaccent-ecapa-onnx-v1",
    "source": provenance,
    "license": "MIT",
    "labels": labels,
    "sampleRate": 16000,
    "minSeconds": 10,
    "maxSeconds": 30,
    "scoreMeaning": "Uncalibrated cosine ranking over supported accent families; not nationality or probability.",
    "files": {
        name: hashlib.file_digest((folder / name).open("rb"), "sha256").hexdigest()
        for name in ["model.onnx", "frontend.npz", "labels.json"]
    },
}
portable = AccentModel(folder, manifest)
spec = importlib.util.spec_from_file_location(
    "accent_check", ROOT / "scripts/check-american-accent.py"
)
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)
out = ROOT / "benchmarks/model-selection-2026-12-05"
selection = json.loads(
    (ROOT / "benchmarks/american-accent-2026-12-05/selection.json").read_text()
)["records"]
prefixes = {
    r["id"]: r
    for r in json.loads(
        (ROOT / "benchmarks/american-accent-2026-12-05/prefixes.json").read_text()
    )["records"]
}
original = {
    r["id"]: r
    for r in json.loads(
        (ROOT / "benchmarks/american-accent-2026-12-05/commonaccent.json").read_text()
    )["records"]
}
records = []
maximum = 0.0
matches = 0
for i, row in enumerate(selection):
    wave = shared.waveform(ROOT / row["audio"])
    for view, x in [
        ("full", wave),
        ("first10", wave[:160000]),
        ("prefix", shared.waveform(ROOT / prefixes[row["id"]]["audio"])),
    ]:
        values = portable.scores(x)
        expected = np.array(
            [
                original[row["id"]]["views"][view]["classScores"][label]
                for label in labels
            ]
        )
        delta = float(np.max(np.abs(values - expected)))
        maximum = max(maximum, delta)
        top = labels[int(np.argmax(values))]
        same = top == original[row["id"]]["views"][view]["topLabel"]
        matches += int(same)
        records.append(
            {
                "id": row["id"],
                "view": view,
                "maxAbsoluteCosineDifference": delta,
                "sameTopLabel": same,
            }
        )
        assert delta < 1e-4, (row["id"], view, delta)
        assert same, (row["id"], view, top)
    if (i + 1) % 10 == 0:
        print(i + 1, "/", len(selection), "max difference", maximum, flush=True)
verification = {
    "passed": True,
    "speakers": 90,
    "views": 270,
    "matchingTopLabels": matches,
    "maximumAbsoluteCosineDifference": maximum,
    "tolerance": 1e-4,
    "records": records,
}
(out / "onnx-equivalence.json").write_text(json.dumps(verification, indent=2) + "\n")
(folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
(ROOT / "model/accent-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps({k: v for k, v in verification.items() if k != "records"}, indent=2))
