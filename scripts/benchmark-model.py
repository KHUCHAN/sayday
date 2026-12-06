"""Predeclared pilot on 2 clips per held-out speaker; no fitting or threshold tuning."""
from __future__ import annotations
import hashlib,io,json,os,platform,resource,time
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
from scipy.stats import pearsonr,spearmanr,rankdata
ROOT=Path(__file__).resolve().parents[1]
os.environ['PRONUNCIADA_CACHE']=str(ROOT/'model-cache')
os.environ['PRONUNCIADA_NATIVENESS']='0'
from pronunciada import Scorer,__version__
path=ROOT/'benchmarks/private/speechocean762-test.parquet'
rows=pq.read_table(path).to_pylist()
rng=np.random.default_rng(20261205)
selected=[]
for speaker in sorted({r['speaker'] for r in rows}):
    indices=[i for i,r in enumerate(rows) if r['speaker']==speaker]
    selected.extend(rng.choice(indices,min(2,len(indices)),replace=False).tolist())
rng.shuffle(selected)
start=time.perf_counter();model=Scorer('en',threads=4,cache_size=1);load_ms=(time.perf_counter()-start)*1000
records=[];word_rows=[]
out=ROOT/'benchmarks/local-1.1.7';out.mkdir(parents=True,exist_ok=True)
for count,index in enumerate(selected):
    row=rows[index];start=time.perf_counter();res=model.score(io.BytesIO(row['audio']['bytes']),row['text']);ms=(time.perf_counter()-start)*1000
    import soundfile as sf
    info=sf.info(io.BytesIO(row['audio']['bytes']))
    record={'index':index,'speaker':row['speaker'],'age':row['age'],'text':row['text'],'audioSeconds':info.duration,'runtimeMs':ms,'human':{k:row[k] for k in ['total','accuracy','fluency']},'predicted':res.scores,'retryRecommended':bool((res.audio or {}).get('retry_recommended')),'wordCount':len(res.words),'humanWordCount':len(row['words'])}
    # Only positional, exact normalized-token matches enter word-level metrics.
    # Excluded words and coverage are reported; no label/prediction-based filtering.
    used=[]
    for position,(human,pred) in enumerate(zip(row['words'],res.words)):
        if human['text'].casefold().strip('.,?!') != pred.text.casefold().strip('.,?!'): continue
        w={'speaker':row['speaker'],'clip':index,'position':position,'text':pred.text,'humanAccuracy':human['accuracy'],'humanTotal':human['total'],'acceptability':pred.prob,'omitted':pred.omitted}
        word_rows.append(w);used.append(w)
    record['words']=used;records.append(record)
    if count%25==0: print(f'{count+1}/{len(selected)}: {ms:.1f}ms',flush=True)
    if count==0:
        sample=ROOT/'benchmarks/private/example.wav';sf.write(sample,*sf.read(io.BytesIO(row['audio']['bytes'])),subtype='PCM_16')
(out/'predictions.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
human=np.array([r['human']['total'] for r in records]);pred=np.array([r['predicted']['total']*10 for r in records])
wy=np.array([w['humanAccuracy'] for w in word_rows]);wp=np.array([w['acceptability'] for w in word_rows])
bad=wy<8;flag=wp<.6
tp=int(np.sum(bad&flag));fp=int(np.sum(~bad&flag));fn=int(np.sum(bad&~flag));tn=int(np.sum(~bad&~flag))
auc=(np.sum(rankdata(-wp)[bad])-int(bad.sum())*(int(bad.sum())+1)/2)/(int(bad.sum())*int((~bad).sum())) if bad.any() and (~bad).any() else None
speakers=sorted({r['speaker'] for r in records});boot=[];brng=np.random.default_rng(20261205)
for _ in range(2000):
    sampled=brng.choice(speakers,len(speakers),replace=True);idx=[i for sp in sampled for i,r in enumerate(records) if r['speaker']==sp]
    boot.append(float(pearsonr(human[idx],pred[idx]).statistic))
lat=np.array([r['runtimeMs'] for r in records]);duration=np.array([r['audioSeconds'] for r in records])
summary={'engine':'Pronunciada','version':__version__,'modelSha256':'17156f4e9342140d795fc24f65637a51109a0c5f4958771801f5fbfa4dc042d5','dataset':'mispeech/speechocean762','split':'test','datasetSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'seed':20261205,'protocol':'2 uniformly sampled clips per held-out speaker; threshold fixed before inference; nativeness adjustment disabled; 4 CPU threads; no fitting','clips':len(records),'speakers':len(speakers),'adults':sum(r['age']>=18 for r in records),'children':sum(r['age']<18 for r in records),'wordsEvaluated':len(word_rows),'humanWordsTotal':sum(len(rows[i]['words']) for i in selected),'sentenceTotalPearson':float(pearsonr(human,pred).statistic),'sentenceTotalSpearman':float(spearmanr(human,pred).statistic),'sentencePearsonSpeakerBootstrap95CI':np.percentile(boot,[2.5,97.5]).tolist(),'sentenceMAEOutOf100':float(np.mean(np.abs(human-pred))*10),'wordAcceptabilityVsHumanAccuracyPearson':float(pearsonr(wy,wp).statistic),'wordErrorThresholds':{'humanAccuracyBelow':8,'modelAcceptabilityBelow':.6},'wordErrorDetection':{'tp':tp,'fp':fp,'fn':fn,'tn':tn,'precision':tp/(tp+fp) if tp+fp else None,'recall':tp/(tp+fn) if tp+fn else None,'falsePositiveRate':fp/(fp+tn) if fp+tn else None,'rocAuc':auc},'latencyMs':{'load':load_ms,'p50':float(np.percentile(lat,50)),'p95':float(np.percentile(lat,95)),'max':float(lat.max()),'first':float(lat[0])},'audioSecondsMean':float(duration.mean()),'realTimeFactorMedian':float(np.median(lat/1000/duration)),'peakRssMB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/(1024*1024) if platform.system()=='Darwin' else resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,'qualityWarnings':sum(r['retryRecommended'] for r in records),'machine':{'system':platform.system(),'machine':platform.machine(),'python':platform.python_version()},'limits':['Pilot sample, not the full test set.','Speakers have Mandarin L1, including children; Korean-accent quality is not established.','The upstream calibration used this corpus train split; this held-out sample is in-domain, not an independent new corpus.','Correlation is not classification accuracy; word probabilities and sentence score predictions are different measures.','Memory includes dataset/parquet loading; inference-worker memory is measured separately.']}
(out/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False,indent=2),flush=True)
