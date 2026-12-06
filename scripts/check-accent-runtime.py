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
    broken = Path(cache_test.name) / "accent"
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
assert messages[0]['role']=='assessment'
byid = {m["id"]: m for m in messages if "id" in m}
assert set(byid) == set(range(1, 8))
assert byid[1]["result"]["candidates"][0]["label"] == "us"
assert byid[2]["result"]["candidates"][0]["label"] == "england"
assert all("error" in byid[i] and "result" not in byid[i] for i in [3, 4, 5, 6])
assert byid[7]["result"]["candidates"][0]["label"] == "us", (
    "Must recover after invalid input"
)
assert all(byid[i]["result"]["durationSeconds"] == 10 for i in [1, 2, 7])
output = {
    "passed": True,
    "runtime": "frozen" if args.runtime else "source",
    "cases": [{"case": name, **byid[i + 1]} for i, name in enumerate(names)],
    "interruptedAccentCacheRecovered": bool(cache_test),
    "limits": "Real public recordings and synthesized invalid inputs; no model response is mocked. Does not establish nationality or physical microphone operation.",
}
path = (
    ROOT
    / "benchmarks/model-selection-2026-12-05"
    / ("frozen-accent-runtime.json" if args.runtime else "source-accent-runtime.json")
)
path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
print(
    json.dumps(
        {"passed": True, "cases": len(names), "runtime": output["runtime"]}, indent=2
    )
)
if cache_test:
    cache_test.cleanup()
