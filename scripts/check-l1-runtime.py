"""Exercise both actual classifiers over private stdio, including cache repair."""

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
parser.add_argument("--output-dir", type=Path)
args = parser.parse_args()
command = (
    [args.runtime] if args.runtime else [sys.executable, str(ROOT / "model/worker.py")]
)
requests, cases = [], []


def request(model, name):
    cases.append({"model": model, "case": name})
    requests.append(
        {
            "id": len(cases),
            "kind": "l1",
            "model": model,
            "audio": base64.b64encode(
                (ROOT / f"tmp/accent-tests/{name}.wav").read_bytes()
            ).decode(),
        }
    )


for model in ["wav2vec2", "distilhubert"]:
    for name in [
        "english173",
        "english460",
        "korean61",
        "short",
        "silence",
        "noise",
        "clipped",
        "korean61",
    ]:
        request(model, name)
request("untrusted-path", "korean61")
request("wav2vec2", "korean61")
env = {
    **os.environ,
    "PRONUNCIADA_CACHE": str(ROOT / "model-cache"),
    "PRONUNCIADA_NATIVENESS": "0",
    "SAYDAY_WORKER_ROLE": "assessment",
}
cache = tempfile.TemporaryDirectory(prefix="sayday-l1-cache-") if args.runtime else None
if cache:
    env["PRONUNCIADA_CACHE"] = cache.name
    broken = Path(cache.name) / "l1"
    broken.mkdir()
    (broken / "wav2vec2.onnx").write_bytes(b"interrupted")
    (broken / "distilhubert.onnx.part").write_bytes(b"interrupted")
result = subprocess.run(
    command,
    input="".join(json.dumps(r) + "\n" for r in requests),
    text=True,
    capture_output=True,
    env=env,
    timeout=120,
)
assert result.returncode == 0, result.stderr[-2000:]
messages = []
for line in result.stdout.splitlines():
    try:
        messages.append(json.loads(line))
    except json.JSONDecodeError:
        pass
assert messages[0]["ready"] and messages[0]["role"] == "assessment"
byid = {m["id"]: m for m in messages if "id" in m}
assert set(byid) == set(range(1, len(cases) + 1))
manifest = json.loads((ROOT / "model/l1-manifest.json").read_text())
evidence = []
expected_ko = {
    "wav2vec2": ["Spanish", "Korean", "Arabic"],
    "distilhubert": ["Vietnamese", "Hindi", "Korean"],
}
for i, case in enumerate(cases, 1):
    msg = byid[i]
    if (
        case["case"] in ["short", "silence", "noise", "clipped"]
        or case["model"] == "untrusted-path"
    ):
        assert "error" in msg and "result" not in msg, msg
    else:
        value = msg["result"]
        assert value["model"] == case["model"] and value["provider"] == "local"
        assert value["durationSeconds"] == 10
        labels = [c["label"] for c in value["candidates"]]
        assert len(labels) == len(set(labels)) == 3
        assert all(
            label in manifest["models"][case["model"]]["labels"] for label in labels
        )
        assert all(set(c) == {"label"} for c in value["candidates"])
        if case["case"] == "korean61":
            assert labels == expected_ko[case["model"]], labels
        assert "nationality" not in value
    evidence.append({**case, **msg})
output = {
    "passed": True,
    "runtime": "frozen" if args.runtime else "source",
    "cases": evidence,
    "interruptedL1CacheRecovered": bool(cache),
    "limits": "Actual recordings and model outputs, including a Korean-L1 speaker the models misclassify. Functional regression is not general accuracy.",
}
path = (args.output_dir or ROOT / "benchmarks/l1-accent-2026-12-05") / (
    "frozen-runtime.json" if args.runtime else "source-runtime.json"
)
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
print(
    json.dumps({"passed": True, "requests": len(cases), "runtime": output["runtime"]})
)
if cache:
    cache.cleanup()
