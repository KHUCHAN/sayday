"""Verify the completed Voxlect experiment and its real locally stored inputs."""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-small-2026-12-05"
sys.path.insert(0, str(ROOT / "model"))
from accent import AccentInputError, read_accent_audio


def sha(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


sources = json.loads((OUT / "sources.json").read_text())
for item in sources["files"] + sources["sourceCode"] + sources["baseConfigurations"]:
    assert sha(ROOT / item["path"]) == item["sha256"]
source_audio = {}
for p in [
    ROOT / "benchmarks/american-accent-2026-12-05/selection.json",
    ROOT / "benchmarks/light-accent-2026-12-05/novel-korean-selection.json",
]:
    for row in json.loads(p.read_text())["records"]:
        source_audio[row["id"]] = row
for row in source_audio.values():
    assert sha(ROOT / row["audio"]) == row["sourceSha256"]
baseline = json.loads(
    (ROOT / "benchmarks/model-selection-2026-12-05/baseline.json").read_text()
)
assert (
    sha(ROOT / "benchmarks/private/speechocean762-test.parquet")
    == baseline["speechOceanDatasetSha256"]
)
clips = json.loads((OUT / "audio-selection.json").read_text())
gate_rejections = 0
for clip in clips:
    raw = (ROOT / clip["audio"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == clip["sha256"]
    try:
        read_accent_audio(raw)
        assert "inputRejected" not in clip
    except AccentInputError as error:
        assert clip["inputRejected"] == str(error)
        gate_rejections += 1
controls = []
for name in ["silence", "noise", "short", "clipped"]:
    try:
        read_accent_audio((ROOT / "tmp/accent-tests" / (name + ".wav")).read_bytes())
    except AccentInputError as error:
        controls.append({"id": name, "appGate": "rejected", "reason": str(error)})
    else:
        raise AssertionError("Invalid input was not blocked: " + name)
receipt = json.loads((OUT / "native-attempt2.json").read_text())
assert receipt["status"] == "complete" and len(receipt["records"]) == len(clips) == 341
assert receipt["trainingSteps"] == 0 and receipt["allWeightsUnchangedDuringInference"]
assert (
    receipt["stateFingerprintAfterWarmup"] == receipt["stateFingerprintAfterInference"]
)
assert receipt["noGradients"] and receipt["allParameterDevices"] == ["cpu"]
assert receipt["networkBlocked"]
assert receipt["provenance"]["scriptSha256"] == sha(
    ROOT / "scripts/benchmark-voxlect-small.py"
)
assert receipt["provenance"]["adapterSha256"] == sha(
    ROOT / "scripts/voxlect_runtime.py"
)
assert receipt["provenance"]["protocolSha256"] == sha(OUT / "protocol.json")
assert receipt["provenance"]["audioSelectionSha256"] == sha(
    OUT / "audio-selection.json"
)
assert json.loads((OUT / "runtime-audit.json").read_text())["status"] == "passed"
ignored = subprocess.run(
    ["git", "check-ignore", "--stdin", "-z"],
    input=b"\0".join(c["audio"].encode() for c in clips) + b"\0",
    capture_output=True,
    cwd=ROOT,
    check=True,
)
assert len([x for x in ignored.stdout.split(b"\0") if x]) == len(clips)
assert not (ROOT / "benchmarks/cache/bigtech-models").exists()
assert not (ROOT / ".venv-bench-bigtech").exists()
assert not subprocess.check_output(
    [
        "git",
        "diff",
        "--name-only",
        "--",
        "src",
        "electron",
        "model",
        "package.json",
        "pnpm-lock.yaml",
    ],
    cwd=ROOT,
).strip()
summary = json.loads((OUT / "summary.json").read_text())
assert summary["uniqueSpeakers"] == 233 and summary["uniqueHumanLogitVectors"] == 339
report = {
    "status": "passed",
    "sourceAudioFilesVerified": len(source_audio) + 1,
    "evaluationWavViewsVerified": len(clips),
    "qualityGateRejectionsRetained": gate_rejections,
    "actualHumanClassifications": 339,
    "all341ResultsAndCodeHashesVerified": True,
    "checkpointIntegrityVerified": True,
    "trainingSteps": 0,
    "noGradientsAndNoWeightChanges": True,
    "cpuOnly": True,
    "runtimeAuditPassed": True,
    "allAudioIgnoredByGit": True,
    "invalidInputAppGate": controls,
    "noLargeModelsRestored": True,
    "noProductionAppOrDependencyChanges": True,
    "failedAttempt1": "Preserved loader failure before any inference; shared tensor alias restored for attempt2.",
}
(OUT / "validation.json").write_text(
    json.dumps(report, ensure_ascii=False, indent=2) + "\n"
)
print(json.dumps(report, ensure_ascii=False, indent=2))
