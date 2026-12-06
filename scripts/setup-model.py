"""Prepare a pinned, checksum-verified local model. Network is build-time only."""

from pathlib import Path
import hashlib
import json
import os
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
os.environ["PRONUNCIADA_CACHE"] = str(ROOT / "model-cache")
os.environ["PRONUNCIADA_NATIVENESS"] = "0"
from pronunciada.acoustic import OWN_FILES

url, expected = OWN_FILES[("zipa-small-crctc-500k", "model.q4.onnx")]
path = ROOT / "model-cache/models/zipa-small-crctc-500k/model.q4.onnx"
union = path.with_name("model.q4.emb-enc0-enc1-enc2-enc3-enc4-enc5-final.onnx")
if not path.exists() and not list(path.parent.glob("model.q4.emb*.onnx")):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "/usr/bin/curl",
            "--fail",
            "--location",
            "--retry",
            "3",
            url,
            "--output",
            str(path) + ".part",
        ],
        check=True,
    )
    digest = hashlib.sha256(Path(str(path) + ".part").read_bytes()).hexdigest()
    if digest != expected:
        raise RuntimeError("Model checksum mismatch")
    Path(str(path) + ".part").replace(path)
tokens = path.parent / "tokens.txt"
if not tokens.exists():
    subprocess.run(
        [
            "/usr/bin/curl",
            "--fail",
            "--location",
            "--retry",
            "3",
            "https://huggingface.co/anyspeech/zipa-small-crctc-500k/resolve/main/tokens.txt",
            "--output",
            str(tokens),
        ],
        check=True,
    )
from pronunciada import Scorer, __version__

start = time.perf_counter()
scorer = Scorer("en", threads=4)
load_seconds = round(time.perf_counter() - start, 3)
manifest = {
    "engine": "Pronunciada",
    "engineVersion": __version__,
    "backbone": "ZIPA small q4",
    "sourceUrl": url,
    "downloadSha256": expected,
    "device": "cpu",
    "threads": 4,
    "nativenessAdjustment": False,
}
(ROOT / "model/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps({**manifest, "loadSeconds": load_seconds}, indent=2))
subprocess.run(
    [os.sys.executable, str(ROOT / "scripts/setup-accent-model.py")], check=True
)
subprocess.run(
    [os.sys.executable, str(ROOT / "scripts/setup-accent-model.py"), "--tts"],
    check=True,
)
subprocess.run(
    [os.sys.executable, str(ROOT / "scripts/setup-accent-model.py"), "--l1"],
    check=True,
)
