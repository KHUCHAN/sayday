"""Actual worker inference and rejection/recovery checks, source or frozen runtime."""

import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--runtime")
args = parser.parse_args()
command = (
    [args.runtime] if args.runtime else [sys.executable, str(ROOT / "model/worker.py")]
)
names = [
    "english173",
    "english460",
    "korean61",
    "english173-15s",
    "english173-20s",
    "english173-repeated-30s",
    "partial-silence",
    "partial-noise",
    "short",
    "silence",
    "noise",
    "clipped",
    "english173",
]
requests = [
    {
        "id": i + 1,
        "kind": "accent",
        "audio": base64.b64encode(
            (ROOT / f"tmp/accent-tests/{name}.wav").read_bytes()
        ).decode(),
    }
    for i, name in enumerate(names)
]
env = {
    **os.environ,
    "PRONUNCIADA_CACHE": str(ROOT / "model-cache"),
    "PRONUNCIADA_NATIVENESS": "0",
    "SAYDAY_WORKER_ROLE": "assessment",
}
cache_test = (
    tempfile.TemporaryDirectory(prefix="sayday-frozen-cache-") if args.runtime else None
)
if cache_test:
    env["PRONUNCIADA_CACHE"] = cache_test.name
    broken = Path(cache_test.name) / "voxlect"
    broken.mkdir()
    (broken / "labels.json").write_text("interrupted copy")
process = subprocess.run(
    command,
    input="".join(json.dumps(r) + "\n" for r in requests),
    text=True,
    capture_output=True,
    env=env,
    timeout=60,
)
assert process.returncode == 0, process.stderr[-2000:]
messages = []
for line in process.stdout.splitlines():
    try:
        messages.append(json.loads(line))
    except json.JSONDecodeError:
        pass
assert messages[0]["ready"] is True
assert messages[0]["role"] == "assessment"
byid = {m["id"]: m for m in messages if "id" in m}
assert set(byid) == set(range(1, len(names) + 1))
assert byid[1]["result"]["candidates"][0]["label"] == "north_america"
assert byid[2]["result"]["candidates"][0]["label"] == "english"
assert all("error" in byid[i] and "result" not in byid[i] for i in [9, 10, 11, 12])
assert byid[13]["result"]["candidates"][0]["label"] == "north_america", (
    "Must recover after invalid input"
)
assert all(byid[i]["result"]["durationSeconds"] == 10 for i in [1, 2, 3, 13])
assert byid[4]["result"]["durationSeconds"] == 15
for i in [7, 8]:
    result = byid[i]["result"]
    assert result["segmentCheck"] == "insufficient"
    assert len(result["segments"]) == 1 and result["segments"][0]["startSeconds"] == 0
    assert result["segments"][0]["durationSeconds"] == 15
for i, duration in [(5, 20), (6, 30)]:
    result = byid[i]["result"]
    assert result["durationSeconds"] == duration
    assert [s["startSeconds"] for s in result["segments"]] == [0, duration - 15]
    assert all(s["durationSeconds"] == 15 for s in result["segments"])
    assert result["segmentCheck"] in ("consistent", "varied")
assert all(
    m["result"]["modelVersion"] == "voxlect-small-onnx-v1"
    for m in byid.values()
    if "result" in m
)
output = {
    "passed": True,
    "runtime": "frozen" if args.runtime else "source",
    "cases": [{"case": name, **byid[i + 1]} for i, name in enumerate(names)],
    "interruptedAccentCacheRecovered": bool(cache_test),
    "limits": "Real public recordings and synthesized invalid inputs; no model response is mocked. Does not establish nationality or physical microphone operation.",
}
path = (
    ROOT
    / "benchmarks/voxlect-integration-2026-12-05"
    / ("frozen-accent-runtime.json" if args.runtime else "source-accent-runtime.json")
)
path.parent.mkdir(exist_ok=True)
path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
print(
    json.dumps(
        {"passed": True, "cases": len(names), "runtime": output["runtime"]}, indent=2
    )
)
if cache_test:
    cache_test.cleanup()
