"""Actual audio/VAD/encoder inputs for an independent published-JS math check.

Private waveforms/vectors remain in tmp; only numeric check results enter Git.
Run after CPU timing runs, in .venv-model.
"""

import hashlib
import json
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from light_accent_runtime import ROOT, WavLMKNN, loudness, timestamps

worker = ROOT / "benchmarks/cache/light-accent-review/alfstg-worker.js"
expected_worker_sha = "689a3fb5d003b4b8988faf62bcfe530e38c2c1bb93f1a18e1eb27e4eb8969bc9"
if not worker.exists():
    with urllib.request.urlopen(
        "https://alfonsosantiago.me/accentID/accent-id-worker.js", timeout=40
    ) as response:
        source = response.read()
    assert hashlib.sha256(source).hexdigest() == expected_worker_sha, (
        "Published worker changed; inspect before updating the reference"
    )
    worker.parent.mkdir(parents=True, exist_ok=True)
    worker.write_bytes(source)
assert hashlib.sha256(worker.read_bytes()).hexdigest() == expected_worker_sha
model = WavLMKNN(exclude=())
cases = []
for name in ["english173", "korean61", "so-0024"]:
    path = ROOT / "benchmarks/private/l1" / (name + "-10s.wav")
    x, sr = sf.read(path, dtype="float32")
    assert sr == 16000
    norm = loudness(x, model.db["front_end"])
    speech, bounds, info = model.prepare(x)
    p, details, vectors = model.predict_prepared(speech, bounds)
    # Re-run the local Silero model so JS timestamps see the exact real probabilities.
    state = np.zeros((2, 1, 128), dtype=np.float32)
    context = np.zeros(64, dtype=np.float32)
    probs = []
    for start in range(0, len(norm), 512):
        chunk = np.zeros(576, dtype=np.float32)
        chunk[:64] = context
        part = norm[start : start + 512]
        chunk[64 : 64 + len(part)] = part
        out, state = model.vad.run(
            None,
            {
                "input": chunk[None],
                "state": state,
                "sr": np.array(16000, dtype=np.int64),
            },
        )
        probs.append(float(out[0, 0]))
        context = chunk[-64:]
    assert timestamps(probs, len(x), model.db["front_end"]["vad"]) == info["segments"]
    cases.append(
        {
            "id": name,
            "x": x.tolist(),
            "normalized": norm.tolist(),
            "vadProbabilities": probs,
            "segments": info["segments"],
            "speechSamples": len(speech),
            "bounds": bounds,
            "vectors": vectors.tolist(),
            "l1Probabilities": p.tolist(),
            "details": details,
        }
    )
data = {
    "workerPath": str(worker),
    "workerSha256": hashlib.sha256(worker.read_bytes()).hexdigest(),
    "databasePath": str(
        ROOT / "benchmarks/cache/light-accent-models/wavlm6-knn/refdb.json"
    ),
    "referencesPath": str(
        ROOT / "benchmarks/cache/light-accent-models/wavlm6-knn/refdb.bin"
    ),
    "cases": cases,
}
path = ROOT / "tmp/light-accent-parity-input.json"
path.write_text(json.dumps(data) + "\n")
print("Prepared real US/Korean/Mandarin parity inputs; raw media stays private.")
