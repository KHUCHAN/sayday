"""Real, CPU-only inference for the fixed pronunciation comparison pilot.

Run in each isolated environment: --engine pronunciada|openpronounce-student|
openpronounce-teacher|phonoryx. No fitting, gold phones or gold timings.
"""
from __future__ import annotations
import argparse
import importlib.metadata
import io
import json
import os
import platform
import re
import resource
import subprocess
import time
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'benchmarks/comparison-2026-12-05'
os.environ.update(OMP_NUM_THREADS='4', MKL_NUM_THREADS='4', OPENBLAS_NUM_THREADS='4',
                  OPENPRONOUNCE_DEVICE='cpu', PRONUNCIADA_NATIVENESS='0',
                  PRONUNCIADA_CACHE=str(ROOT / 'model-cache'))

def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2,
                              default=lambda x: x.item() if hasattr(x, 'item') else str(x),
                              allow_nan=False)+'\n')

def token(s):
    return s.casefold().strip('.,?!;:"')

def record(row, index):
    import soundfile as sf
    duration = sf.info(io.BytesIO(row['audio']['bytes'])).duration
    if duration <= 0: raise ValueError('Invalid experiment input: empty audio file')
    return {'index': index, 'speaker': row['speaker'], 'age': row['age'], 'text': row['text'],
            'audioSeconds': duration,
            'humanTotal': row['total']*10 if row['total'] is not None else None,
            'humanWords': len(row['words']), 'words': []}

def matched_words(row, predictions):
    result = []
    for p in predictions:
        i = p['position']
        if i >= len(row['words']) or token(row['words'][i]['text']) != token(p['text']):
            continue
        result.append({**p, 'humanAccuracy': row['words'][i]['accuracy'],
                       'humanTotal': row['words'][i]['total']})
    return result

def metadata(name, load_ms, extra=None):
    return {'name': name, 'loadMs': load_ms, 'cpuThreads': 4,
            'python': platform.python_version(), 'platform': platform.platform(),
            'peakRssMBIncludingDataset': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024**2,
            **(extra or {})}

def run_pronunciada(rows, indices):
    from pronunciada import Scorer
    t = time.perf_counter()
    model = Scorer('en', threads=4, cache_size=1)
    load = (time.perf_counter()-t)*1000
    outputs = {n: [] for n in ['raw', 'careful', 'balanced']}
    for count, index in enumerate(indices):
        row = rows[index]
        t = time.perf_counter()
        try:
            r = model.score(io.BytesIO(row['audio']['bytes']), row['text'])
            ms = (time.perf_counter()-t)*1000
            native = [{'position': j, 'text': w.text, 'acceptability': w.prob,
                       'errorScore': 1-w.prob, 'flag': w.prob < .6,
                       'omitted': w.omitted, 'start': w.start, 'end': w.end}
                      for j, w in enumerate(r.words)]
            base = {**record(row, index), 'runtimeMs': ms, 'sentenceTotal': r.scores['total']*100,
                    'qualityWarning': bool((r.audio or {}).get('retry_recommended')), 'audioQuality': r.audio}
            outputs['raw'].append({**base, 'words': matched_words(row, native)})
            for mode in ['careful', 'balanced']:
                t = time.perf_counter()
                advice = r.coaching(sensitivity=mode)
                coach_ms = (time.perf_counter()-t)*1000
                flags = {a['word_index'] for a in advice if a['kind'] in ('mispronounced_word', 'missing_word')}
                words = [{**w, 'flag': w['position'] in flags} for w in native]
                outputs[mode].append({**base, 'runtimeMs': ms+coach_ms, 'coachingMs': coach_ms,
                                      'words': matched_words(row, words), 'advice': advice})
        except Exception as e:
            for mode in outputs:
                outputs[mode].append({**record(row, index), 'error': repr(e), 'traceback': traceback.format_exc()})
        if (count+1)%25 == 0:
            print('pronunciada', count+1, '/', len(indices), flush=True)
    for mode, records in outputs.items():
        dump(OUT / f'pronunciada-{mode}.json', {'metadata': metadata(f'pronunciada-{mode}', load), 'records': records})

def run_openpronounce(rows, indices, name):
    import torch
    import soundfile as sf
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    folder = ROOT / 'benchmarks/cache' / name
    os.environ['OPENPRONOUNCE_PHONEME_MODEL'] = str(folder)
    os.environ['HF_HUB_OFFLINE'] = '1'
    from openpronounce import assess, phones
    t = time.perf_counter()
    phones._load_model()
    load = (time.perf_counter()-t)*1000
    outputs = []
    for count, index in enumerate(indices):
        row = rows[index]
        base = record(row, index)
        waveform, sr = sf.read(io.BytesIO(row['audio']['bytes']), dtype='float32')
        assert sr == 16000
        t = time.perf_counter()
        try:
            r = assess(waveform, row['text'], acoustic=False, transcription=False, prosody=False)
            ms = (time.perf_counter()-t)*1000
            words = [{'position': w['position'], 'text': w['word'],
                      'errorScore': w['confidence'], 'acceptability': 1-w['confidence'],
                      'flag': bool(w.get('mispronounced') or w.get('missing')),
                      'omitted': bool(w.get('missing')), 'start': w['start'], 'end': w['end'],
                      'phones': w['phones']} for w in r['differences'].get('words', [])]
            outputs.append({**base, 'runtimeMs': ms, 'sentenceTotal': r['score'],
                            'qualityWarning': not r['reliable'], 'reasons': r['reasons'],
                            'alignment': r['differences'].get('alignment'),
                            'words': matched_words(row, words)})
        except Exception as e:
            outputs.append({**base, 'error': repr(e), 'traceback': traceback.format_exc()})
        if (count+1)%25 == 0:
            print(name, count+1, '/', len(indices), flush=True)
            dump(OUT / f'{name}.json', {'metadata': metadata(name, load), 'records': outputs})
    dump(OUT / f'{name}.json', {'metadata': metadata(name, load), 'records': outputs})

def run_phonoryx(rows, indices):
    import numpy as np
    import torch
    import soundfile as sf
    from sensevoice_pron.engine import PronunciationEngine
    from sensevoice_pron.aligner import align
    from sensevoice_pron.g2p import pronounce, encode
    from sensevoice_pron.context_scorer import context_features
    from sensevoice_pron.temporal_scorer import temporal_features
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    cache = ROOT / 'benchmarks/cache'
    head = cache / 'phonoryx-heads'
    t = time.perf_counter()
    engine = PronunciationEngine(str(cache / 'SenseVoiceSmall'), str(head / 'pilot-phone.pt'),
                                 device='cpu', context_checkpoint=str(head / 'context-v1.pt'))
    load = (time.perf_counter()-t)*1000
    sample = cache / 'sentence-smoke.wav'
    sample.write_bytes(rows[indices[0]]['audio']['bytes'])
    try:
        result = engine.score(str(sample), rows[indices[0]]['text'])
        stock = {'unexpectedSuccess': result}
    except Exception as e:
        stock = {'error': repr(e), 'reference': rows[indices[0]]['text']}
    dump(OUT / 'phonoryx-stock-sentence-api.json', stock)
    for mode, filename in [('context', 'context-v1.pt'), ('temporal', 'temporal-v2b.pt')]:
        engine.set_context_checkpoint(str(head / filename))
        outputs = []
        for count, index in enumerate(indices):
            row = rows[index]
            base = record(row, index)
            sample.write_bytes(row['audio']['bytes'])
            t = time.perf_counter()
            try:
                words = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", row['text'])
                groups = [pronounce(w) for w in words]
                ids = encode([p for g in groups for p in g])
                with torch.inference_mode():
                    hidden, timing = engine.encoder.extract(str(sample))
                    lp = engine.head(hidden).numpy()
                    spans = align(lp, ids).spans
                    if mode == 'temporal':
                        features, _ = temporal_features(lp, spans, engine.encoder.frame_ms, hidden)
                    else:
                        features, _ = context_features(lp, spans, engine.encoder.frame_ms)
                    predictions = []
                    offset = 0
                    for position, (word, group) in enumerate(zip(words, groups)):
                        n = len(group)
                        x = torch.from_numpy((features[offset:offset+n]-engine.context_mean)/engine.context_std)[None]
                        out = engine.context_scorer(x, torch.tensor(ids[offset:offset+n])[None], torch.tensor([n]))
                        score = float(out[1][0])*100
                        predictions.append({'position': position, 'text': word, 'accuracyScore': score,
                                            'acceptability': score/100, 'errorScore': 1-score/100,
                                            'flag': score < 80, 'phoneScores': (out[0][0]*100).tolist(),
                                            'expectedPhones': group,
                                            'start': spans[offset].start*engine.encoder.frame_ms/1000,
                                            'end': spans[offset+n-1].end*engine.encoder.frame_ms/1000})
                        offset += n
                    assert offset == len(ids)
                ms = (time.perf_counter()-t)*1000
                outputs.append({**base, 'runtimeMs': ms, 'words': matched_words(row, predictions),
                                'sentenceTotal': None, 'qualityWarning': None})
            except Exception as e:
                outputs.append({**base, 'error': repr(e), 'traceback': traceback.format_exc()})
            if (count+1)%25 == 0:
                print('phonoryx-'+mode, count+1, '/', len(indices), flush=True)
                dump(OUT / f'phonoryx-{mode}.json', {'metadata': metadata('phonoryx-'+mode, load), 'records': outputs})
        dump(OUT / f'phonoryx-{mode}.json', {'metadata': metadata('phonoryx-'+mode, load,
              {'adapter': 'Upstream evaluate_release sentence features; CMUdict first variant from text only',
               'binaryThreshold': 'Illustrative score <80, not a validated native error threshold',
               'sentenceQualityGate': 'unavailable'}), 'records': outputs})

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--engine', required=True, choices=['pronunciada', 'openpronounce-student', 'openpronounce-teacher', 'phonoryx'])
    parser.add_argument('--suite', choices=['pilot', 'challenges'], default='pilot')
    args = parser.parse_args()
    if args.suite == 'challenges': OUT = OUT / 'challenges'
    OUT.mkdir(parents=True, exist_ok=True)
    import pyarrow.parquet as pq
    if args.suite == 'pilot':
        rows = pq.read_table(ROOT / 'benchmarks/private/speechocean762-test.parquet').to_pylist()
        indices = [r['index'] for r in json.loads((ROOT / 'benchmarks/local-1.1.7/predictions.json').read_text())]
        assert len(indices) == 250 and len(set(indices)) == 250
    else:
        manifest = json.loads((ROOT / 'benchmarks/private/challenges/manifest.json').read_text())
        rows = []
        for case in manifest:
            text = case['text']
            rows.append({'audio': {'bytes': (ROOT / case['audio']).read_bytes()},
                         'text': text, 'total': None, 'speaker': 'synthetic-mac-samantha', 'age': -1,
                         'words': [{'text': w, 'accuracy': None, 'total': None}
                                   for w in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text)]})
        indices = list(range(len(rows)))
    freeze = subprocess.check_output([os.sys.executable, '-m', 'pip', 'freeze'], text=True)
    for package in ['openpronounce', 'phonoryx']:
        freeze = '\n'.join('-e ./benchmarks/vendor/'+package
                           if line.startswith('-e ') and line.endswith('/benchmarks/vendor/'+package)
                           else line for line in freeze.splitlines())+'\n'
    (OUT / (args.engine+'-requirements.txt')).write_text(freeze)
    try:
        if args.engine == 'pronunciada': run_pronunciada(rows, indices)
        elif args.engine == 'phonoryx': run_phonoryx(rows, indices)
        else: run_openpronounce(rows, indices, args.engine)
    except Exception as e:
        dump(OUT / (args.engine+'-failure.json'), {'error': repr(e), 'traceback': traceback.format_exc()})
        raise
