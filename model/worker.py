"""Private stdio inference worker. No sockets, keys, uploads or arbitrary commands."""

from __future__ import annotations
import base64
import hashlib
import io
import json
import os
import sys
import time
import resource
import gc
from pathlib import Path

ROLE = os.environ.get("SAYDAY_WORKER_ROLE", "all")
if ROLE not in ("all", "assessment", "voice"):
    raise RuntimeError("Invalid worker role")

if getattr(sys, "frozen", False):
    import shutil

    source = Path(sys._MEIPASS) / "model-cache"
    cache = Path(os.environ["PRONUNCIADA_CACHE"])
    cache.mkdir(parents=True, exist_ok=True)
    if ROLE != "voice" and not (cache / "models").exists():
        shutil.copytree(source / "models", cache / "models", dirs_exist_ok=True)
    # Repair interrupted/modified cache copies from the trusted bundle. Replacing
    # each file atomically prevents a partial first launch from breaking retries.
    namespaces = (
        ["tts"]
        if ROLE == "voice"
        else ["voxlect", "l1"]
        if ROLE == "assessment"
        else ["voxlect", "l1", "tts"]
    )
    for namespace in namespaces:
        files = json.loads(
            (Path(sys._MEIPASS) / f"{namespace}-manifest.json").read_text()
        )["files"]
        (cache / namespace).mkdir(exist_ok=True)
        for name, digest in files.items():
            target = cache / namespace / name
            if (
                target.is_file()
                and hashlib.file_digest(target.open("rb"), "sha256").hexdigest()
                == digest
            ):
                continue
            original = source / namespace / name
            if hashlib.file_digest(original.open("rb"), "sha256").hexdigest() != digest:
                raise RuntimeError("Bundled model checksum mismatch")
            temporary = target.with_name(name + ".part")
            shutil.copyfile(original, temporary)
            os.replace(temporary, target)
os.environ.setdefault("PRONUNCIADA_NATIVENESS", "0")
os.environ.setdefault("OMP_NUM_THREADS", "4")


def no_network(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Network access is disabled in the local inference worker")


sys.addaudithook(no_network)


def emit(value):
    print(json.dumps(value, ensure_ascii=False, allow_nan=False), flush=True)


def main():
    from pronunciada import Scorer, __version__
    from accent import AccentInputError, read_accent_audio
    from voxlect import VoxlectModel
    from l1 import L1Model
    from tts import VoiceModel, TTSInputError

    start = time.perf_counter()
    scorer = Scorer("en", threads=4, cache_size=1) if ROLE != "voice" else None
    emit(
        {
            "ready": True,
            "modelVersion": __version__ if scorer is not None else "sayday-voices-v1",
            "role": ROLE,
            "loadMs": round((time.perf_counter() - start) * 1000, 1),
        }
    )
    accent_model = None
    voice_model = None
    l1_model = None
    for line in sys.stdin:
        request = None
        try:
            if len(line) > 1_400_000:
                raise ValueError("Audio request is too large")
            request = json.loads(line)
            if request.get("kind") == "tts":
                if ROLE == "assessment":
                    raise ValueError("Voice request belongs in the voice worker")
                if voice_model is None:
                    voice_model = VoiceModel(
                        Path(os.environ["PRONUNCIADA_CACHE"]) / "tts"
                    )
                wav = voice_model.synthesize(
                    request["text"], request["voice"], request["speed"]
                )
                emit(
                    {
                        "id": request["id"],
                        "result": {
                            "audio": base64.b64encode(wav).decode(),
                            "sampleRate": 24000,
                        },
                    }
                )
                continue
            if ROLE == "voice":
                raise ValueError("Assessment request belongs in the assessment worker")
            audio = base64.b64decode(request["audio"], validate=True)
            if not 16_044 <= len(audio) <= 960_044:
                raise ValueError("Expected 0.5–30 seconds of mono PCM WAV")
            started = time.perf_counter()
            if request.get("kind") == "l1":
                name = request.get("model")
                if name not in ("wav2vec2", "distilhubert"):
                    raise ValueError("Unsupported L1 model")
                read_accent_audio(audio)
                if accent_model is not None:
                    accent_model = None
                    gc.collect()
                if l1_model is None or l1_model.model != name:
                    # Release the previous encoder before loading a comparison.
                    l1_model = None
                    l1_model = L1Model(
                        Path(os.environ["PRONUNCIADA_CACHE"]) / "l1", name
                    )
                output = l1_model.predict(audio)
                output["runtimeMs"] = round((time.perf_counter() - started) * 1000, 1)
                emit({"id": request["id"], "result": output})
                continue
            if request.get("kind") == "accent":
                read_accent_audio(audio)
                if l1_model is not None:
                    l1_model = None
                    gc.collect()
                if accent_model is None:
                    accent_model = VoxlectModel(
                        Path(os.environ["PRONUNCIADA_CACHE"]) / "voxlect"
                    )
                output = accent_model.predict(audio)
                output["runtimeMs"] = round((time.perf_counter() - started) * 1000, 1)
                output["workerPeakRssMB"] = round(
                    resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                    / (1024 * 1024 if sys.platform == "darwin" else 1024),
                    1,
                )
                emit({"id": request["id"], "result": output})
                continue
            if request.get("kind") not in (None, "pronunciation"):
                raise ValueError("Unsupported analysis kind")
            text = request["text"]
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 500:
                raise ValueError("Expected a short reference sentence")
            result = scorer.score(io.BytesIO(audio), text)
            data = result.to_dict()
            # Keep the compact evidence needed for the app; raw embeddings/features stay private.
            output = {
                "modelVersion": __version__,
                "referenceText": text,
                "scores": data["scores"],
                "prob": data["prob"],
                "fluency": data["fluency"],
                "completeness": data["completeness"],
                "warnings": data["warnings"],
                "audio": data.get("audio"),
                "runtimeMs": round((time.perf_counter() - started) * 1000, 1),
                "words": [
                    {
                        "text": w["text"],
                        "prob": w["prob"],
                        "start": w["start"],
                        "end": w["end"],
                        "omitted": w["omitted"],
                        "phones": [
                            {
                                "ipa": p["ipa"],
                                "prob": p["prob"],
                                "heard": p.get("heard"),
                            }
                            for p in w["phones"]
                        ],
                    }
                    for w in data["words"]
                ],
                "workerPeakRssMB": round(
                    resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1024 * 1024)
                    if sys.platform == "darwin"
                    else resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024,
                    1,
                ),
            }
            emit({"id": request["id"], "result": output})
        except Exception as error:
            emit(
                {
                    "id": request.get("id") if isinstance(request, dict) else None,
                    "error": str(error)
                    if isinstance(error, (AccentInputError, TTSInputError))
                    else "분석을 완료하지 못했어요. 최신 앱에서 30초 이내의 또렷한 영어 음성으로 다시 시도해 주세요.",
                    "errorType": type(error).__name__,
                }
            )


if __name__ == "__main__":
    main()
