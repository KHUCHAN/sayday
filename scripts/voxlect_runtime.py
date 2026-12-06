"""Pinned, inference-only CPU compatibility adapter for Voxlect's own code.

No training or architecture change. Replace the upstream hard-coded .cuda()
casts with the input device; instantiate its encoder from local config and then
strictly load EVERY tensor from the complete published checkpoint. This avoids
downloading Whisper's unused decoder or an additional pretrained checkpoint.
"""

import hashlib
import json
import os
import sys
import types
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "benchmarks/cache/voxlect-small"
sys.path.insert(0, str(ROOT / "benchmarks/vendor/voxlect-compat"))
os.environ.update(
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    TOKENIZERS_PARALLELISM="false",
    OMP_NUM_THREADS="4",
    OPENBLAS_NUM_THREADS="1",
    VECLIB_MAXIMUM_THREADS="1",
)
import numpy as np
import torch
import transformers
from safetensors import safe_open
from safetensors.torch import load_file
from transformers import (
    AutoFeatureExtractor,
    WhisperConfig,
    WhisperFeatureExtractor,
    WhisperModel,
)
from transformers.models.whisper.modeling_whisper import WhisperEncoder

assert transformers.__version__ == "4.46.3", (
    "Use the isolated published-version compatibility packages"
)


def load_native():
    source = CACHE / "upstream/src/model/dialect/whisper_dialect.py"
    code = source.read_text()
    assert code.count("features.input_features.cuda()") == 2
    patched = code.replace(
        "features.input_features.cuda()", "features.input_features.to(x.device)"
    )
    sys.path.insert(0, str(CACHE / "upstream/src/model"))
    module = types.ModuleType("sayday_voxlect_published_cpu")
    module.__file__ = str(source)
    sys.modules[module.__name__] = module
    exec(compile(patched, str(source), "exec"), module.__dict__)
    base = json.loads((CACHE / "openai--whisper-small--config.json").read_text())
    base.update(max_source_positions=750, output_hidden_states=True)
    config = WhisperConfig(**base)
    config._attn_implementation = "eager"
    feature_cfg = json.loads(
        (CACHE / "openai--whisper-tiny--preprocessor_config.json").read_text()
    )

    class EncoderOnly(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.config = config
            self.encoder = WhisperEncoder(config)
            self.decoder = None

    def local_backbone(name, **kwargs):
        assert name == "openai/whisper-small"
        assert kwargs.get("max_source_positions") == 750
        return EncoderOnly()

    def local_features(name, **kwargs):
        assert name == "openai/whisper-tiny" and kwargs.get("chunk_length") == 15
        return WhisperFeatureExtractor.from_dict(feature_cfg, chunk_length=15)

    settings = json.loads((CACHE / "config.json").read_text())
    with (
        patch.object(WhisperModel, "from_pretrained", side_effect=local_backbone),
        patch.object(
            AutoFeatureExtractor, "from_pretrained", side_effect=local_features
        ),
    ):
        model = module.WhisperWrapper(**settings)
    checkpoint = CACHE / "model.safetensors"
    with safe_open(checkpoint, framework="pt", device="cpu") as handle:
        aliases = handle.metadata()
    assert aliases == {
        "embed_positions": "backbone_model.encoder.embed_positions.weight"
    }, aliases
    # The published safetensors intentionally deduplicates these two names.
    # Restore its recorded sharing before strict loading; never leave the
    # constructor's positional embeddings randomly initialized.
    model.embed_positions = model.backbone_model.encoder.embed_positions.weight
    weights = load_file(str(checkpoint), device="cpu")
    weights["embed_positions"] = weights[aliases["embed_positions"]]
    loaded = model.load_state_dict(weights, strict=True)
    del weights
    assert not loaded.missing_keys and not loaded.unexpected_keys
    model.eval()
    assert (
        all(p.device.type == "cpu" for p in model.parameters()) and not model.training
    )
    parameters = sum(p.numel() for p in model.parameters())
    assert parameters == 90_434_077, parameters
    info = {
        "parameters": parameters,
        "strictLoadMissingKeys": [],
        "strictLoadUnexpectedKeys": [],
        "sourceSha256": hashlib.sha256(code.encode()).hexdigest(),
        "cpuPatchedSourceSha256": hashlib.sha256(patched.encode()).hexdigest(),
        "changes": [
            "Two .cuda() casts use input tensor device",
            "Offline encoder-only construction; every published tensor strictly loaded",
            "Published Transformers 4.46.3 and loralib 0.1.2 used",
        ],
        "extraBaseWeightsDownloaded": False,
        "trainingSteps": 0,
        "restoredTensorAliasesFromCheckpointMetadata": aliases,
    }
    return model, info


def infer_native(model, x):
    x = np.asarray(x, dtype=np.float32)
    if x.ndim != 1 or not np.isfinite(x).all() or not 3 * 16000 <= len(x) <= 15 * 16000:
        raise ValueError(
            "Voxlect needs finite 16kHz mono English speech lasting 3-15 seconds"
        )
    with torch.inference_mode():
        logits, features = model(
            torch.from_numpy(np.ascontiguousarray(x[None])), return_feature=True
        )
    assert logits.shape == (1, 16) and features.shape == (1, 256)
    assert torch.isfinite(logits).all() and torch.isfinite(features).all()
    return logits[0].numpy(), {
        "embeddingNorm": float(torch.linalg.vector_norm(features)),
        "logitShape": list(logits.shape),
    }
