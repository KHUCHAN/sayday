"""Final evidence audit: actual stored audio, models, executed code and receipts."""

import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/light-accent-2026-12-05"


def sha(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


source_rows = {}
for file in [
    ROOT / "benchmarks/american-accent-2026-12-05/selection.json",
    OUT / "novel-korean-selection.json",
]:
    for row in json.loads(file.read_text())["records"]:
        source_rows[row["id"]] = row
for row in source_rows.values():
    assert sha(ROOT / row["audio"]) == row["sourceSha256"]
baseline = json.loads(
    (ROOT / "benchmarks/model-selection-2026-12-05/baseline.json").read_text()
)
assert (
    sha(ROOT / "benchmarks/private/speechocean762-test.parquet")
    == baseline["speechOceanDatasetSha256"]
)
clips = json.loads((OUT / "audio-selection.json").read_text())
for clip in clips:
    assert sha(ROOT / clip["audio"]) == clip["sha256"]
ignored = subprocess.run(
    ["git", "check-ignore", "--stdin", "-z"],
    input=b"\0".join(c["audio"].encode() for c in clips) + b"\0",
    capture_output=True,
    cwd=ROOT,
    check=True,
)
assert len([x for x in ignored.stdout.split(b"\0") if x]) == len(clips)
sources = json.loads((OUT / "sources.json").read_text())
for name, model in sources["models"].items():
    assert model["totalBytes"] <= 500_000_000
    for file in model["files"]:
        assert (
            sha(
                ROOT / "benchmarks/cache/light-accent-models" / name / file["rfilename"]
            )
            == file["verifiedSha256"]
        )
    fidelity = json.loads((OUT / (name + "-fidelity.json")).read_text())
    assert fidelity["status"] == "complete" and len(fidelity["records"]) == 90
    for file in fidelity["files"].values():
        assert sha(ROOT / file["path"]) == file["sha256"]
summary = json.loads((OUT / "summary.json").read_text())
for name in summary["models"]:
    receipt = json.loads((OUT / (name + "-benchmark.json")).read_text())
    assert receipt["status"] == "complete" and len(receipt["records"]) == len(clips)
    assert receipt["provenance"]["scriptSha256"] == sha(
        ROOT / "scripts/benchmark-light-accent.py"
    )
    assert receipt["provenance"]["adapterSha256"] == sha(
        ROOT / "scripts/light_accent_runtime.py"
    )
    assert receipt["provenance"]["protocolSha256"] == sha(OUT / "protocol.json")
    assert receipt["provenance"]["audioSelectionSha256"] == sha(
        OUT / "audio-selection.json"
    )
    assert (
        receipt["networkBlocked"]
        and not receipt["gpuUsed"]
        and not receipt["torchImported"]
    )
    assert all(c["appGate"] == "rejected" for c in receipt["controls"])
assert (
    json.loads((OUT / "published-worker-parity.json").read_text())["status"] == "passed"
)
assert not (ROOT / "benchmarks/cache/bigtech-models").exists()
assert not (ROOT / ".venv-bench-bigtech").exists()
changed = subprocess.check_output(
    [
        "git",
        "diff",
        "--name-only",
        "--",
        "package.json",
        "pnpm-lock.yaml",
        "model",
        "src",
        "electron",
    ],
    cwd=ROOT,
    text=True,
)
assert not changed.strip(), "Production app changed during a research-only task"
report = {
    "status": "passed",
    "rawHumanSourceFilesVerified": len(source_rows) + 1,
    "evaluationViewsVerified": len(clips),
    "sourceModelBundlesVerified": len(sources["models"]),
    "fidelityComparisonsVerified": 270,
    "completedCpuBenchmarkReceipts": len(summary["models"]),
    "actualRuntimeRequestsIncludingWarmupsAndRawControls": summary[
        "actualRuntimeRequests"
    ],
    "allEvaluationAudioIgnoredByGit": True,
    "allInferenceOfflineCpuNoTorch": True,
    "executedCodeAndFrozenProtocolHashesMatch": True,
    "productionDependenciesAndCodeUnchanged": True,
    "cancelledLargeModelsStillDeleted": True,
    "publishedJsMathCheckPassed": True,
}
(OUT / "validation.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))
