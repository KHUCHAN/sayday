"""Download public, pinned model snapshots; record hashes without running remote code."""
import hashlib
import json
from pathlib import Path
from huggingface_hub import snapshot_download

root = Path(__file__).resolve().parents[1] / 'benchmarks/cache'
for repo, folder, revision in [
    ('OpenPronounce/wav2vec2-base-phones-en', 'openpronounce-student', '2e12ec2f203c8bf6019647add921482fa593da21'),
    ('facebook/wav2vec2-lv-60-espeak-cv-ft', 'openpronounce-teacher', 'ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4'),
    ('FunAudioLLM/SenseVoiceSmall', 'SenseVoiceSmall', '3847d57b6bdf2dd8875cb1508d2af43d80a16bf7'),
]:
    path = Path(snapshot_download(repo, revision=revision, local_dir=root / folder,
                                 allow_patterns=['config.json', 'preprocessor_config.json', 'vocab.json',
                                                 'model.safetensors', 'pytorch_model.bin',
                                                 'hidden_projection.safetensors', 'README.md',
                                                 'model.pt', 'config.yaml', 'configuration.json',
                                                 'am.mvn', '*.bpe.model']))
    files = {str(p.relative_to(path)): hashlib.file_digest(p.open('rb'), 'sha256').hexdigest()
             for p in path.iterdir() if p.is_file() and p.name != 'provenance.json'}
    (path / 'provenance.json').write_text(json.dumps({'repo': repo, 'revision': revision, 'sha256': files}, indent=2)+'\n')
    print(repo, revision, flush=True)
