"""Download official same-prompt accent recordings and fix metadata-only selection."""
from __future__ import annotations
import concurrent.futures
import argparse
import hashlib
import json
import random
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT/'benchmarks/private/american-accent'
OUT = ROOT/'benchmarks/american-accent-2026-12-05'
INFO = 'https://osf.io/download/9tupa/'
LIST = 'https://api.osf.io/v2/nodes/e2j5y/files/osfstorage/6a0f9d2e3c8c30eec4229a58/'

def fetch(url, path):
    if path.exists(): return path.read_bytes()
    for attempt in range(4):
        try:
            req = urllib.request.Request(url,headers={'User-Agent':'Sayday-accent-evaluation/1.0'})
            data = urllib.request.urlopen(req,timeout=55).read()
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(data)
            return data
        except Exception:
            if attempt==3: raise
            time.sleep(min(2**attempt,8))

def read_metadata(path):
    ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    with zipfile.ZipFile(path) as z:
        strings=[''.join(t.text or '' for t in si.iter(ns+'t'))
                 for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall(ns+'si')]
        rows=[]
        for row in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(ns+'row'):
            r={}
            for c in row.findall(ns+'c'):
                col=re.match('[A-Z]+',c.get('r')).group(); v=c.find(ns+'v')
                r[col]=None if v is None else strings[int(v.text)] if c.get('t')=='s' else v.text
            rows.append(r)
    header=rows[0]
    return [{header[k]:v for k,v in r.items() if k in header} for r in rows[1:]]

def number(v):
    try: return float(v)
    except (ValueError,TypeError): return -1

def download_model():
    from huggingface_hub import snapshot_download
    repo='Jzuluaga/accent-id-commonaccent_ecapa'
    revision='14bebf44b7e7a34204d0acc2c897935945fb5c51'
    folder=Path(snapshot_download(repo,revision=revision,
        local_dir=ROOT/'benchmarks/cache/commonaccent-ecapa',
        allow_patterns=['hyperparams.yaml','embedding_model.ckpt','classifier.ckpt',
                        'normalizer_input.ckpt','accent_encoder.txt','README.md']))
    files={f.name:hashlib.file_digest(f.open('rb'),'sha256').hexdigest()
           for f in folder.iterdir() if f.is_file() and f.name!='provenance.json'}
    (folder/'provenance.json').write_text(json.dumps({'repo':repo,'revision':revision,'sha256':files},indent=2)+'\n')

def download_selected(selected):
    def download(r):
        try:
            data=fetch(r['sourceUrl'],ROOT/r['audio'])
            assert len(data)==r['sourceBytes']
            assert hashlib.sha256(data).hexdigest()==r['sourceSha256']
            return {'id':r['id'],'status':'downloaded-and-hash-verified'}
        except Exception as e: return {'id':r['id'],'status':'failed','error':repr(e)}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        status=[]
        for r in pool.map(download,selected):
            status.append(r); print(len(status),'/',len(selected),r['id'],r['status'],flush=True)
    (OUT/'downloads.json').write_text(json.dumps(status,indent=2)+'\n')

def main(reselect=False):
    PRIVATE.mkdir(parents=True,exist_ok=True); OUT.mkdir(exist_ok=True)
    if (OUT/'selection.json').exists() and not reselect:
        download_selected(json.loads((OUT/'selection.json').read_text())['records'])
        print('Used frozen published selection',flush=True)
        return
    path=PRIVATE/'speaker_information.xlsx'; fetch(INFO,path)
    rows=read_metadata(path)
    def page(i):
        p=PRIVATE/f'listing-{i:02}.json'
        if i==1 and (PRIVATE/'listing-first.json').exists():
            return json.loads((PRIVATE/'listing-first.json').read_text())
        return json.loads(fetch(LIST+f'?page={i}&page%5Bsize%5D=100',p))
    first=page(1); pages=(first['links']['meta']['total']+99)//100
    # The official release is alphabetically paginated. Locate complete English
    # and Korean ranges, avoiding slow unrelated-language pages on OSF.
    listing={}; visited=set()
    def names(i):
        d=page(i); visited.add(i)
        return d,[f['attributes']['name'].casefold() for f in d['data']]
    for prefix in ['english','korean']:
        low,high=1,pages
        while low<high:
            middle=(low+high)//2; d,nn=names(middle)
            if nn[-1]<prefix: low=middle+1
            else: high=middle
        for i in range(low,pages+1):
            d,nn=names(i)
            for f in d['data']:
                name=f['attributes']['name']
                if name.casefold().startswith(prefix): listing[name]=f
            print('listed',prefix,'page',i,flush=True)
            if nn[-1]>prefix+'~': break
    (PRIVATE/'listing-targets.json').write_text(json.dumps(listing,indent=2)+'\n')
    rng=random.Random(20261205); selected=[]; pools={}
    for group in ['us','uk','ko']:
        eligible=[]
        for row in rows:
            age=number(row.get('age'))
            country={'us':'usa','uk':'uk'}.get(group)
            match=(row.get('native_language')=='english' and row.get('country')==country
                   and row.get('english_residence')==country) if group!='ko' else (
                       row.get('native_language')=='korean' and row.get('country')=='south korea'
                       and number(row.get('onset_age'))>=5)
            filename=(row.get('speech_sample') or '').rsplit('.',1)[0]+'.flac'
            if match and 18<=age<=60 and filename in listing: eligible.append(row)
        pools[group]={}
        for sex,count in [('male',18),('female',12)]:
            candidates=sorted([r for r in eligible if r.get('gender')==sex],key=lambda r:int(r['speakerid']))
            pools[group][sex]=len(candidates); rng.shuffle(candidates)
            assert len(candidates)>=count,(group,sex,len(candidates))
            for row in candidates[:count]:
                filename=row['speech_sample'].rsplit('.',1)[0]+'.flac'; f=listing[filename]
                selected.append({'id':filename[:-5],'group':group,'speakerId':row['speakerid'],
                    'age':number(row['age']),'gender':sex,'l1':row['native_language'],
                    'birthCountry':row['country'],'birthCity':row.get('city'),
                    'englishResidence':row.get('english_residence'),'onsetAge':number(row.get('onset_age')),
                    'residenceYears':number(row.get('length_of_residence')),
                    'sourceUrl':f['links']['download'],'sourceSha256':f['attributes']['extra']['hashes']['sha256'],
                    'sourceBytes':f['attributes']['size'],'audio':str((PRIVATE/'flac'/filename).relative_to(ROOT))})
    rng.shuffle(selected)
    selection={'seed':20261205,'pools':pools,'sourceListingPages':sorted(visited),
               'sourceArchiveFileCount':first['links']['meta']['total'],
               'metadataSha256':hashlib.file_digest(path.open('rb'),'sha256').hexdigest(),
               'source':'https://accent.gmu.edu/download/','license':'CC BY-NC-SA 4.0, evaluation only',
               'records':selected}
    (OUT/'selection.json').write_text(json.dumps(selection,indent=2)+'\n')
    download_selected(selected)
    print('selection',pools,flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--model-only',action='store_true')
    parser.add_argument('--reselect',action='store_true',help='New cohort, not an exact reproduction')
    args=parser.parse_args()
    if args.model_only: download_model()
    else: main(reselect=args.reselect)
