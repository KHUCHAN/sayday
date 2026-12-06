"""Bundle only the selected fidelity-checked Voxlect conversion and its terms."""

import argparse
import gzip
import hashlib
import io
import json
import shutil
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument(
    "--proof",
    type=Path,
    default=ROOT / "benchmarks/voxlect-integration-2026-12-05/conversion.json",
)
args = parser.parse_args()
proof_path = args.proof.resolve()
proof = json.loads(proof_path.read_text())
assert proof["passed"] and proof["variants"][proof["selected"]]["passed"]
cache = ROOT / "benchmarks/cache/voxlect-onnx"
source = ROOT / "benchmarks/cache/voxlect-small"
folder = ROOT / "model-cache/voxlect"
folder.mkdir(exist_ok=True)
labels = [
    "east_asia",
    "english",
    "germanic",
    "irish",
    "north_america",
    "northern_irish",
    "oceania",
    "other",
    "romance",
    "scottish",
    "semitic",
    "slavic",
    "south_african",
    "southeast_asia",
    "south_asia",
    "welsh",
]
raw_labels = json.loads(
    (ROOT / "benchmarks/voxlect-small-2026-12-05/protocol.json").read_text()
)["labelsInPublishedOrder"]
selected = cache / f"{proof['selected']}.onnx"
with selected.open("rb") as handle:
    assert (
        hashlib.file_digest(handle, "sha256").hexdigest()
        == proof["variants"][proof["selected"]]["sha256"]
    ), "Revalidate the current export; its bytes differ from the proof"
shutil.copyfile(selected, folder / "model.onnx")
shutil.copyfile(cache / "frontend.npz", folder / "frontend.npz")
(folder / "labels.json").write_text(json.dumps(labels, indent=2) + "\n")
licenses = ROOT / "model/licenses"
for src, name in [
    (source / "upstream/LICENSE", "Voxlect-SOURCE-LICENSE.txt"),
    (source / "README.md", "Voxlect-MODEL-CARD.md"),
    (
        ROOT / "benchmarks/vendor/voxlect-compat/transformers-4.46.3.dist-info/LICENSE",
        "Transformers-LICENSE.txt",
    ),
]:
    shutil.copyfile(src, licenses / name)
notice = """Voxlect Small — attributed modified inference distribution

Original: Tiantian Feng et al., Voxlect (2025), arXiv:2508.01691.
https://huggingface.co/tiantiaf/voxlect-english-dialect-whisper-small
Weight revision: 86fef94538084e67319b85c997e8a1f167df7a93
Source: https://github.com/tiantiaf0627/voxlect
Source commit: 271ae21e8d54947941874a172d32ed2ea2ebf479

The model card designates OpenRAIL, prohibits commercial use and identifies
surveillance, privacy-invasive, clinical and diagnostic uses as out of scope.
Keep the complete original model card and Responsible AI Source Code License
1.1 with this distribution. App MIT does not relicense these weights or code.
This free app is for voluntary personal, noncommercial learning.

Sayday modifications: CPU-only offline encoder construction; existing trained
LoRA folded into weights; ONNX encoder/head export; NumPy Whisper log-mel
frontend; real-frame mean pooling; input-quality gates; 16 stable UI label keys;
10–30s support via one 10–15s or first/last15s windows with mean logits.
No training, optimizer, added fine-tuning or new base-weight download.
The exact export, numerical equivalence checks and hashes are in the repository.

Whisper is by OpenAI, MIT (Whisper-LICENSE.txt). The frontend formula follows
Hugging Face Transformers 4.46.3, Apache 2.0 (Transformers-LICENSE.txt).
Neither Torch nor Transformers is needed in the installed app.

Labels are broad acoustic accent families. North America includes US/Canada;
East Asia does not distinguish Korean/Mandarin/Japanese. Other is a learned
category, not a reliable unknown detector. Scores are not nationality probability.
"""
(licenses / "Voxlect-MODIFICATIONS.txt").write_text(notice)
names = [
    "model.onnx",
    "frontend.npz",
    "labels.json",
    "Voxlect-SOURCE-LICENSE.txt",
    "Voxlect-MODEL-CARD.md",
    "Voxlect-MODIFICATIONS.txt",
    "Whisper-LICENSE.txt",
    "Transformers-LICENSE.txt",
]
for name in names[3:]:
    shutil.copyfile(licenses / name, folder / name)
manifest = {
    "version": "voxlect-small-onnx-v1",
    "engine": "Voxlect Whisper Small, CPU ONNX",
    "source": "tiantiaf/voxlect-english-dialect-whisper-small",
    "revision": "86fef94538084e67319b85c997e8a1f167df7a93",
    "sourceCodeCommit": "271ae21e8d54947941874a172d32ed2ea2ebf479",
    "originalWeightSha256": "d3d72b4c9aed0e077a6598fece0102a1ef635ec61191ee175c739ffaaba28731",
    "license": "OpenRAIL per model card; noncommercial only; Responsible AI Source Code License 1.1 for upstream code",
    "precision": proof["selected"],
    "device": "cpu",
    "threads": 4,
    "trainingSteps": 0,
    "labels": labels,
    "publishedLabels": raw_labels,
    "input": {
        "sampleRate": 16000,
        "channels": 1,
        "appSeconds": [10, 30],
        "windowSeconds": [10, 15],
        "aggregation": "mean logits over first/last15s; segment quality gate",
    },
    "fidelity": {
        "views": 339,
        "report": str(proof_path.relative_to(ROOT)),
        "sha256": hashlib.sha256(proof_path.read_bytes()).hexdigest(),
    },
    "files": {
        name: hashlib.sha256((folder / name).read_bytes()).hexdigest() for name in names
    },
}
destination = ROOT / "release/voxlect-small-onnx-v1.tar.gz"
destination.parent.mkdir(exist_ok=True)
with (
    destination.open("wb") as stream,
    gzip.GzipFile(filename="", mode="wb", fileobj=stream, mtime=0) as zipped,
    tarfile.open(fileobj=zipped, mode="w") as archive,
):
    for name in sorted(names):
        data = (folder / name).read_bytes()
        info = tarfile.TarInfo(name)
        info.size, info.mtime, info.mode = len(data), 0, 0o644
        archive.addfile(info, io.BytesIO(data))
manifest["archive"] = {
    "url": "https://github.com/KHUCHAN/sayday/releases/download/models-voxlect-v1/"
    + destination.name,
    "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    "bytes": destination.stat().st_size,
}
(ROOT / "model/voxlect-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps(manifest["archive"], indent=2))
