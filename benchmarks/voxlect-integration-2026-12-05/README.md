# Voxlect production integration receipts

See [the complete report](../../docs/voxlect-integration.md). These records extend
the original native evaluation; they do not replace its outputs or treat a
broad East Asia match as Korean identity accuracy.

- `conversion-protocol.json`: fixed candidates and numerical limits, written before export.
- `export.json`, `conversion.json`: original strict loader, all 339 accepted real-human views, FP32 and both failed Q8 variants. FP32 alone ships.
- `production-runtime.json`: production NumPy/ORT only, after other model tests finished. `production-runtime-concurrent.json` retains the first, overlapping timing run.
- `long-input-fidelity.json`: original native forwards for first/last15s and production mean-logit agreement on 20s and a repeated same-speaker 30s boundary case.
- source/frozen accent runtime: actual US/UK/Korean, duration boundaries, partial bad audio, invalid-input rejection and recovery. Frozen includes interrupted-cache repair.
- `l1` and `voices`: checks of the previous classifiers and both voices in the new frozen worker, without overwriting earlier receipts.
- `validation.json`: hashes of the selected model in source cache, frozen worker and tested local `.app`, original native receipt/adapter unchanged, production dependencies, packaged smoke and local ZIP.

Install/setup/build instructions in the root README use the pinned release
archive and do not need Torch. To reproduce conversion in a fresh ignored output
folder, first prepare the pinned sources and audio using the original
[native experiment](../voxlect-small-2026-12-05), then:

```sh
.venv-bench-accent/bin/python scripts/export-voxlect.py --out-dir benchmarks/runs/voxlect-reproduction
.venv-bench-accent/bin/python scripts/validate-voxlect-conversion.py --out-dir benchmarks/runs/voxlect-reproduction
```

Those commands refuse to overwrite their prior protocol/results. The original
published-version compatibility packages and Torch are export-only. Human raw
audio, failed Q8 files and model caches stay out of Git. `package-voxlect-model.py`
checks the chosen ONNX bytes against a passing proof before building an archive.
Existing production v1 hashes must not be relabeled for a different export.

The local tested ZIP has a receipt in `docs/local-build-v1.4.0.json`. The public
download is independently rebuilt/tested on GitHub macOS by the manually
dispatched release workflow, with its own SHA256 in the release notes. CI and the
local build may have different archive bytes/timestamps.
