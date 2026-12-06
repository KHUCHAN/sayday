"""Private stdio inference worker. No sockets, keys, uploads or arbitrary commands."""
from __future__ import annotations
import base64
import io
import json
import os
import sys
import time
import resource
from pathlib import Path

if getattr(sys, "frozen", False):
    import shutil
    source = Path(sys._MEIPASS) / "model-cache"
    cache = Path(os.environ['PRONUNCIADA_CACHE'])
    cache.mkdir(parents=True, exist_ok=True)
    if not (cache/'models').exists():
        shutil.copytree(source/'models', cache/'models', dirs_exist_ok=True)
os.environ.setdefault("PRONUNCIADA_NATIVENESS", "0")
os.environ.setdefault("OMP_NUM_THREADS", "4")
def no_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('Network access is disabled in the local inference worker')
sys.addaudithook(no_network)

def emit(value):
    print(json.dumps(value, ensure_ascii=False, allow_nan=False), flush=True)

def main():
    from pronunciada import Scorer, __version__
    start = time.perf_counter()
    scorer = Scorer("en", threads=4, cache_size=1)
    emit({"ready": True, "modelVersion": __version__, "loadMs": round((time.perf_counter()-start)*1000, 1)})
    for line in sys.stdin:
        request = None
        try:
            if len(line) > 1_400_000:
                raise ValueError("Audio request is too large")
            request = json.loads(line)
            text = request["text"]
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 500:
                raise ValueError("Expected a short reference sentence")
            audio = base64.b64decode(request["audio"], validate=True)
            if not 16_044 <= len(audio) <= 960_044:
                raise ValueError("Expected 0.5–30 seconds of mono PCM WAV")
            started = time.perf_counter()
            result = scorer.score(io.BytesIO(audio), text)
            data = result.to_dict()
            # Keep the compact evidence needed for the app; raw embeddings/features stay private.
            output = {
                "modelVersion": __version__, "referenceText": text,
                "scores": data["scores"], "prob": data["prob"],
                "fluency": data["fluency"], "completeness": data["completeness"],
                "warnings": data["warnings"], "audio": data.get("audio"),
                "runtimeMs": round((time.perf_counter()-started)*1000, 1),
                "words": [{"text": w["text"], "prob": w["prob"], "start": w["start"], "end": w["end"], "omitted": w["omitted"],
                           "phones": [{"ipa": p["ipa"], "prob": p["prob"], "heard": p.get("heard")} for p in w["phones"]]} for w in data["words"]],
                "workerPeakRssMB": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1024*1024) if sys.platform == 'darwin' else resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1),
            }
            emit({"id": request["id"], "result": output})
        except Exception as error:
            emit({"id": request.get("id") if isinstance(request, dict) else None,
                  "error": "입력 음성을 평가하지 못했어요. 또렷한 영어 문장과 30초 이내 녹음을 사용해 주세요.", "errorType": type(error).__name__})

if __name__ == "__main__":
    main()
