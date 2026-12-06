"""Speaker-level, same-prompt accent check. No score fitting or threshold search."""
import collections
import json
from pathlib import Path
import numpy as np
from scipy.stats import rankdata

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'benchmarks/american-accent-2026-12-05'
GROUPS=['us','uk','ko']

def auc_ci(a,b):
    a,b=np.asarray(a),np.asarray(b)
    if not len(a) or not len(b): return None
    n,m=len(a),len(b)
    auc=float((rankdata(np.r_[a,b])[:n].sum()-n*(n+1)/2)/(n*m))
    rng=np.random.default_rng(20261205)
    samples=np.c_[a[rng.integers(n,size=(2000,n))],b[rng.integers(m,size=(2000,m))]]
    ranks=rankdata(samples,axis=1)
    boots=(ranks[:,:n].sum(1)-n*(n+1)/2)/(n*m)
    return {'auc':auc,'speakerBootstrap95CI':np.percentile(boots,[2.5,97.5]).tolist(),
            'positiveSpeakers':n,'negativeSpeakers':m,'higherScoreIsPositive':True}

def describe(rows,field):
    values={g:[r[field] for r in rows if r['group']==g and r.get(field) is not None and 'error' not in r]
            for g in GROUPS}
    groups={g:{'n':len(v),'mean':float(np.mean(v)) if v else None,
               'median':float(np.median(v)) if v else None,
               'min':float(min(v)) if v else None,'max':float(max(v)) if v else None}
            for g,v in values.items()}
    return {'groups':groups,'pairwise':{f'{a}_vs_{b}':auc_ci(values[a],values[b])
                                      for a,b in [('us','uk'),('us','ko'),('uk','ko')]}}

def wilson(k,n):
    if not n:return None
    z=1.959963984540054; p=k/n; d=1+z*z/n
    center=(p+z*z/(2*n))/d
    half=z*np.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
    return [float(center-half),float(center+half)]

def main():
    selection=json.loads((OUT/'selection.json').read_text())['records']
    requested={g:sum(r['group']==g for r in selection) for g in GROUPS}
    summary={'cohort':{},'signals':{},'coverage':{},'accentClassifier':{}}
    for g in GROUPS:
        rr=[r for r in selection if r['group']==g]
        summary['cohort'][g]={'speakers':len(rr),'gender':dict(collections.Counter(r['gender'] for r in rr)),
                              'ageMean':float(np.mean([r['age'] for r in rr])),
                              'ageRange':[min(r['age'] for r in rr),max(r['age'] for r in rr)]}
    names=['pronunciada-full','pronunciada-raw','pronunciada-careful','pronunciada-balanced',
           'openpronounce-student','openpronounce-teacher','phonoryx-context','phonoryx-temporal']
    for name in names:
        path=OUT/(name+'.json')
        if not path.exists():continue
        payload=json.loads(path.read_text()); rows=payload['records']
        summary['coverage'][name]={g:{'requested':requested[g],
            'successful':sum(r['group']==g and 'error' not in r for r in rows),
            'qualityGateAvailable':any(r['group']==g and r.get('qualityWarning') is not None for r in rows),
            'qualityWarnings':sum(r['group']==g and r.get('qualityWarning') is True for r in rows)
                if any(r['group']==g and r.get('qualityWarning') is not None for r in rows) else None,
            'failures':[{'id':r['id'],'error':r['error']} for r in rows if r['group']==g and 'error' in r]}
            for g in GROUPS}
        for field in ['sentenceTotal','wordMean','nativeness']:
            if any(r.get(field) is not None for r in rows):
                summary['signals'][name+'/'+field]=describe(rows,field)
        if any(r.get('words') for r in rows):
            summary['coverage'][name]['flaggedWordRates']={}
            for g in GROUPS:
                words=[w for r in rows if r['group']==g for w in r.get('words',[])]
                summary['coverage'][name]['flaggedWordRates'][g]={
                    'words':len(words),'flagged':sum(w['flag'] for w in words),
                    'rate':sum(w['flag'] for w in words)/len(words) if words else None}
            summary['coverage'][name]['descriptiveWordScores']={}
            for position in [4,10,13]:
                bygroup={g:[w['acceptability']*100 for r in rows if r['group']==g
                             for w in r.get('words',[]) if w['position']==position] for g in GROUPS}
                summary['coverage'][name]['descriptiveWordScores'][str(position)]={
                    g:{'n':len(values),'mean':float(np.mean(values)) if values else None}
                    for g,values in bygroup.items()}
    path=OUT/'commonaccent.json'
    if path.exists():
        payload=json.loads(path.read_text())
        for view in ['full','first10','prefix']:
            rows=[{**{k:r[k] for k in ['id','group']},**r['views'][view]}
                  for r in payload['records'] if view in r.get('views',{})]
            summary['signals']['commonaccent-'+view+'/usScore']=describe(rows,'usScore')
            bygroup={g:[r for r in rows if r['group']==g] for g in GROUPS}
            us,uk=bygroup['us'],bygroup['uk']
            tp=sum(r['topLabel']=='us' for r in us); fn=len(us)-tp
            fp=sum(r['topLabel']=='us' for r in uk); tn=len(uk)-fp; n=len(us)+len(uk)
            uk_family={'england','scotland','wales'}
            family_correct=tp+sum(r['topLabel'] in uk_family for r in uk)
            summary['accentClassifier'][view]={
                'successfulSpeakers':{g:len(rr) for g,rr in bygroup.items()},
                'topLabelCounts':{g:dict(collections.Counter(r['topLabel'] for r in rr)) for g,rr in bygroup.items()},
                'usVsUkArgmaxUs':{'tp':tp,'fp':fp,'fn':fn,'tn':tn,
                    'accuracy':(tp+tn)/n if n else None,'accuracyWilson95CI':wilson(tp+tn,n),
                    'usRecall':tp/len(us) if us else None,'ukNotUsRate':tn/len(uk) if uk else None,
                    'usPrecision':tp/(tp+fp) if tp+fp else None},
                'usVsUkFamily':{'correct':family_correct,'speakers':n,
                    'accuracy':family_correct/n if n else None,
                    'accuracyWilson95CI':wilson(family_correct,n),
                    'ukFamilyLabels':sorted(uk_family),
                    'otherSupportedClassOutputs':sum(r['topLabel'] not in uk_family|{'us'} for r in us+uk)},
                'koreanSpeakersAssignedUs':sum(r['topLabel']=='us' for r in bygroup['ko']),
                'limits':'Korean is not a supported class; assignment is not an accent-quality rating. Country/L1 are proxy labels.',
                'latencyMs':{'p50':float(np.median([r['runtimeMs'] for r in rows])),
                             'p95':float(np.percentile([r['runtimeMs'] for r in rows],95))}}
    summary['limits']=[
        'Country, English residence and first language are proxies, not expert-rated accents or General American certification.',
        'Pronunciation scores are not American-accent probabilities. No human pronunciation scores exist in this corpus.',
        'The dedicated model has no Korean or unknown class and its outputs are cosine scores, not calibrated probabilities.',
        'N=30 per group, one fixed read paragraph, age/device/quality and regional accent confounds; bootstrap by speaker.',
        'Crops share a Pronunciada alignment dependency. Native-sounding head is auxiliary and disabled in the shipped app.',
        'No corpus audio or model weights are included in the app or public repository; evaluation only.']
    (OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    for name,s in summary['signals'].items():
        print(name,'means',{g:round(s['groups'][g]['mean'],4) if s['groups'][g]['mean'] is not None else None for g in GROUPS},
              'US/UK AUC',s['pairwise']['us_vs_uk'])
    for view,s in summary['accentClassifier'].items():print('accent',view,s['usVsUkArgmaxUs'],s['topLabelCounts'])

if __name__=='__main__':main()
