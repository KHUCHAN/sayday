"""Download pinned small TTS comparison assets; not an application dependency."""

import concurrent.futures
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/tts-2026-12-05"
OUT.mkdir(exist_ok=True)
sources = {
    "kitten-nano": (
        "KittenML/kitten-tts-2-nano",
        "0843ae614780b04e4260c91b601e374c4b81250d",
        [
            "config.json",
            "vocab.json",
            "kitten_tts_2_nano_en.onnx",
            "voices_en.npz",
            "g2p/cmu_misaki_us.json",
            "g2p/g2p_bart_en_us/config.json",
            "g2p/g2p_bart_en_us/generation_config.json",
            "g2p/g2p_bart_en_us/model.safetensors",
            "README.md",
        ],
    ),
    "kitten-pico": (
        "KittenML/kitten-tts-2-pico",
        "a5632deac7d92f6178db814d933eba746a97f2dc",
        [
            "config.json",
            "vocab.json",
            "kitten_tts_2_pico_en.onnx",
            "voices_en.npz",
            "README.md",
        ],
    ),
    "kokoro": (
        "onnx-community/Kokoro-82M-v1.0-ONNX",
        "1939ad2a8e416c0acfeecc08a694d14ef25f2231",
        [
            "config.json",
            "tokenizer.json",
            "onnx/model_quantized.onnx",
            "voices/af_heart.bin",
            "voices/am_fenrir.bin",
            "README.md",
        ],
    ),
    "supertonic": (
        "Supertone/supertonic-3",
        "3cadd1ee6394adea1bd021217a0e650ede09a323",
        [
            "LICENSE",
            "README.md",
            "onnx/duration_predictor.onnx",
            "onnx/text_encoder.onnx",
            "onnx/tts.json",
            "onnx/unicode_indexer.json",
            "onnx/vector_estimator.onnx",
            "onnx/vocoder.onnx",
            "voice_styles/F1.json",
        ],
    ),
}


def download(task):
    name, repo, revision, filename = task
    path = ROOT / "benchmarks/cache/tts" / name / filename
    path.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://huggingface.co/{repo}/resolve/{revision}/{filename}"
    if not path.exists():
        temporary = path.with_name(path.name + ".part")
        subprocess.run(
            ["/usr/bin/curl", "-fsSL", "--retry", "3", url, "-o", str(temporary)],
            check=True,
        )
        temporary.replace(path)
    return {
        "model": name,
        "file": filename,
        "url": url,
        "bytes": path.stat().st_size,
        "sha256": hashlib.file_digest(path.open("rb"), "sha256").hexdigest(),
    }


tasks = [
    (name, repo, revision, file)
    for name, (repo, revision, files) in sources.items()
    for file in files
]
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    results = list(pool.map(download, tasks))
(OUT / "assets.json").write_text(
    json.dumps(
        {
            "sourceRevisions": {
                name: revision for name, (_, revision, _) in sources.items()
            },
            "files": results,
        },
        indent=2,
    )
    + "\n"
)
print("Prepared", len(results), "pinned TTS files")
