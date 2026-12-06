"""Attributed real-speaker test fixtures. No archive audio is committed or bundled."""

import hashlib
import json
import math
import subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tmp/accent-tests"
OUT.mkdir(parents=True, exist_ok=True)
for source in json.loads((ROOT / "tests/fixtures/accent-sources.json").read_text()):
    cached = ROOT / "benchmarks/private/american-accent/flac" / f"{source['id']}.flac"
    path = cached if cached.exists() else OUT / f"{source['id']}.flac"
    if not path.exists():
        subprocess.run(
            [
                "/usr/bin/curl",
                "--fail",
                "--location",
                "--retry",
                "3",
                source["url"],
                "--output",
                str(path),
            ],
            check=True,
        )
    assert hashlib.sha256(path.read_bytes()).hexdigest() == source["sha256"], (
        "Audio source checksum mismatch"
    )
    x, rate = sf.read(path, dtype="float32", always_2d=True)
    x = x.mean(1)
    if rate != 16000:
        g = math.gcd(rate, 16000)
        x = resample_poly(x, 16000 // g, rate // g).astype("float32")
    sf.write(OUT / f"{source['id']}.wav", x[:160000], 16000, subtype="PCM_16")
    if len(x) >= 240000:
        sf.write(OUT / f"{source['id']}-15s.wav", x[:240000], 16000, subtype="PCM_16")
    if len(x) >= 320000:
        sf.write(OUT / f"{source['id']}-20s.wav", x[:320000], 16000, subtype="PCM_16")
    if source["expectedLabel"] == "us":
        sf.write(OUT / "short.wav", x[:48000], 16000, subtype="PCM_16")
        # Same-speaker repetition checks the 30s runtime boundary, not accuracy
        # on a new human or a naturally occurring 30s recording.
        repeated = np.tile(x, 2)[:480000]
        sf.write(OUT / "english173-repeated-30s.wav", repeated, 16000, subtype="PCM_16")
        for name, tail in [
            ("silence", np.zeros(240000, np.float32)),
            ("noise", np.random.default_rng(20261205).normal(0, 0.02, 240000)),
        ]:
            sf.write(
                OUT / f"partial-{name}.wav",
                np.concatenate([x[:240000], tail]),
                16000,
                subtype="PCM_16",
            )
sf.write(OUT / "silence.wav", np.zeros(192000), 16000, subtype="PCM_16")
sf.write(
    OUT / "noise.wav",
    np.random.default_rng(20261205).normal(0, 0.02, 192000),
    16000,
    subtype="PCM_16",
)
sf.write(
    OUT / "clipped.wav",
    np.sign(np.sin(2 * np.pi * 220 * np.arange(192000) / 16000)) * 0.9999,
    16000,
    subtype="PCM_16",
)
print("Prepared attributed US, UK, Korean-L1 fixtures and invalid-input controls")
