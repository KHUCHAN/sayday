"""Actual offline accent checks on a fixed same-prompt public speaker cohort."""
from __future__ import annotations
import argparse
import hashlib
import importlib.util
import io
import json
import math
import os
import platform
import subprocess
import sys
import time
import traceback
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'benchmarks/american-accent-2026-12-05'
PRIVATE=ROOT/'benchmarks/private/american-accent'
PREFIX='Please call Stella. Ask her to bring these things with her from the store.'
PARAGRAPH=(PREFIX+' Six spoons of fresh snow peas, five thick slabs of blue cheese, and maybe a snack '
           'for her brother Bob. We also need a small plastic snake and a big toy frog for the kids. '
           'She can scoop these things into three red bags, and we will go meet her Wednesday at the train station.')
os.environ.update(OMP_NUM_THREADS='4',MKL_NUM_THREADS='4',OPENBLAS_NUM_THREADS='4',
                  OPENPRONOUNCE_DEVICE='cpu',HF_HUB_OFFLINE='1',
                  PRONUNCIADA_CACHE=str(ROOT/'model-cache'))

def no_network(event,args):
    if event in ('socket.connect','socket.getaddrinfo'):
        raise RuntimeError('Network disabled during actual accent evaluation')
sys.addaudithook(no_network)

def dump(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False,
                              default=lambda x:x.item() if hasattr(x,'item') else str(x))+'\n')

def waveform(path):
    import numpy as np
    import soundfile as sf
    from scipy.signal import resample_poly
    x,sr=sf.read(path,dtype='float32',always_2d=True); x=x.mean(1)
    assert len(x)>1600 and np.isfinite(x).all()
    if sr!=16000:
        g=math.gcd(sr,16000); x=resample_poly(x,16000//g,sr//g).astype('float32')
    return x

def wav_bytes(x):
    import soundfile as sf
    stream=io.BytesIO(); sf.write(stream,x,16000,format='WAV',subtype='PCM_16')
    return stream.getvalue()

def pron_result(r):
    import numpy as np
    return {'sentenceTotal':r.scores['total']*100,'wordMean':float(np.mean([w.prob for w in r.words]))*100,
            'nativeness':r.nativeness,'qualityWarning':bool((r.audio or {}).get('retry_recommended')),
            'audioQuality':r.audio,'sentenceAcceptability':r.prob}

def run_pronunciada(selection):
    os.environ['PRONUNCIADA_NATIVENESS']='1'
    from pronunciada import Scorer
    model=Scorer('en',threads=4,cache_size=1)
    assert model.nativeness is not None
    assert model.nativeness_adjust is None,'English production score must not receive native penalty'
    crops=[]; full=[]; outputs={mode:[] for mode in ['raw','careful','balanced']}
    verified=False
    for i,row in enumerate(selection):
        base={k:row[k] for k in ['id','group','age','gender']}
        try:
            data=(ROOT/row['audio']).read_bytes()
            assert hashlib.sha256(data).hexdigest()==row['sourceSha256']
            x=waveform(ROOT/row['audio']); audio=wav_bytes(x)
            t=time.perf_counter(); r=model.score(io.BytesIO(audio),PARAGRAPH)
            full_ms=(time.perf_counter()-t)*1000
            if not verified:
                os.environ['PRONUNCIADA_NATIVENESS']='0'
                disabled=Scorer('en',threads=4,cache_size=1)
                original=disabled.score(io.BytesIO(audio),PARAGRAPH)
                assert abs(original.scores['total']-r.scores['total'])<1e-8
                assert [w.prob for w in original.words]==[w.prob for w in r.words]
                assert original.nativeness is None
                del disabled
                os.environ['PRONUNCIADA_NATIVENESS']='1'; verified=True
            full.append({**base,**pron_result(r),'audioSeconds':len(x)/16000,'runtimeMs':full_ms})
            expected=PREFIX.split()
            assert len(expected)==14 and len(r.words)>=14
            clean=lambda s:s.casefold().strip('.,:;?!')
            assert [clean(w.text) for w in r.words[:14]]==[clean(w) for w in expected]
            end=min(len(x)/16000,r.words[13].end+.06)
            assert 1<end<=30,('invalid prefix boundary',end)
            clip=wav_bytes(x[:round(end*16000)])
            path=PRIVATE/'prefix'/f"{row['id']}.wav"; path.parent.mkdir(exist_ok=True); path.write_bytes(clip)
            crop={**base,'audio':str(path.relative_to(ROOT)),'startSeconds':0,'endSeconds':end,
                  'sha256':hashlib.sha256(clip).hexdigest(),'alignmentWarnings':r.warnings,
                  'fullQualityWarning':bool((r.audio or {}).get('retry_recommended'))}
            crops.append(crop)
            t=time.perf_counter(); p=model.score(io.BytesIO(clip),PREFIX); ms=(time.perf_counter()-t)*1000
            for mode in outputs:
                advice=[] if mode=='raw' else p.coaching(sensitivity=mode)
                flags={a['word_index'] for a in advice if a['kind'] in ('mispronounced_word','missing_word')}
                words=[{'position':j,'text':w.text,'acceptability':w.prob,'flag':w.prob<.6 if mode=='raw' else j in flags,
                        'phones':[{'expected':phone.ipa,'heard':phone.heard,'prob':phone.prob} for phone in w.phones]}
                       for j,w in enumerate(p.words)]
                outputs[mode].append({**base,**pron_result(p),'audioSeconds':len(clip[44:])/32000,
                                      'runtimeMs':ms,'words':words,'advice':advice})
        except Exception as e:
            failure={**base,'error':repr(e),'traceback':traceback.format_exc()}
            if not any(r['id']==row['id'] for r in full): full.append(failure)
            if not any(r['id']==row['id'] for r in crops): crops.append(failure)
            for mode in outputs: outputs[mode].append(failure)
        if (i+1)%10==0:
            print('pronunciada-alignment',i+1,'/',len(selection),flush=True)
            dump(OUT/'prefixes.json',{'records':crops,'text':PREFIX,'productionEquivalenceVerified':verified})
            dump(OUT/'pronunciada-full.json',{'records':full})
    dump(OUT/'prefixes.json',{'records':crops,'text':PREFIX,'productionEquivalenceVerified':verified})
    dump(OUT/'pronunciada-full.json',{'records':full})
    for mode,records in outputs.items(): dump(OUT/f'pronunciada-{mode}.json',{'records':records})

def run_commonaccent(selection):
    import numpy as np
    import torch
    from hyperpyyaml import load_hyperpyyaml
    from speechbrain.inference.classifiers import EncoderClassifier
    from speechbrain.utils.fetching import LocalStrategy
    torch.set_num_threads(4); torch.set_num_interop_threads(1)
    folder=ROOT/'benchmarks/cache/commonaccent-ecapa'
    provenance=json.loads((folder/'provenance.json').read_text())
    for filename,digest in provenance['sha256'].items():
        assert hashlib.file_digest((folder/filename).open('rb'),'sha256').hexdigest()==digest
    # Local stock YAML + stock classes. Avoid from_hparams' optional custom.py fetch.
    h=load_hyperpyyaml((folder/'hyperparams.yaml').read_text(),{'pretrained_path':str(folder)})
    h['pretrainer'].collect_files(default_source=str(folder),local_strategy=LocalStrategy.COPY)
    h['pretrainer'].load_collected()
    model=EncoderClassifier(modules=h['modules'],hparams=h,run_opts={'device':'cpu'})
    labels=model.hparams.label_encoder.ind2lab
    def infer(x):
        t=time.perf_counter()
        with torch.inference_mode(): raw,score,index,lab=model.classify_batch(torch.from_numpy(x)[None])
        values=raw[0].cpu().numpy()
        assert len(values)==16 and np.isfinite(values).all() and np.max(np.abs(values))<=1.00001
        return {'topLabel':lab[0],'classScores':{labels[j]:float(v) for j,v in enumerate(values)},
                'usScore':float(values[1]),'scoreKind':'cosine, not probability',
                'runtimeMs':(time.perf_counter()-t)*1000,'audioSeconds':len(x)/16000}
    prefix={r['id']:r for r in json.loads((OUT/'prefixes.json').read_text())['records']}
    records=[]
    for i,row in enumerate(selection):
        base={k:row[k] for k in ['id','group','age','gender']}
        try:
            x=waveform(ROOT/row['audio']); results={'full':infer(x),'first10':infer(x[:160000])}
            if 'audio' in prefix[row['id']]: results['prefix']=infer(waveform(ROOT/prefix[row['id']]['audio']))
            records.append({**base,'views':results})
        except Exception as e: records.append({**base,'error':repr(e),'traceback':traceback.format_exc()})
        if (i+1)%10==0:
            print('commonaccent',i+1,'/',len(selection),flush=True)
            dump(OUT/'commonaccent.json',{'records':records,'provenance':provenance})
    dump(OUT/'commonaccent.json',{'records':records,'provenance':provenance})

def run_existing(name,selection):
    spec=importlib.util.spec_from_file_location('shared_comparison',ROOT/'scripts/compare-models.py')
    module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module); module.OUT=OUT
    prefixes=json.loads((OUT/'prefixes.json').read_text())['records']; rows=[]
    for p in prefixes:
        if 'audio' not in p: continue
        rows.append({'audio':{'bytes':(ROOT/p['audio']).read_bytes()},'speaker':p['id'],'text':PREFIX,
                     'age':p['age'],'total':None,
                     'words':[{'text':w,'accuracy':None,'total':None} for w in PREFIX.split()]})
    if name=='phonoryx': module.run_phonoryx(rows,list(range(len(rows))))
    else: module.run_openpronounce(rows,list(range(len(rows))),name)
    targets=['phonoryx-context','phonoryx-temporal'] if name=='phonoryx' else [name]
    byid={r['id']:r for r in selection}
    for target in targets:
        path=OUT/(target+'.json'); payload=json.loads(path.read_text())
        for r in payload['records']:
            r['id']=r['speaker']; r['group']=byid[r['id']]['group']
            if 'error' not in r:
                r['wordMean']=sum(w['acceptability'] for w in r['words'])/max(1,len(r['words']))*100
        payload['metadata']['requestedSpeakers']=len(selection)
        payload['metadata']['unavailablePrefixes']=[p['id'] for p in prefixes if 'audio' not in p]
        dump(path,payload)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--engine',required=True,
        choices=['pronunciada','commonaccent','openpronounce-student','openpronounce-teacher','phonoryx'])
    args=parser.parse_args()
    selection=json.loads((OUT/'selection.json').read_text())['records']
    assert len(selection)==len(set(r['id'] for r in selection))==90
    (OUT/f'{args.engine}-requirements.txt').write_text(subprocess.check_output([sys.executable,'-m','pip','freeze'],text=True))
    try:
        if args.engine=='pronunciada': run_pronunciada(selection)
        elif args.engine=='commonaccent': run_commonaccent(selection)
        else: run_existing(args.engine,selection)
    except Exception as e:
        dump(OUT/f'{args.engine}-failure.json',{'error':repr(e),'traceback':traceback.format_exc()}); raise
