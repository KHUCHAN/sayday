"""Deterministic functional probes, not a human-accuracy benchmark."""
import hashlib
import json
import subprocess
from pathlib import Path
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT / 'benchmarks/private/challenges'
folder.mkdir(parents=True, exist_ok=True)
text = 'Could I get a small coffee, please?'
subprocess.run(['/usr/bin/say', '-v', 'Samantha', '-o', str(folder/'speech.aiff'), text], check=True)
subprocess.run(['/usr/bin/afconvert', '-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1',
                str(folder/'speech.aiff'), str(folder/'speech.wav')], check=True)
speech, rate = sf.read(folder/'speech.wav')
assert rate == 16000 and len(speech)>16000 and np.max(np.abs(speech))>.01, \
       'macOS speech synthesis produced no usable speech (check host speech-service access)'
sf.write(folder/'silence.wav', np.zeros(64000), 16000, subtype='PCM_16')
sf.write(folder/'noise.wav', np.random.default_rng(20261205).normal(0,.02,64000), 16000, subtype='PCM_16')
cases = [('correct', 'speech.wav', text),
         ('wrong-word', 'speech.wav', 'Could I get a small tea, please?'),
         ('wrong-sentence', 'speech.wav', 'The weather will be sunny tomorrow.'),
         ('silence', 'silence.wav', text), ('noise', 'noise.wav', text)]
manifest = [{'case': name, 'text': target, 'audio': str((folder/file).relative_to(ROOT)),
             'audioSha256': hashlib.file_digest((folder/file).open('rb'),'sha256').hexdigest()}
            for name,file,target in cases]
(folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
out = ROOT/'benchmarks/comparison-2026-12-05/challenges'
out.mkdir(exist_ok=True)
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
