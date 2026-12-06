# Voxlect Small: 추가 학습 없는 Mac 로컬 평가

> v1.4.0 후속 적용: Voxlect Small FP32 ONNX를 기본 악센트 모델로 연결했습니다. [앱 통합 검증](voxlect-integration.md). 아래 실험과 당시 앱 상태는 원본 기록으로 유지합니다.

**공개 원본 가중치를 추가 학습 없이 Mac CPU에서 실행했다.** 233명의 실제 사람 녹음으로 341개 입력을 평가했고, 공유 품질 검사에서 거부한 2개도 분모에 남겼다. 이 모델은 한국어·중국어를 구분하지 않는 **동아시아 계열 분류기**로 해석해야 한다.

| 실제 실행 조건 | 값 |
| --- | --- |
| 모델 | `tiantiaf/voxlect-english-dialect-whisper-small` |
| 고정 revision | `86fef94538084e67319b85c997e8a1f167df7a93` |
| 원본 가중치 | **361,762,516 bytes**, float32 safetensors |
| 고유 파라미터 | **90,434,077** |
| 하드웨어 | Apple M5 Pro, 24GiB, CPU 4스레드, batch 1 |
| 런타임 | Python 3.12.14, Torch 2.8.0, Transformers 4.46.3, loralib 0.1.2 |
| 학습 | **0회**, optimizer 없음, gradient 없음 |
| 모델 초기화 | 1.86초, Python import 포함 |
| 10초 입력 처리 중앙값 / p95 | **159 / 175ms**, WAV 해독·음성 전처리·모델·분류 포함 |
| 15초 입력 처리 중앙값 / p95 | **161 / 181ms** |
| 평가 프로세스 최대 RSS | **1,232.7MiB = 약 1.20GiB**, 모델 로딩·전체 평가 포함 |

파일 크기는 모델 가중치만의 크기이며 Torch 등 공통 실행 환경은 포함하지 않는다. 시간은 모델 로딩·워밍업·해시 확인·공통 품질 검사를 제외한 실제 warm 추론 시간이다. ONNX 변환·8비트 압축·GPU는 사용하지 않았고 원본 float32 체크포인트를 평가했다.

## 실제 분류 결과

모델은 공개된 16개 라벨 전체에서 하나를 고른다. 예측 전에 고정한 매핑으로 US 자료는 `North America`, UK 자료는 `English / Northern Irish / Scottish / Welsh`, 한국어·중국어 모어 자료는 `East Asia`를 호환 계열로 정했다. **아래 수치는 넓은 계열의 일치 수이며, 16개 전체 라벨에 대한 대표 정확도나 국적 정답률이 아니다.**

| 녹음 집단 | 10초 Top-1 계열 일치 | 10초 Top-3 안에 포함 | 15초 Top-1 계열 일치 |
| --- | ---: | ---: | ---: |
| 미국 영어 모어 30명 → 북미 | **25/30** | 29/30 | 27/30 |
| 영국 영어 모어 30명 → 영국 계열 | **27/30** | 29/30 | 27/30 |
| 위 두 집단 합계 | **52/60** | 58/60 | 54/60 |
| 앞 실험의 한국어 부분집합 30명 → 동아시아 | **21/30** | 27/30 | **19/30** |
| 한국어 모어 전체 48명 → 동아시아 | **33/48** | 42/48 | 31/48 |
| 중국어 모어 125명 → 동아시아 | **110/125** | 124/125 | 미실행 |
| 중국어 모어 성인 61명 → 동아시아 | 54/61 | 60/61 | 미실행 |
| 중국어 모어 아동 64명 → 동아시아 | 56/64 | 64/64 | 미실행 |

한 영국 화자의 10초·15초 입력은 공통 소음 검사에서 거부됐다. 두 입력 모두 실패로 분모에 포함했다. 10초·15초 모두 통과한 SAA 107쌍 중 **89쌍**에서 원시 최상위 라벨이 유지됐다. 한국어 30명 부분집합도 길이를 늘렸을 때 21/30에서 19/30으로 변했으므로, 긴 입력의 개선을 보장하지 않는다.

`North America`는 미국보다 넓고, `East Asia`는 한국어·중국어를 나누지 않는다. 이전 실험에서 Korean 라벨을 맞힌 13/30과 이번 East Asia 일치 21/30은 서로 다른 과제다. 이를 한국어 식별 정확도의 직접 향상으로 표시하면 안 된다. 실제 장점은 추가 학습 없이 동아시아 계열 출력을 제공한다는 점이다.

기존 CommonAccent의 같은 10초 US/UK 자료 결과는 54/60·48ms였고, 이번 Voxlect는 52/60·159ms였다. 전자는 ONNX Runtime, 후자는 Torch이고 라벨 범위도 다르다. 이 비교로 아키텍처 자체의 속도나 정확도 우위를 일반화하지 않는다. [기존 경량 모델 비교](lightweight-accent-check.md).

## 음성·분모와 평가 한계

이전 경량 비교의 첫 10초 233개를 그대로 재사용했다. SAA 미국 30명·영국 30명·한국어 48명과 SpeechOcean 중국어 모어 125명이다. SAA 108명 모두 원음이 15초 이상이어서 같은 파일의 첫 15초도 추가했다. 따라서 **233명·341개 길이별 입력**이며, 반복 길이와 부분집합을 새 사람으로 더하지 않았다.

한국어 30명 부분집합은 앞 실험에서 WavLM 참조 명단 밖으로 선정한 사람들이다. **Voxlect 학습에서 제외됐다고 확인한 명단은 아니다.** 공개 자료는 개발 과정에서 이미 확인한 낭독 음성이고, Voxlect 학습 코퍼스와의 모든 중복을 배제하지 못했다. SpeechOcean 입력은 같은 화자의 짧은 영어 녹음을 이어 붙인 10초 입력이다. 자연 대화나 전문가 악센트 강도 라벨에 대한 검증은 아니다.

모델 출력과 무관하게 [실험 조건](../benchmarks/voxlect-small-2026-12-05/protocol.json)과 [입력 명단](../benchmarks/voxlect-small-2026-12-05/audio-selection.json)을 먼저 고정했다. 실제 339개 분류 출력은 모두 유한한 16차원 값이었고, 339개의 logit 벡터가 서로 달랐다. 분류가 틀렸다는 이유로 화자를 빼거나 임계값·가중치를 조정하지 않았다.

## CPU 호환 처리와 추가 학습 없음 검증

[저자 코드](https://github.com/tiantiaf0627/voxlect)의 고정 commit `271ae21e8d54947941874a172d32ed2ea2ebf479`를 사용했다. 원본에는 feature tensor를 `.cuda()`로 보내는 두 곳이 있어 입력 tensor의 device를 사용하도록 바꿨다. 생성자는 로컬의 작은 JSON 구성으로 encoder만 만들고, 공개된 완성 체크포인트의 모든 tensor를 읽도록 연결했다. 추가 Whisper 모델·decoder 가중치는 받지 않았다.

첫 시도는 safetensors가 중복 저장을 생략한 `embed_positions`를 누락으로 처리해 **추론 시작 전에 실패**했다. [실패 기록](../benchmarks/voxlect-small-2026-12-05/native-attempt1.json)을 남겼다. 체크포인트 메타데이터의 공유 관계를 복원한 뒤에는 strict load의 누락·초과 key가 모두 0이었다. 위치 임베딩을 임의 값으로 남겨 두지 않았다.

성공한 전체 평가에서 `eval()`·`torch.inference_mode()`를 사용했다. 실제 추론 전후 모든 state tensor의 SHA-256이 같았고 gradient가 생기지 않았으며 모든 파라미터가 CPU에 있었다. 이미 학습돼 공개된 LoRA tensor를 읽고 저자 코드의 평가 동작을 수행했으며, 새로운 LoRA 학습은 하지 않았다. 원본 GPU 환경과의 수치 동등성이나 논문 점수 재현을 주장하지 않는다.

별도 [런타임 검사](../benchmarks/voxlect-small-2026-12-05/runtime-audit.json)는 실제 미국·영국·한국어·중국어 녹음이 encoder에 **`[1,80,1500]` float32 CPU 음성 특징**으로 들어가는 것을 hook으로 확인했다. 네 녹음의 특징 해시와 logit 값도 달랐다. 15초 원음 입력은 통과했고, 저자가 제시한 15초 한계를 넘는 실제 20초 입력은 자르지 않고 거부했다. 추론 중 DNS·TCP 차단도 직접 시험했다.

모델에는 신뢰할 수 있는 Unknown 판정이 없다. 품질 검사를 우회하면 무음·소음·클리핑에도 `Romance` 같은 라벨을 출력했다. 이 점수는 보정된 확신도가 아니다. 해당 입력과 3초 음성은 기존 앱의 공유 품질·길이 검사에서 차단되는 것을 다시 확인했다. 모델 자체의 권장 3–15초 범위와 기존 앱의 10–30초 범위는 별도 제약이며, 앱에 연결할 경우 10–15초 범위를 명시적으로 처리해야 한다.

## 저장·재현

모델·원음·호환 패키지는 로컬의 Git 제외 폴더에 있다. 공개 Git에는 조건·코드·수치·해시만 기록한다. 소스 SAA FLAC 108개, SpeechOcean 원본 parquet, 모든 평가 WAV와 모델·구성·코드 해시를 [최종 검증](../benchmarks/voxlect-small-2026-12-05/validation.json)에서 확인했다. 취소한 대용량 모델은 복원하지 않았다. 앱 코드·production 의존성·설치 파일은 변경하지 않았다.

기존 Python 3.12 연구 환경과 저장된 연구 코퍼스를 준비한 뒤:

```sh
.venv-model/bin/python scripts/fetch-voxlect-small.py
.venv-bench-accent/bin/python -m pip install --no-deps \
  --target benchmarks/vendor/voxlect-compat \
  -r benchmarks/voxlect-small-2026-12-05/requirements-compat.txt
.venv-model/bin/python scripts/prepare-voxlect-benchmark.py
.venv-bench-accent/bin/python scripts/benchmark-voxlect-small.py \
  --out benchmarks/voxlect-small-2026-12-05/native-new-attempt.json
.venv-model/bin/python scripts/summarize-voxlect-small.py \
  --report benchmarks/voxlect-small-2026-12-05/native-new-attempt.json
.venv-bench-accent/bin/python scripts/check-voxlect-runtime.py
.venv-model/bin/python scripts/validate-voxlect-evidence.py
```

`--out`는 기존 파일 덮어쓰기를 거부한다. 런타임·최종 검증은 보존된 기준 `native-attempt2.json`과 고정 입력을 검사하며, 새 실행을 비교할 때는 별도 receipt를 함께 확인한다. 호환 패키지는 원본에서 사용한 Transformers·tokenizers·loralib 버전만 별도 폴더에 설치했고, 기존 Torch 2.8.0을 재사용했다.

모델 카드에는 OpenRAIL과 **비상업 사용 조건**이 명시돼 있다. 이번 작업은 로컬 평가이며 모델을 앱 배포본에 넣지 않았다. [공식 모델](https://huggingface.co/tiantiaf/voxlect-english-dialect-whisper-small), [공식 코드와 조건](https://github.com/tiantiaf0627/voxlect), [원본 revision·해시](../benchmarks/voxlect-small-2026-12-05/sources.json), [전체 결과 요약](../benchmarks/voxlect-small-2026-12-05/summary.json).

음성 출처: Weinberger, George Mason University [Speech Accent Archive](https://accent.gmu.edu/download/), CC BY-NC-SA 4.0 평가용. 중국어 모어 자료: [SpeechOcean762](https://github.com/jimbozhang/speechocean762). 원음은 재배포하지 않았다.
