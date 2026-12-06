"""English CMU/BART fallback adapted from KittenML, Apache-2.0.

Source: KittenML/KittenTTS c9b069436628a030165135e2d2570c210e3c74aa,
kittenml/kittentts2_tiny/frontend/english.py. The BART inference is changed
to verified encoder/decoder ONNX graphs; no Torch or espeak is imported.
"""

import json
import re
import unicodedata
import numpy as np
import onnxruntime as ort

DIGITS = "zero one two three four five six seven eight nine".split()
TRANSLIT = str.maketrans(
    {
        "ø": "o",
        "Ø": "O",
        "ß": "ss",
        "æ": "ae",
        "Æ": "AE",
        "œ": "oe",
        "Œ": "OE",
        "ł": "l",
        "Ł": "L",
        "đ": "d",
        "Đ": "D",
        "’": "'",
    }
)


class Fallback:
    def __init__(self, folder):
        self.cmu = json.loads((folder / "cmu.json").read_text())
        config = json.loads((folder / "g2p-config.json").read_text())
        self.g2i = {c: i for i, c in enumerate(config["grapheme_chars"]) if i > 3}
        self.i2p = {i: c for i, c in enumerate(config["phoneme_chars"]) if i > 3}
        self.max_len = config["max_position_embeddings"]
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 4
        opts.inter_op_num_threads = 1
        self.encoder = ort.InferenceSession(
            str(folder / "g2p-encoder.onnx"),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.decoder = ort.InferenceSession(
            str(folder / "g2p-decoder.onnx"),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        letters = re.escape("".join(self.g2i))
        self.pieces = re.compile(rf"(\d+)|([{letters}]+)|(.)", re.S)
        self.memo = {}
        self.reset()

    def reset(self):
        self.used = []
        self.skipped = []

    def _bart(self, word):
        if word not in self.memo:
            parts = []
            for offset in range(0, len(word), self.max_len - 2):
                ids = np.array(
                    [
                        [1]
                        + [
                            self.g2i[c]
                            for c in word[offset : offset + self.max_len - 2]
                        ]
                        + [2]
                    ],
                    dtype=np.int64,
                )
                hidden = self.encoder.run(None, {"ids": ids})[0]
                generated = [1]
                for step in range(self.max_len - 1):
                    logits = self.decoder.run(
                        None,
                        {
                            "ids": np.array([generated], dtype=np.int64),
                            "hidden": hidden,
                        },
                    )[0]
                    token = (
                        2 if step == self.max_len - 2 else int(logits[0, -1].argmax())
                    )
                    generated.append(token)
                    if token == 2:
                        break
                parts.append("".join(self.i2p.get(t, "") for t in generated))
            if len(self.memo) >= 512:
                self.memo.clear()
            self.memo[word] = "".join(parts).replace("ɾ", "T").replace("ʔ", "t")
        return self.memo[word]

    def _cmu(self, word):
        word = word.lower()
        if word in self.cmu:
            return self.cmu[word]
        if word.endswith("'s") and word[:-2] in self.cmu:
            stem = self.cmu[word[:-2]]
            return stem + (
                "s" if stem[-1] in "ptkfθ" else "ᵻz" if stem[-1] in "szʃʒʧʤ" else "z"
            )
        return None

    def _word(self, word, sources):
        ps = self._cmu(word)
        if ps is None and "-" in word:
            return " ".join(self._word(p, sources) for p in word.split("-") if p)
        sources.add("CMUdict" if ps else "BART")
        return ps or self._bart(word)

    def __call__(self, token):
        text = unicodedata.normalize("NFKD", token.text.translate(TRANSLIT))
        text = "".join(c for c in text if not unicodedata.combining(c))
        out = []
        sources = set()
        for digits, letters, other in self.pieces.findall(text):
            if digits:
                out.append(
                    " ".join(self._word(DIGITS[int(d)], sources) for d in digits)
                )
            elif letters.strip("'-."):
                out.append(self._word(letters.strip("'-."), sources))
            elif other.strip():
                self.skipped.append(other)
        ps = " ".join(p for p in out if p)
        if not ps:
            self.skipped.append(token.text)
            return None, None
        self.used.append((token.text, ps, "+".join(sorted(sources))))
        return ps, 2
