"""Two small, local English voices. No downloads, Torch or system speech fallback."""

import hashlib
import io
import json
import re
from pathlib import Path
import numpy as np
import onnxruntime as ort
import soundfile as sf
from tts_frontend import Fallback
from tts_normalize import normalize


class TTSInputError(ValueError):
    pass


class VoiceModel:
    def __init__(self, folder):
        self.folder = folder
        manifest = json.loads(Path(__file__).with_name("tts-manifest.json").read_text())
        for name, digest in manifest["files"].items():
            if (
                hashlib.file_digest((folder / name).open("rb"), "sha256").hexdigest()
                != digest
            ):
                raise RuntimeError("Voice model checksum mismatch")
        # Load the bundled POS model directly. Misaki's default constructor can
        # download missing packages; this explicit initialization has no such path.
        import en_core_web_sm
        from misaki import en

        self.fallback = Fallback(folder)
        self.g2p = object.__new__(en.G2P)
        self.g2p.version = None
        self.g2p.british = False
        self.g2p.nlp = en_core_web_sm.load(enable=["tok2vec", "tagger"])
        self.g2p.lexicon = en.Lexicon(False)
        self.g2p.fallback = self.fallback
        self.g2p.unk = ""
        self.sessions = {}
        self.voices = np.load(folder / "voices.npz", allow_pickle=False)
        self.vocabs = json.loads((folder / "vocabs.json").read_text())

    def synthesize(self, text, voice="heart", speed=1):
        if (
            voice not in ("heart", "serena")
            or not isinstance(text, str)
            or not 1 <= len(text.strip()) <= 500
            or not 0.5 <= speed <= 1.2
        ):
            raise TTSInputError("짧은 영어 문장과 올바른 목소리를 선택해 주세요.")
        if not re.search("[A-Za-z]", text):
            raise TTSInputError("예문 목소리는 영어 문장을 읽을 수 있어요.")
        normalized = normalize(text)
        pieces = re.split(r"(?<=[.!?])\s+", normalized)
        output = []
        for piece in pieces:
            if not piece.strip():
                continue
            self.fallback.reset()
            phonemes, tokens = self.g2p(piece)
            if self.fallback.skipped or any(t.phonemes is None for t in tokens):
                raise TTSInputError(
                    "일부 문자를 읽기 어려워요. 영어 문장으로 풀어 써 주세요."
                )
            if voice == "serena":
                for old, new in {
                    "\u032a": "",
                    "\u0329": "",
                    "\u030d": "",
                    "\u032f": "",
                    "ɭ": "l",
                    "ɫ": "l",
                    "ɵ": "ø",
                    "ε": "ɛ",
                    "\u202f": " ",
                }.items():
                    phonemes = phonemes.replace(old, new)
            vocab = self.vocabs[voice]
            if not phonemes or any(ch not in vocab for ch in phonemes):
                raise TTSInputError("문장을 조금 짧고 단순한 영어로 바꿔 주세요.")
            chunks = []
            while len(phonemes) > 350:
                cut = phonemes.rfind(" ", 0, 350)
                cut = cut if cut > 0 else 350
                chunks.append(phonemes[:cut])
                phonemes = phonemes[cut:].strip()
            chunks.append(phonemes)
            for ps in chunks:
                ids = [vocab[ch] for ch in ps]
                if voice == "heart":
                    inputs = [0, *ids, 0]
                    style = self.voices[voice][len(ids) - 1][None]
                else:
                    inputs = [0, *ids, 10, 0]
                    style = self.voices[voice][min(len(inputs) - 1, 509)][None]
                if voice not in self.sessions:
                    opts = ort.SessionOptions()
                    opts.intra_op_num_threads = 4
                    opts.inter_op_num_threads = 1
                    self.sessions[voice] = ort.InferenceSession(
                        str(self.folder / (voice + ".onnx")),
                        sess_options=opts,
                        providers=["CPUExecutionProvider"],
                    )
                values = self.sessions[voice].run(
                    None,
                    {
                        "input_ids": np.array([inputs], dtype=np.int64),
                        "style": style.astype(np.float32),
                        "speed": np.array([speed], dtype=np.float32),
                    },
                )
                wave = values[0].reshape(-1).astype(np.float32)
                if voice == "serena":
                    duration = values[1].reshape(-1)
                    per_frame = max(1, round(len(wave) / max(int(duration.sum()), 1)))
                    trail = max(0, int(duration[-1]) - 1) * per_frame
                    if trail + per_frame < len(wave) and trail:
                        wave = wave[:-trail]
                if not np.isfinite(wave).all():
                    raise RuntimeError("Invalid generated audio")
                fade = min(120, len(wave) // 8)
                if fade:
                    wave[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
                    wave[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
                output.extend([wave, np.zeros(3600, dtype=np.float32)])
        if not output:
            raise TTSInputError("읽을 영어 문장이 없어요.")
        wave = np.concatenate(output[:-1])
        if len(wave) > 24000 * 120:
            raise TTSInputError("문장이 너무 길어요. 조금 나누어 주세요.")
        peak = float(np.abs(wave).max())
        if peak < 0.001:
            raise RuntimeError("Empty voice output")
        if peak > 0.98:
            wave *= 0.98 / peak
        stream = io.BytesIO()
        sf.write(stream, wave, 24000, format="WAV", subtype="PCM_16")
        return stream.getvalue()
