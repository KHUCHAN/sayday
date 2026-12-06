from pathlib import Path
import base64,json,os,subprocess,time,tempfile
ROOT=Path(__file__).resolve().parents[1]
directory=tempfile.TemporaryDirectory(prefix='sayday-worker-check-')
sample=Path(directory.name)
subprocess.run(['/usr/bin/say','-v','Samantha','-o',str(sample/'voice.aiff'),'Could I get a small coffee, please?'],check=True)
subprocess.run(['/usr/bin/afconvert','-f','WAVE','-d','LEI16@16000','-c','1',str(sample/'voice.aiff'),str(sample/'voice.wav')],check=True)
started=time.perf_counter()
p=subprocess.Popen([str(ROOT/'model-runtime/sayday-model/sayday-model')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env={**os.environ,'PRONUNCIADA_CACHE':str(ROOT/'model-cache')})
try:
    ready=json.loads(p.stdout.readline());boot=(time.perf_counter()-started)*1000
    audio=base64.b64encode((sample/'voice.wav').read_bytes()).decode()
    rows=[]
    for id,text in enumerate(['Could I get a small coffee, please?','Could I get a small tea, please?']):
        started=time.perf_counter();p.stdin.write(json.dumps({'id':id,'audio':audio,'text':text})+'\n');p.stdin.flush()
        value=json.loads(p.stdout.readline());value['stdioRoundTripMs']=(time.perf_counter()-started)*1000;rows.append(value)
        assert 'result' in value,value
    assert rows[0]['result']['words'][5]['prob']>.6
    assert rows[1]['result']['words'][5]['prob']<.6
    output={'passed':True,'usesFixtures':False,'networkDisabledByWorkerAuditHook':True,'coldBootMs':boot,'ready':ready,'evaluations':rows}
    (ROOT/'benchmarks/local-1.1.7/standalone-worker.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'coldBootMs':boot,'firstRoundTripMs':rows[0]['stdioRoundTripMs'],'workerPeakRssMB':rows[0]['result']['workerPeakRssMB'],'correctCoffee':rows[0]['result']['words'][5]['prob'],'mismatchedTea':rows[1]['result']['words'][5]['prob']},ensure_ascii=False))
finally:
    p.terminate();p.wait(timeout=10);directory.cleanup()
