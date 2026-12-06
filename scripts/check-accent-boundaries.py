"""Post-hoc diagnostic only: min/max store-score cases, not a new accuracy estimate."""
import argparse
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'benchmarks/american-accent-2026-12-05'
PROBES=OUT/'boundary-sensitivity'
spec=importlib.util.spec_from_file_location('accent_check',ROOT/'scripts/check-american-accent.py')
shared=importlib.util.module_from_spec(spec);spec.loader.exec_module(shared)
TEXT=shared.PARAGRAPH.split(' We also')[0]

def main(phase):
    PROBES.mkdir(exist_ok=True)
    if phase=='prepare':
        os.environ['PRONUNCIADA_NATIVENESS']='0'
        from pronunciada import Scorer
        model=Scorer('en',threads=4,cache_size=1)
        original=json.loads((OUT/'phonoryx-context.json').read_text())['records']
        selection={r['id']:r for r in json.loads((OUT/'selection.json').read_text())['records']}
        probes=[]
        for group in ['us','uk','ko']:
            eligible=[r for r in original if r['group']==group and 'error' not in r]
            score=lambda r:next(w['accuracyScore'] for w in r['words'] if w['position']==13)
            for criterion,row in [('minStore',min(eligible,key=score)),('maxStore',max(eligible,key=score))]:
                source=selection[row['id']]; x=shared.waveform(ROOT/source['audio'])
                r=model.score(io.BytesIO(shared.wav_bytes(x)),shared.PARAGRAPH)
                n=len(TEXT.split()); assert r.words[n-1].text.casefold().strip('.,')=='bob'
                end=min(len(x)/16000,r.words[n-1].end+.06)
                assert 1<end<30
                audio=shared.wav_bytes(x[:round(end*16000)])
                path=shared.PRIVATE/'boundary-probes'/f"{row['id']}.wav";path.parent.mkdir(exist_ok=True);path.write_bytes(audio)
                probes.append({'id':row['id'],'group':group,'criterion':criterion,
                    'shortStoreScore':score(row),'audio':str(path.relative_to(ROOT)),
                    'endSeconds':end,'sha256':hashlib.sha256(audio).hexdigest()})
        shared.dump(PROBES/'probes.json',{'text':TEXT,'records':probes,
             'selection':'Post-hoc min/max Phonoryx-context store score in each group. Diagnostic examples only, not representative accuracy or a replacement for the predeclared experiment.'})
    else:
        module_spec=importlib.util.spec_from_file_location('comparison',ROOT/'scripts/compare-models.py')
        runner=importlib.util.module_from_spec(module_spec);module_spec.loader.exec_module(runner);runner.OUT=PROBES
        probes=json.loads((PROBES/'probes.json').read_text())['records']
        rows=[{'speaker':r['id'],'age':-1,'total':None,'text':TEXT,
               'audio':{'bytes':(ROOT/r['audio']).read_bytes()},
               'words':[{'text':w,'accuracy':None,'total':None} for w in TEXT.split()]} for r in probes]
        runner.run_phonoryx(rows,list(range(len(rows))))
        result=[]
        for p,r in zip(probes,json.loads((PROBES/'phonoryx-context.json').read_text())['records']):
            result.append({**p,'longerContextStoreScore':next((w['accuracyScore'] for w in r['words'] if w['position']==13),None),
                           'error':r.get('error')})
        shared.dump(PROBES/'summary.json',{'records':result,'limits':'Post-hoc score-selected boundary sensitivity, not held-out accuracy. Primary results unchanged.'})
        print(json.dumps(result,indent=2))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--phase',choices=['prepare','score'],required=True)
    main(parser.parse_args().phase)
