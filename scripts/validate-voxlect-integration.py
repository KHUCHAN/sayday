"""Audit the tested local app against the selected conversion and frozen evidence."""

import hashlib
import importlib.util
import json
import plistlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/voxlect-integration-2026-12-05"


def read(path):
    return json.loads(path.read_text())


def sha(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


manifest = read(ROOT / "model/voxlect-manifest.json")
proof = read(OUT / "conversion.json")
native_path = ROOT / "benchmarks/voxlect-small-2026-12-05/native-attempt2.json"
native = read(native_path)
assert sha(native_path) == proof["nativeSha256"]
assert sha(ROOT / "scripts/voxlect_runtime.py") == native["provenance"]["adapterSha256"]
assert proof["selected"] == "fp32" and proof["passed"]
assert (
    proof["variants"]["fp32"]["top1Matches"]
    == proof["variants"]["fp32"]["top3SetMatches"]
    == 339
)
assert all(
    not proof["variants"][name]["passed"]
    for name in ["q8-per-tensor", "q8-per-channel"]
)
assert manifest["fidelity"]["sha256"] == sha(OUT / "conversion.json")
assert manifest["files"]["model.onnx"] == proof["variants"]["fp32"]["sha256"]
assert importlib.util.find_spec("torch") is None
assert importlib.util.find_spec("transformers") is None
bundles = [
    ROOT / "model-cache/voxlect",
    ROOT / "model-runtime/sayday-model/_internal/model-cache/voxlect",
    ROOT
    / "release/mac-arm64/Sayday.app/Contents/Resources/model-runtime/sayday-model/_internal/model-cache/voxlect",
]
for folder in bundles:
    for name, digest in manifest["files"].items():
        assert sha(folder / name) == digest, (str(folder), name)
for name in ["source-accent-runtime.json", "frozen-accent-runtime.json"]:
    result = read(OUT / name)
    assert result["passed"] and len(result["cases"]) == 13
assert read(OUT / "long-input-fidelity.json")["passed"]
assert read(OUT / "production-runtime.json")["nativeTop1Matches"] == 339
assert read(OUT / "l1/frozen-runtime.json")["passed"]
assert read(OUT / "voices/frozen-voice-runtime.json")["passed"]
smoke = read(ROOT / "output/playwright/packaged-smoke.json")
assert smoke["passed"] and smoke["version"] == "1.4.0"
assert smoke["defaultAccentModel"] == manifest["version"]
assert smoke["l1ToVoxlectReloadVerified"] and smoke["httpRequests"] == 0
with (ROOT / "release/mac-arm64/Sayday.app/Contents/Info.plist").open("rb") as handle:
    assert plistlib.load(handle)["CFBundleShortVersionString"] == "1.4.0"
release = read(ROOT / "docs/local-build-v1.4.0.json")
assert sha(ROOT / "release" / release["file"]) == release["sha256"]
assert (
    sha(ROOT / "release/voxlect-small-onnx-v1.tar.gz") == manifest["archive"]["sha256"]
)
result = {
    "passed": True,
    "trainingSteps": 0,
    "defaultModel": manifest["version"],
    "selectedPrecision": "fp32",
    "humanFidelityViews": 339,
    "originalNativeReceiptUnchanged": True,
    "originalNativeAdapterUnchanged": True,
    "cacheFrozenAndPackagedFilesAllMatch": True,
    "torchOrTransformersInProductionEnvironment": False,
    "sourceAccentCases": 13,
    "frozenAccentCases": 13,
    "packagedSmokePassed": True,
    "rendererHttpRequests": 0,
    "localArchiveSha256": release["sha256"],
    "scope": "Audits the locally tested build. The downloadable release is rebuilt and tested on GitHub macOS; its own checksum is in the release notes.",
}
(OUT / "validation.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
