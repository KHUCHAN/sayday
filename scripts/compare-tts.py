"""Real CPU synthesis, saved listening samples and independent ASR proxy checks."""

from __future__ import annotations
import argparse
import hashlib
import importlib.util
import json
import math
import os
import re
import resource
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "benchmarks/tts-2026-12-05"
CACHE = ROOT / "benchmarks/cache/tts"
os.environ.update(
    HF_HUB_OFFLINE="1", TOKENIZERS_PARALLELISM="false", OMP_NUM_THREADS="4"
)
sys.path.insert(0, str(ROOT / "benchmarks/vendor/kitten-tts"))


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network disabled during actual TTS comparison")


sys.addaudithook(offline)
import numpy as np
import onnxruntime as ort

ort.disable_telemetry_events()
import soundfile as sf
import torch

torch.set_num_threads(4)
torch.set_num_interop_threads(1)

parser = argparse.ArgumentParser()
parser.add_argument(
    "--model",
    required=True,
    choices=["samantha", "kitten-nano", "kitten-pico", "kokoro", "supertonic", "asr"],
)
parser.add_argument("--production-only", action="store_true")
args = parser.parse_args()
texts = re.findall(r'\btext: "([^"\n]+)"', (ROOT / "src/lib/content.ts").read_text())
assert len(texts) == 18
texts += [
    "Kevin works with Paul at the university.",
    "The meeting is at 3:45 p.m. on December fifth.",
    "Could I pay three dollars and fifty cents by card?",
    "On my way to class this morning, I stopped at a small coffee shop near the station. The weather was warm, so I sat outside for a few minutes.",
]
protocol_path = OUT / "protocol.json"
protocol = {
    "texts": texts,
    "threads": 4,
    "device": "CPU",
    "voices": {
        "samantha": "Samantha",
        "kitten-nano": "Serena",
        "kitten-pico": "Eleanor",
        "kokoro": "af_heart",
        "supertonic": "F1",
    },
    "scope": "Functional synthesis, size and latency comparison. ASR WER is a fallible proxy for reading intelligibility, not human naturalness/MOS. No human preference labels or best-voice claim.",
    "extraChecks": "First sentence at speed 0.72; male voices and other speaker styles are not exhaustively compared.",
}
if protocol_path.exists():
    assert json.loads(protocol_path.read_text()) == protocol
else:
    protocol_path.write_text(json.dumps(protocol, indent=2) + "\n")


def distance(a, b):
    prev = list(range(len(b) + 1))
    for i, left in enumerate(a, 1):
        cur = [i]
        for j, right in enumerate(b, 1):
            cur.append(min(cur[-1] + 1, prev[j] + 1, prev[j - 1] + (left != right)))
        prev = cur
    return prev[-1]


if args.model == "asr":
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
    from scipy.signal import resample_poly

    processor = WhisperProcessor.from_pretrained(
        str(CACHE / "whisper-tiny.en"), local_files_only=True
    )
    model = WhisperForConditionalGeneration.from_pretrained(
        str(CACHE / "whisper-tiny.en"), local_files_only=True
    ).eval()
    normalize_english = EnglishTextNormalizer(
        json.loads((CACHE / "whisper-tiny.en/normalizer.json").read_text())
    )
    records = []
    for path in sorted(
        OUT.glob(
            "production-*-synthesis.json"
            if args.production_only
            else "*-synthesis.json"
        )
    ):
        for row in json.loads(path.read_text())["records"]:
            if "error" in row:
                continue
            item = {
                "model": path.name.removesuffix("-synthesis.json"),
                "index": row["index"],
                "speed": row["speed"],
                "expected": row["text"],
            }
            try:
                wave, rate = sf.read(ROOT / row["audio"], dtype="float32")
                assert (
                    hashlib.file_digest(
                        (ROOT / row["audio"]).open("rb"), "sha256"
                    ).hexdigest()
                    == row["sha256"]
                )
                divisor = math.gcd(rate, 16000)
                wave = resample_poly(wave, 16000 // divisor, rate // divisor)
                assert len(wave) <= 30 * 16000, "ASR clip exceeds 30 seconds"
                features = processor(
                    wave, sampling_rate=16000, return_tensors="pt"
                ).input_features
                with torch.inference_mode():
                    tokens = model.generate(features, max_new_tokens=128)
                hypothesis = processor.batch_decode(tokens, skip_special_tokens=True)[0]
                expected = normalize_english(row["text"]).split()
                heard = normalize_english(hypothesis).split()
                item.update(
                    transcript=hypothesis,
                    referenceWords=len(expected),
                    wordEdits=distance(expected, heard),
                )
            except Exception as error:
                item["error"] = repr(error)
            records.append(item)
            if len(records) % 10 == 0:
                print("ASR", len(records), flush=True)
            (
                OUT / ("production-asr.json" if args.production_only else "asr.json")
            ).write_text(
                json.dumps(
                    {
                        "model": "openai/whisper-tiny.en",
                        "revision": "87c7102498dcde7456f24cfd30239ca606ed9063",
                        "records": records,
                    },
                    indent=2,
                )
                + "\n"
            )
    sys.exit(0)

start = time.perf_counter()
if args.model.startswith("kitten"):
    from kittenml.kittentts2_tiny import KittenTTS2Tiny

    model = KittenTTS2Tiny(str(CACHE / args.model), threads=4)
    if args.model == "kitten-pico":
        # The English front end is identical and shared across these checkpoints.
        model.config["g2p_dir"] = str(CACHE / "kitten-nano/g2p")

    def synthesize(text, speed):
        chunks, result = model.frontend(text, "en")
        assert not result.skipped and not result.dropped, result
        return (
            model.generate(text, voice=protocol["voices"][args.model], speed=speed),
            24000,
            {"phonemes": result.phonemes, "fallback": result.fallback},
        )
elif args.model == "kokoro":
    from kittenml.kittentts2_tiny.frontend.english import Fallback
    from kittenml.kittentts2_tiny.frontend.tts_norm import normalize
    from misaki import en

    fallback = Fallback(
        str(CACHE / "kitten-nano/g2p/g2p_bart_en_us"),
        str(CACHE / "kitten-nano/g2p/cmu_misaki_us.json"),
    )
    g2p = en.G2P(trf=False, british=False, fallback=fallback, unk="")
    vocab = json.loads((CACHE / "kokoro/tokenizer.json").read_text())["model"]["vocab"]
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    model = ort.InferenceSession(
        str(CACHE / "kokoro/onnx/model_quantized.onnx"),
        sess_options=options,
        providers=["CPUExecutionProvider"],
    )
    voice = np.fromfile(CACHE / "kokoro/voices/af_heart.bin", dtype=np.float32).reshape(
        -1, 1, 256
    )

    def synthesize(text, speed):
        fallback.reset()
        ps, tokens = g2p(normalize(text))
        assert not fallback.skipped and all(t.phonemes is not None for t in tokens)
        assert all(ch in vocab for ch in ps), set(ps) - set(vocab)
        ids = [vocab[c] for c in ps]
        assert len(ids) < 510
        wav = model.run(
            None,
            {
                "input_ids": np.array([[0, *ids, 0]], dtype=np.int64),
                "style": voice[len(ids) - 1],
                "speed": np.array([speed], dtype=np.float32),
            },
        )[0]
        return wav.reshape(-1), 24000, {"phonemes": ps, "fallback": fallback.used}
elif args.model == "supertonic":
    spec = importlib.util.spec_from_file_location(
        "supertonic_helper", ROOT / "benchmarks/vendor/supertonic/py/helper.py"
    )
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    folder = str(CACHE / "supertonic/onnx")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    sessions = helper.load_onnx_all(folder, options, ["CPUExecutionProvider"])
    model = helper.TextToSpeech(
        helper.load_cfgs(folder), helper.load_text_processor(folder), *sessions
    )
    style = helper.load_voice_style([str(CACHE / "supertonic/voice_styles/F1.json")])

    def synthesize(text, speed):
        np.random.seed(20261205)
        wav, duration = model(text, "en", style, total_step=5, speed=speed)
        return (
            wav.reshape(-1)[: round(float(duration[0]) * model.sample_rate)],
            model.sample_rate,
            {"denoisingSteps": 5},
        )
else:

    def synthesize(text, speed):
        path = ROOT / "tmp/tts-samantha.aiff"
        subprocess.run(
            [
                "/usr/bin/say",
                "-v",
                "Samantha",
                "-r",
                str(round(speed * 185)),
                "-o",
                str(path),
                "--",
                text,
            ],
            check=True,
        )
        wave, rate = sf.read(path, dtype="float32")
        return wave, rate, {}


load_ms = (time.perf_counter() - start) * 1000
output = ROOT / "benchmarks/private/tts" / args.model
output.mkdir(parents=True, exist_ok=True)
samples = OUT / "samples"
samples.mkdir(exist_ok=True)
records = []
for index, text in enumerate(texts + [texts[0]]):
    speed = 0.72 if index == len(texts) else 1.0
    item = {"index": index, "text": text, "speed": speed}
    try:
        start = time.perf_counter()
        wave, rate, details = synthesize(text, speed)
        elapsed = (time.perf_counter() - start) * 1000
        assert wave.ndim == 1 and len(wave) > rate * 0.3 and np.isfinite(wave).all()
        path = output / f"{index:02d}.wav"
        sf.write(path, wave, rate, subtype="PCM_16")
        item.update(
            audio=str(path.relative_to(ROOT)),
            sha256=hashlib.file_digest(path.open("rb"), "sha256").hexdigest(),
            durationSeconds=len(wave) / rate,
            runtimeMs=elapsed,
            realTimeFactor=elapsed / 1000 / (len(wave) / rate),
            sampleRate=rate,
            peak=float(np.abs(wave).max()),
            **details,
        )
        if index in (0, 7, 21, 22):
            target = samples / f"{args.model}-{index:02d}.wav"
            target.write_bytes(path.read_bytes())
            item["listeningSample"] = str(target.relative_to(ROOT))
    except Exception as error:
        item["error"] = repr(error)
    records.append(item)
    (OUT / f"{args.model}-synthesis.json").write_text(
        json.dumps(
            {
                "voice": protocol["voices"][args.model],
                "loadMs": load_ms,
                "peakProcessRssMB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                / (1024 * 1024),
                "records": records,
            },
            indent=2,
        )
        + "\n"
    )
    print(
        args.model,
        index + 1,
        "/",
        len(texts) + 1,
        item["error"] if "error" in item else round(item["runtimeMs"], 1),
        flush=True,
    )
