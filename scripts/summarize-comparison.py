"""Summarize saved inference, including speaker-cluster uncertainty and coverage."""
import json
from pathlib import Path
import numpy as np
from scipy.stats import pearsonr, spearmanr, rankdata

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'benchmarks/comparison-2026-12-05'
NAMES = ['pronunciada-raw', 'pronunciada-careful', 'pronunciada-balanced',
         'openpronounce-student', 'openpronounce-teacher', 'phonoryx-context', 'phonoryx-temporal']

def corr(y, p):
    return float(pearsonr(y, p).statistic) if len(y)>1 and np.std(y)>0 and np.std(p)>0 else None

def auc(y, p):
    y = np.asarray(y, dtype=bool)
    n, m = int(y.sum()), int((~y).sum())
    return float((rankdata(p)[y].sum()-n*(n+1)/2)/(n*m)) if n*m else None

def detection(y, p):
    y, p = np.asarray(y, dtype=bool), np.asarray(p, dtype=bool)
    tp, fp, fn, tn = [int(x.sum()) for x in [y&p, ~y&p, y&~p, ~y&~p]]
    return {'tp': tp, 'fp': fp, 'fn': fn, 'tn': tn,
            'precision': tp/(tp+fp) if tp+fp else None,
            'recall': tp/(tp+fn) if tp+fn else None,
            'f1': 2*tp/(2*tp+fp+fn) if 2*tp+fp+fn else None,
            'falsePositiveRate': fp/(fp+tn) if fp+tn else None,
            'flaggedWords': tp+fp, 'humanBadWords': tp+fn}

def grouped_bootstrap(records):
    # One draw is 125 speakers with replacement, preserving both recordings and
    # all words of each selected speaker. Correlation uses sufficient statistics.
    groups = []
    for speaker in sorted({r['speaker'] for r in records}):
        rr = [r for r in records if r['speaker'] == speaker and 'error' not in r]
        ww = [w for r in rr for w in r['words']]
        d = detection([w['humanAccuracy']<8 for w in ww], [w['flag'] for w in ww])
        pairs = [(r['humanTotal'], r['sentenceTotal']) for r in rr if r.get('sentenceTotal') is not None]
        x, y = np.asarray(pairs).T if pairs else (np.array([]), np.array([]))
        groups.append([d['tp'], d['fp'], d['fn'], d['tn'], len(x), x.sum(), y.sum(),
                       (x*x).sum(), (y*y).sum(), (x*y).sum()])
    if not groups: return {}
    groups = np.array(groups)
    rng = np.random.default_rng(20261205)
    totals = groups[rng.integers(0, len(groups), size=(2000,len(groups)))].sum(1)
    tp, fp, fn, tn, n, sx, sy, sxx, syy, sxy = totals.T
    def ci(a):
        a = a[np.isfinite(a)]
        return np.percentile(a, [2.5,97.5]).tolist() if len(a) else None
    with np.errstate(invalid='ignore', divide='ignore'):
        values = {'precision': tp/(tp+fp), 'recall': tp/(tp+fn), 'f1':2*tp/(2*tp+fp+fn),
                  'sentencePearson': (n*sxy-sx*sy)/np.sqrt((n*sxx-sx*sx)*(n*syy-sy*sy))}
    return {k: ci(v) for k,v in values.items()}

def summarize(payload, allowed=None):
    all_records = payload['records']
    records = [r for r in all_records if 'error' not in r]
    words = [w for r in records for w in r['words']
             if allowed is None or (r['index'], w['position']) in allowed]
    y = [w['humanAccuracy'] for w in words]
    p = [w['acceptability'] for w in words]
    bad = [v<8 for v in y]
    det = detection(bad, [w['flag'] for w in words])
    det['rocAuc'] = auc(bad, [w['errorScore'] for w in words])
    lat = np.array([r['runtimeMs'] for r in records])
    sentence = [r for r in records if r.get('sentenceTotal') is not None]
    sy, sp = [r['humanTotal'] for r in sentence], [r['sentenceTotal'] for r in sentence]
    filtered = [{**r, 'words': [w for w in r['words'] if allowed is None or (r['index'], w['position']) in allowed]} for r in all_records]
    warnings = [r for r in records if r.get('qualityWarning') is True]
    safe = [w for r in records if r.get('qualityWarning') is False for w in r['words']
            if allowed is None or (r['index'], w['position']) in allowed]
    return {'attemptedRecordings': len(all_records), 'successfulRecordings': len(records),
            'failedRecordings': len(all_records)-len(records),
            'failureTypes': sorted(set(r['error'] for r in all_records if 'error' in r)),
            'wordsEvaluated': len(words), 'humanWordsTotal': sum(r['humanWords'] for r in all_records),
            'wordCoverage': len(words)/sum(r['humanWords'] for r in all_records),
            'wordScoreVsHumanAccuracyPearson': corr(y,p), 'wordErrorDetection': det,
            'sentenceTotalPearson': corr(sy, sp),
            'sentenceTotalSpearman': float(spearmanr(sy,sp).statistic) if len(sentence)>1 else None,
            'sentenceMAEOutOf100': float(np.mean(np.abs(np.array(sy)-sp))) if sentence else None,
            'speakerClusterBootstrap95CI': grouped_bootstrap(filtered),
            'latencyMs': {'load': payload['metadata']['loadMs'], 'first': float(lat[0]),
                          'warmP50': float(np.percentile(lat[1:],50)), 'warmP95': float(np.percentile(lat[1:],95))} if len(lat) else None,
            'peakRssMBIncludingDataset': payload['metadata']['peakRssMBIncludingDataset'],
            'recordingsWithQualityWarnings': len(warnings) if any(r.get('qualityWarning') is not None for r in records) else None,
            'afterNativeQualityGate': {'recordingsAvailable': sum(r.get('qualityWarning') is False for r in records),
                                       'wordsAvailable': len(safe),
                                       'detection': detection([w['humanAccuracy']<8 for w in safe], [w['flag'] for w in safe])} if safe else None}

def paired_detection_differences(data, common):
    speakers = sorted({r['speaker'] for p in data.values() for r in p['records']})
    draws = np.random.default_rng(20261205).integers(0,len(speakers),(2000,len(speakers)))
    boot = {}
    for name,p in data.items():
        counts = []
        for speaker in speakers:
            words = [w for r in p['records'] if r['speaker']==speaker for w in r['words']
                     if (r['index'],w['position']) in common]
            d = detection([w['humanAccuracy']<8 for w in words],[w['flag'] for w in words])
            counts.append([d[k] for k in ['tp','fp','fn','tn']])
        tp,fp,fn,tn = np.asarray(counts)[draws].sum(1).T
        with np.errstate(divide='ignore',invalid='ignore'):
            boot[name] = {'precision':tp/(tp+fp),'recall':tp/(tp+fn),'f1':2*tp/(2*tp+fp+fn)}
    base = boot['pronunciada-raw']
    result = {}
    for name,m in boot.items():
        result[name] = {}
        for metric,v in m.items():
            diff = v-base[metric]
            result[name][metric] = np.percentile(diff[np.isfinite(diff)],[2.5,97.5]).tolist()
    return result

def summarize_challenges():
    folder = OUT / 'challenges'
    if not (folder / 'manifest.json').exists(): return
    manifest = json.loads((folder / 'manifest.json').read_text())
    result = {}
    for name in NAMES:
        path = folder / (name+'.json')
        if not path.exists(): continue
        payload = json.loads(path.read_text())
        assert len(payload['records']) == len(manifest) == 5
        result[name] = []
        for case,r in zip(manifest,payload['records']):
            word = next((w for w in r['words'] if w['position']==5),None)
            result[name].append({
                'case':case['case'], 'audioSeconds':r['audioSeconds'],
                'sentenceTotal':r.get('sentenceTotal'), 'qualityWarning':r.get('qualityWarning'),
                'error':r.get('error'), 'targetWord':word['text'] if word else None,
                'wordAcceptabilityOrAccuracy':word.get('acceptability') if word else None,
                'wordFlag':word.get('flag') if word else None,
                'flaggedWords':[w['text'] for w in r['words'] if w['flag']],
                'reasons':r.get('reasons') or r.get('audioQuality')})
    (folder/'summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

def main():
    data = {n: json.loads((OUT / (n+'.json')).read_text()) for n in NAMES if (OUT / (n+'.json')).exists()}
    sets = [{(r['index'],w['position']) for r in p['records'] for w in r['words']} for p in data.values()]
    common = set.intersection(*sets) if sets else set()
    summary = {'protocol': 'protocol.md', 'humanErrorThreshold': 'word accuracy <8/10',
               'commonWordCount': len(common),
               'models': {n: summarize(p) for n,p in data.items()},
               'commonMatchedWords': {n: summarize(p, common) for n,p in data.items()},
               'pairedBootstrapDifferenceVsRaw95CI': paired_detection_differences(data, common),
               'descriptiveAgeSubgroups': {
                   group: {n: summarize({**p, 'records': [r for r in p['records'] if criterion(r['age'])]})
                           for n,p in data.items()}
                   for group,criterion in [('adult',lambda age: age>=18), ('child',lambda age: age<18)]}}
    (OUT / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2, allow_nan=False)+'\n')
    for n,s in summary['models'].items():
        d = s['wordErrorDetection']
        print(n, 'clips', s['successfulRecordings'], 'words', s['wordsEvaluated'],
              'P/R/F1', *[round(d[k],4) if d[k] is not None else None for k in ['precision','recall','f1']],
              'wordPCC',s['wordScoreVsHumanAccuracyPearson'], 'sentencePCC',s['sentenceTotalPearson'], 'latency',s['latencyMs'])
    summarize_challenges()

if __name__ == '__main__': main()
