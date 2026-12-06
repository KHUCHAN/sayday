"""Bundle Python, ONNX Runtime, model weights and licensed data into a standalone Mac worker."""

from pathlib import Path
import subprocess, sys, shutil

ROOT = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(ROOT / "scripts/setup-model.py")], check=True)
subprocess.run(
    [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--name",
        "sayday-model",
        "--distpath",
        str(ROOT / "model-runtime"),
        "--workpath",
        str(ROOT / "tmp/model-build"),
        "--specpath",
        str(ROOT / "tmp"),
        "--collect-all",
        "pronunciada",
        "--collect-all",
        "onnxruntime",
        "--collect-all",
        "kaldi_native_fbank",
        "--collect-all",
        "soundfile",
        "--collect-all",
        "misaki",
        "--collect-all",
        "spacy",
        "--collect-all",
        "en_core_web_sm",
        "--collect-all",
        "num2words",
        "--add-data",
        str(ROOT / "model-cache/models") + ":model-cache/models",
        "--add-data",
        str(ROOT / "model-cache/voxlect") + ":model-cache/voxlect",
        "--add-data",
        str(ROOT / "model-cache/l1") + ":model-cache/l1",
        "--add-data",
        str(ROOT / "model-cache/tts") + ":model-cache/tts",
        "--add-data",
        str(ROOT / "model/voxlect-manifest.json") + ":.",
        "--add-data",
        str(ROOT / "model/tts-manifest.json") + ":.",
        "--add-data",
        str(ROOT / "model/l1-manifest.json") + ":.",
        str(ROOT / "model/worker.py"),
    ],
    check=True,
)
from importlib.metadata import distribution, distributions

licenses = ROOT / "model/licenses"
licenses.mkdir(exist_ok=True)
for item in distribution("pronunciada").files:
    text = str(item)
    if ".dist-info/licenses/" in text and item.name in ("LICENSE", "NOTICE"):
        shutil.copyfile(
            distribution("pronunciada").locate_file(item),
            licenses / f"Pronunciada-{item.name}.txt",
        )
runtime_licenses = ROOT / "model-runtime/sayday-model/_internal/third-party-licenses"
runtime_licenses.mkdir(exist_ok=True)
shutil.copytree(licenses, runtime_licenses / "model-notices", dirs_exist_ok=True)
for dist in distributions():
    name = dist.metadata["Name"]
    for item in dist.files:
        if ".dist-info/" in str(item).lower() and any(
            key in item.name.lower()
            for key in ["license", "copying", "notice", "authors"]
        ):
            src = dist.locate_file(item)
            if src.is_file():
                target = runtime_licenses / name / item.name
                target.parent.mkdir(exist_ok=True)
                shutil.copyfile(src, target)
import platform

subprocess.run(
    [
        "/usr/bin/curl",
        "--fail",
        "--location",
        f"https://raw.githubusercontent.com/python/cpython/v{platform.python_version()}/LICENSE",
        "--output",
        str(runtime_licenses / "CPython-LICENSE.txt"),
    ],
    check=True,
)
