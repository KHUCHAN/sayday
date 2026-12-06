"""Sequential research commands: no overlapping CPU benchmark/model processes."""

import argparse
import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/light-accent-2026-12-05"
parser = argparse.ArgumentParser()
parser.add_argument(
    "--resume", action="store_true", help="Reuse only completed, preserved receipts"
)
args = parser.parse_args()
steps = []
for model in ["wavlm6-knn", "distil-regional", "wav2vec-regional"]:
    steps.append(
        (model, "fidelity", ".venv-bench-e16", "export-light-accent-models.py")
    )
    steps.append((model, "benchmark", ".venv-model", "benchmark-light-accent.py"))
for model in ["commonaccent-ecapa", "existing-wav2vec2", "existing-distilhubert"]:
    steps.append((model, "benchmark", ".venv-model", "benchmark-light-accent.py"))
for model, kind, env, script in steps:
    receipt = OUT / f"{model}-{kind}.json"
    if args.resume and receipt.exists():
        assert json.loads(receipt.read_text())["status"] == "complete", (
            "Preserve and inspect failed attempt before retry"
        )
        print("Reused completed", model, kind, flush=True)
        continue
    log = ROOT / "tmp" / f"light-{model}-{kind}.log"
    print("Starting", model, kind, flush=True)
    with log.open("w") as handle:
        subprocess.run(
            [
                str(ROOT / env / "bin/python"),
                str(ROOT / "scripts" / script),
                "--model",
                model,
            ],
            cwd=ROOT,
            env={
                **os.environ,
                "PYTHONUNBUFFERED": "1",
                "OMP_NUM_THREADS": "4",
                "OPENBLAS_NUM_THREADS": "1",
                "VECLIB_MAXIMUM_THREADS": "1",
            },
            stdout=handle,
            stderr=subprocess.STDOUT,
            check=True,
        )
    print("Completed", model, kind, flush=True)
print("All actual lightweight model runs complete", flush=True)
