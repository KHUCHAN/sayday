"""Actual stdio TTS on both voices, all example texts, slow speed and recovery."""

import argparse
import base64
import hashlib
import io
import json
import os
import subprocess
import sys
from pathlib import Path
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--runtime")
parser.add_argument("--output-dir", type=Path)
args = parser.parse_args()
texts = json.loads((ROOT / "benchmarks/tts-2026-12-05/protocol.json").read_text())[
    "texts"
]
requests = []
descriptions = []
for voice in ["heart", "serena"]:
    for i, text in enumerate(texts + [texts[0]]):
        requests.append(
            {
                "id": len(requests) + 1,
                "kind": "tts",
                "voice": voice,
                "text": text,
                "speed": 0.72 if i == len(texts) else 1,
            }
        )
        descriptions.append((voice, i, False))
for voice, text in [("invalid", texts[0]), ("heart", "한국어"), ("serena", "!")]:
    requests.append(
        {
            "id": len(requests) + 1,
            "kind": "tts",
            "voice": voice,
            "text": text,
            "speed": 1,
        }
    )
    descriptions.append((voice, -1, True))
requests.append(
    {
        "id": len(requests) + 1,
        "kind": "tts",
        "voice": "heart",
        "text": texts[0],
        "speed": 1,
    }
)
descriptions.append(("heart", 24, False))
command = (
    [args.runtime] if args.runtime else [sys.executable, str(ROOT / "model/worker.py")]
)
env = {
    **os.environ,
    "PRONUNCIADA_CACHE": str(ROOT / "model-cache"),
    "PRONUNCIADA_NATIVENESS": "0",
    "SAYDAY_WORKER_ROLE": "voice",
}
process = subprocess.run(
    command,
    input="".join(json.dumps(r) + "\n" for r in requests),
    text=True,
    capture_output=True,
    env=env,
    timeout=120,
)
assert process.returncode == 0, process.stderr[-2500:]
messages = []
for line in process.stdout.splitlines():
    try:
        messages.append(json.loads(line))
    except json.JSONDecodeError:
        pass
assert messages[0]["ready"]
assert messages[0]["role"] == "voice"
messages = {m["id"]: m for m in messages if "id" in m}
assert len(messages) == len(requests)
groups = {voice: [] for voice in ["heart", "serena"]}
failures = []
mode = "frozen" if args.runtime else "source"
for request, (voice, index, reject) in zip(requests, descriptions):
    result = messages[request["id"]]
    if reject:
        assert "error" in result and "result" not in result, result
        failures.append(
            {"voice": voice, "text": request["text"], "error": result["error"]}
        )
        continue
    assert "result" in result, result
    wav = base64.b64decode(result["result"]["audio"], validate=True)
    audio, rate = sf.read(io.BytesIO(wav), dtype="float32")
    assert rate == 24000 and 0.3 < len(audio) / rate <= 120
    namespace = f"frozen-{voice}" if args.runtime else f"production-{voice}"
    if args.output_dir:
        namespace = args.output_dir.name + "-" + namespace
    path = ROOT / f"benchmarks/private/tts/{namespace}/{index:02d}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(wav)
    record = {
        "index": index,
        "speed": request["speed"],
        "text": request["text"],
        "audio": str(path.relative_to(ROOT)),
        "sha256": hashlib.sha256(wav).hexdigest(),
        "durationSeconds": len(audio) / rate,
    }
    groups[voice].append(record)
out = args.output_dir or ROOT / "benchmarks/tts-2026-12-05"
out.mkdir(parents=True, exist_ok=True)
if not args.runtime:
    for voice, records in groups.items():
        (out / f"production-{voice}-synthesis.json").write_text(
            json.dumps({"voice": voice, "runtime": mode, "records": records}, indent=2)
            + "\n"
        )
(out / f"{mode}-voice-runtime.json").write_text(
    json.dumps(
        {
            "passed": True,
            "requests": len(requests),
            "succeeded": sum(len(r) for r in groups.values()),
            "rejectedInvalidInput": failures,
            "recoveredAfterErrors": True,
            "torchRequired": False,
            "runtime": mode,
            "workerRole": "voice",
        },
        ensure_ascii=False,
        indent=2,
    )
    + "\n"
)
print(json.dumps({"passed": True, "requests": len(requests), "runtime": mode}))
