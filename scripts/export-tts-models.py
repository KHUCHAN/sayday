"""Freeze two TTS models and verify the tiny BART ONNX replacement on 210 words."""

import hashlib
import json
import shutil
import sys
from pathlib import Path
import numpy as np
import torch
from transformers import BartForConditionalGeneration

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT / "model-cache/tts"
folder.mkdir(exist_ok=True)
source = ROOT / "benchmarks/cache/tts/kitten-nano"
model = BartForConditionalGeneration.from_pretrained(
    str(source / "g2p/g2p_bart_en_us"),
    local_files_only=True,
    attn_implementation="eager",
).eval()
torch.set_num_threads(4)


class Encoder(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.enc = model.model.encoder

    def forward(self, ids):
        return self.enc(input_ids=ids, return_dict=False)[0]


class Decoder(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.dec = model.model.decoder
        self.head = model.lm_head
        self.register_buffer("bias", model.final_logits_bias)

    def forward(self, ids, hidden):
        return (
            self.head(
                self.dec(
                    input_ids=ids,
                    encoder_hidden_states=hidden,
                    use_cache=False,
                    return_dict=False,
                )[0]
            )
            + self.bias
        )


ids = torch.tensor([[1, 12, 24, 17, 2]])
torch.onnx.export(
    Encoder(),
    (ids,),
    str(folder / "g2p-encoder.onnx"),
    input_names=["ids"],
    output_names=["hidden"],
    dynamic_axes={"ids": {1: "letters"}, "hidden": {1: "letters"}},
    opset_version=17,
    dynamo=False,
)
torch.onnx.export(
    Decoder(),
    (torch.tensor([[1, 10, 20]]), Encoder()(ids)),
    str(folder / "g2p-decoder.onnx"),
    input_names=["ids", "hidden"],
    output_names=["logits"],
    dynamic_axes={
        "ids": {1: "phones"},
        "hidden": {1: "letters"},
        "logits": {1: "phones"},
    },
    opset_version=17,
    dynamo=False,
)
copies = {
    "g2p-config.json": source / "g2p/g2p_bart_en_us/config.json",
    "cmu.json": source / "g2p/cmu_misaki_us.json",
    "heart.onnx": ROOT / "benchmarks/cache/tts/kokoro/onnx/model_quantized.onnx",
    "serena.onnx": source / "kitten_tts_2_nano_en.onnx",
}
for name, path in copies.items():
    shutil.copyfile(path, folder / name)
with np.load(source / "voices_en.npz", allow_pickle=False) as voices:
    np.savez(
        folder / "voices.npz",
        serena=voices["serena"],
        heart=np.fromfile(
            ROOT / "benchmarks/cache/tts/kokoro/voices/af_heart.bin", dtype=np.float32
        ).reshape(-1, 256),
    )
vocab = {
    "serena": json.loads((source / "vocab.json").read_text()),
    "heart": json.loads(
        (ROOT / "benchmarks/cache/tts/kokoro/tokenizer.json").read_text()
    )["model"]["vocab"],
}
(folder / "vocabs.json").write_text(
    json.dumps(vocab, ensure_ascii=False, indent=2) + "\n"
)
for name in [
    "Kokoro-LICENSE.txt",
    "Kokoro-MODEL-CARD.md",
    "KittenTTS-LICENSE.txt",
    "BART-G2P-MODEL-CARD.md",
]:
    shutil.copyfile(ROOT / "model/licenses" / name, folder / name)
shutil.copyfile(source / "README.md", folder / "KittenNano-MODEL-CARD.md")
sys.path.insert(0, str(ROOT / "model"))
from tts_frontend import Fallback

fallback = Fallback(folder)
cmu = sorted(word for word in fallback.cmu if word.isascii() and word.isalpha())
rng = np.random.default_rng(20261205)
words = [
    "kevin",
    "klein",
    "chanyoung",
    "kim",
    "supercalifragilisticexpialidocious",
    "a",
    "internationalization",
    "codex",
    "pronunciation",
    "nano",
] + rng.choice(cmu, 200, replace=False).tolist()
records = []
reference_model = BartForConditionalGeneration.from_pretrained(
    str(source / "g2p/g2p_bart_en_us"), local_files_only=True
).eval()
for word in words:
    # Force the BART stage even for dictionary words to exercise dynamic shapes.
    folded = fallback._bart(word)
    expected = []
    for offset in range(0, len(word), 62):
        ids = torch.tensor(
            [[1] + [fallback.g2i[ch] for ch in word[offset : offset + 62]] + [2]]
        )
        # A fresh reference keeps tracing's temporary module state out of the check.
        with torch.inference_mode():
            tokens = reference_model.generate(
                ids, max_length=64, num_beams=1, do_sample=False
            )[0].tolist()
        expected.append("".join(fallback.i2p.get(t, "") for t in tokens))
    expected = "".join(expected).replace("ɾ", "T").replace("ʔ", "t")
    records.append(
        {"word": word, "samePhonemes": folded == expected, "phonemes": folded}
    )
    assert folded == expected, (word, folded, expected)
out = ROOT / "benchmarks/tts-2026-12-05"
(out / "g2p-equivalence.json").write_text(
    json.dumps(
        {
            "passed": True,
            "words": len(records),
            "matchingPhonemeStrings": len(records),
            "records": records,
        },
        ensure_ascii=False,
        indent=2,
    )
    + "\n"
)
manifest = {
    "version": "sayday-voices-v1",
    "sampleRate": 24000,
    "voices": {
        "heart": {
            "model": "Kokoro-82M v1.0 ONNX q8",
            "sourceRevision": "1939ad2a8e416c0acfeecc08a694d14ef25f2231",
            "voice": "af_heart",
            "license": "Apache-2.0",
        },
        "serena": {
            "model": "KittenTTS 2 Nano English int8",
            "sourceRevision": "0843ae614780b04e4260c91b601e374c4b81250d",
            "voice": "Serena",
            "license": "Apache-2.0",
        },
    },
    "g2p": "Misaki 0.9.4, CMU lexicon, BART encoder/decoder ONNX; no Torch or espeak in production",
    "sourceFiles": json.loads((out / "assets.json").read_text()),
    "files": {
        p.name: hashlib.file_digest(p.open("rb"), "sha256").hexdigest()
        for p in sorted(folder.iterdir())
        if p.is_file()
    },
}
(ROOT / "model/tts-manifest.json").write_text(
    json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
)
print("Verified", len(records), "BART replacement words and froze both voice models")
