# 작은 로컬 악센트 모델 실제 평가

> v1.4.0 후속 적용: Voxlect Small FP32 ONNX를 기본 악센트 모델로 연결했습니다. [앱 통합 검증](voxlect-integration.md). 아래 실험과 당시 앱 상태는 원본 기록으로 유지합니다.

2026-12-05, Apple M5 Pro / 24GB Mac에서 **새 후보 3개와 기존 모델 3개**를 CPU 4스레드로 평가했다. 원본 모델 묶음은 각각 500MB 이하로 제한했고, 새 Python 환경이나 패키지를 설치하지 않았다. 취소한 대용량 모델을 다시 받거나 실행하지 않았다.

이번 자료에서는 **미국·영국 계열 탐색은 기존 CommonAccent ECAPA를 유지하는 편이 낫다.** 새 DistilHuBERT 지역 모델은 파일이 더 작지만 느렸고 정답 수가 늘지 않았다. 한국어 모어 영향 분류는 새 WavLM도 13/30에 그쳐 실용적인 신뢰도를 확인하지 못했다. 앱·설치 파일·기본 모델은 변경하지 않았다.

## 같은 실제 녹음에서 측정한 지역 분류와 속도

아래 파일 크기는 추론에 필요한 모델·전처리·참조 파일의 합계다. Python/ONNX Runtime 공통 실행 환경은 포함하지 않는다. 시간은 10초 입력에서 WAV 해독부터 모델별 전처리·분류까지의 중앙값/p95다. 공통 품질 검사와 파일 해시 검사는 실제 수행하되 시간에서 제외했다. 메모리는 10/20초 전체 평가와 잘못된 입력 진단을 포함한 **프로세스 전체 최대 RSS**로, 모델 가중치 크기나 GUI 전체 메모리와 다르다.

| 모델 | 추론 파일 합계 | 미국 계열 /30 | 영국 계열 /30 | 합계 /60 | 10초 처리 중앙값 / p95 | 최대 RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 기존 CommonAccent ECAPA | 83.56MB | 26 | 28 | **54** | **48 / 51ms** | 931MiB |
| 새 DistilHuBERT 지역 분류, Q8 | **50.69MB** | 28 | 25 | 53 | 191 / 204ms | 799MiB |
| 새 WavLM 6층 + kNN, FP32 | 223.35MB | 26 | 24 | 50 | 159 / 298ms | 620MiB |
| 새 MilesPurvis Wav2Vec2 지역 분류, FP32 | 378.52MB | 7 | 23 | 30 | 263 / 283ms | 1,121MiB |

라벨 체계는 서로 다르다. 평가 전에 고정한 매핑으로 미국 계열과 영국 계열을 집계했다. DistilHuBERT의 북부 라벨은 Scottish/Irish를 함께 포함하므로 해당 열은 **영국·아일랜드를 포함하는 넓은 계열**이다. WavLM은 L1 최상위가 English일 때만 그 아래 지역 head의 미국/영국 판정을 성공으로 센다. 모든 모델이 한 영국 녹음을 공통 품질 검사에서 거부했으며, 이 실패도 /30·/60 분모에 남겼다.

이 자료는 개발 비교용이다. DistilHuBERT 지역 모델은 훈련 음성의 출처·화자 분할이 충분히 명시되지 않아 SAA와의 중복을 배제할 수 없다. WavLM의 기존 SAA 일부도 아래 설명처럼 정규화 단계에 노출됐을 수 있다. 이 표로 새 모집단의 정확도나 모델 간 통계적 우위를 주장하지 않는다.

## 한국어·중국어 모어 영향은 별도 과제

WavLM 참조 명단과 scaler 원본 명단에 **없는 한국어 모어 화자 30명**을 메타데이터로 먼저 선정했다. 30명 중 12명은 이전 프로젝트 평가에서 사용한 음성이고 18명은 추가로 저장했다. 모델 출력으로 사람을 고르지 않았다. 나이 18–60세, 한국 출생, 영어 시작 나이 5세 이상이며 남성 13명·여성 17명이다.

| L1 분류 모델 | 위 한국어 30명 Top-1 / Top-3 | 별도 SpeechOcean 중국어 모어 125명 Top-1 / Top-3 | 10초 처리 중앙값 |
| --- | ---: | ---: | ---: |
| 새 WavLM 6층 + kNN | **13 / 17** | **31 / 66** | 159ms |
| 기존 Wav2Vec2, 11라벨 | 9 / 18 | 23 / 36 | 257ms |
| 기존 DistilHuBERT, 6라벨 | 4 / 10 | 6 / 20 | 198ms |

한국어 Top-1은 각각 43.3%, 30.0%, 13.3%이고, 중국어 Top-1은 24.8%, 18.4%, 4.8%다. WavLM은 한국어 입력 **25/30**, 중국어 입력 **113/125**에 자체 불확실 경고도 냈다. 경고 없는 한국어 5개 중 4개를 맞혔지만, 커버리지가 5/30뿐이므로 이를 높은 전체 신뢰도로 표시하면 안 된다.

지역 분류용 새 DistilHuBERT·MilesPurvis와 기존 ECAPA에는 Korean/Mandarin L1 라벨이 없다. 이 모델들의 한국어 정답률을 만들지 않았다. 실제로 ECAPA는 위 한국어 30개 중 21개에 `us`를, 새 지역 DistilHuBERT는 28개에 미국 계열을 출력했다. 지원하지 않는 입력도 기존 라벨로 강제 분류하므로, US 라벨을 원어민 수준이나 모어·국적 증명으로 해석할 수 없다.

## 원본·작은 변환본 검증

원본과 변환본에 고정된 실제 SAA 90명의 첫 10초를 모두 넣었다. Q8 채택 조건은 Top-1 및 Top-3 집합 일치율 각각 98% 이상, 최대 softmax 차이 0.03 이하였다. 정답률에 맞춰 변환 방식을 고르지 않았다.

| 새 후보 Q8 | Top-1 일치 /90 | Top-3 집합 일치 /90 | 최대 차이 | 채택 |
| --- | ---: | ---: | ---: | --- |
| WavLM + kNN | 84 | 62 | 0.2024 | 거절, FP32 사용 |
| 지역 DistilHuBERT | 89 | 89 | 0.0132 | 채택, 50.69MB |
| MilesPurvis 지역 Wav2Vec2 | 84 | 82 | 0.5060 | 거절, FP32 사용 |

두 Transformers 후보의 FP32 ONNX는 원본 float32 checkpoint와 90/90 Top-1·Top-3 집합이 일치했다. WavLM의 원본은 저자가 공개한 ONNX이며, 이 실험에서 새 Torch WavLM checkpoint를 받아 동등성을 주장하지 않았다.

대신 실제 미국·한국어·중국어 녹음 세 개로 공개 원본 JavaScript worker와 별도 구현을 비교했다. 음량 정규화 값, Silero VAD 구간, 음성 window가 정확히 일치했고 kNN 출력의 최대 차이는 약 0.0000001293이었다. 이 검증은 음성 전달과 전·후처리를 확인한 것이며, 낮은 분류 정확도를 보완해 주는 성능 지표는 아니다.

## 음성과 누수 방지

실제 사람 **233명**, 저장된 입력 **309개**를 각 모델에서 평가했다. 기존 215명의 10초 입력과 76개의 20초 길이 비교, 추가 한국어 18명의 10초 입력이다. 길이별 입력과 한국어 30명 부분집합을 별도 사람 수로 더하지 않았다. 6개 모델의 1,854개 입력 평가 중 12개는 공통 품질 검사에서 거부됐다. 나머지 1,842개의 분류 호출, 잘못된 입력 원시 진단 24개, 워밍업 6개가 실행됐다.

WavLM은 SAA 참조 2,134개를 검색하는 모델이다. 기존 SAA90과 겹치는 **66개 참조를 L1 head·지역 head·최근접 검색에서 모두 제외**한 다음 평가했다. 이미 L2 정규화된 참조 벡터만 공개돼 있어 원본 scaler를 다시 학습할 수는 없다. 따라서 scaler에 들어간 이전 SAA 일부는 개발용 결과로만 취급하고, 별도 한국어 30명과 외부 SpeechOcean 125명 결과를 구분했다. 공개된 대규모 사전학습 데이터에 음성이 전혀 없었다는 보장은 하지 않는다.

SpeechOcean은 중국어 모어 성인 61명·아동 64명이다. 같은 화자의 짧은 영어 낭독들을 순서대로 이어 붙인 10초 입력이며 자연 대화가 아니다. SAA도 같은 문단 낭독이다. 모어·출생/거주 메타데이터는 발음 계열의 대용 라벨이고, 전문가 악센트 강도 정답이나 시민권 정답이 아니다.

모든 원음은 로컬 `benchmarks/private/`에 저장하고 원본·평가 WAV의 SHA-256을 검증했다. 음성·가중치·참조 벡터는 Git과 앱 설치 파일에 넣지 않았다. 정확도·속도 벤치마크 프로세스에는 socket 연결·DNS를 차단했고 CPU provider만 사용했다. 이 추론 프로세스에는 Torch가 import되지 않았다. 무음·소음·너무 짧은 음성·클리핑은 모든 모델에서 앱 품질 검사로 차단됐다. 원시 모델의 강제 라벨 진단은 이 검사를 우회한 별도 기록이다.

## 출처와 재현

- [WavLM 6층 ONNX + kNN](https://huggingface.co/alfstg/accent-id-web): 참조 데이터 CC BY-NC-SA 4.0, 연구·비상업 범위. WavLM encoder 207.64MB에 VAD·참조 파일이 추가된다.
- [지역 DistilHuBERT](https://huggingface.co/ummonk/distilhubert-finetuned-accents): 카드 표기 Apache 2.0, 12개 지역 라벨. 기존 앱의 6-L1 DistilHuBERT와 다른 모델이다.
- [MilesPurvis 지역 Wav2Vec2](https://huggingface.co/MilesPurvis/english-accent-classifier): 카드 표기 MIT, 6개 지역 라벨.
- 기존 모델·라이선스·이전 평가: [L1 실험](l1-accent-check.md), [CommonAccent 실험](american-accent-check.md).
- 실제 녹음: Weinberger, George Mason University [Speech Accent Archive](https://accent.gmu.edu/download/), CC BY-NC-SA 4.0 평가용. [SpeechOcean762 원 출처](https://github.com/jimbozhang/speechocean762).

정확한 revision·파일 해시와 실행 환경은 [결과 폴더](../benchmarks/light-accent-2026-12-05)에 있다. [고정 실험 조건](../benchmarks/light-accent-2026-12-05/protocol.json), [새 한국어 선정 명단](../benchmarks/light-accent-2026-12-05/novel-korean-selection.json), [모든 출력의 요약](../benchmarks/light-accent-2026-12-05/summary.json), [원본 JS 비교](../benchmarks/light-accent-2026-12-05/published-worker-parity.json)를 함께 확인할 수 있다.

기존 연구용 음성과 실행 환경을 준비한 뒤 아래 순서로 재현한다. 완료된 결과 파일은 덮어쓰지 않는다.

```sh
.venv-model/bin/python scripts/fetch-light-accent-models.py
.venv-model/bin/python scripts/prepare-light-accent-benchmark.py
.venv-model/bin/python scripts/run-light-accent-suite.py --resume
.venv-model/bin/python scripts/summarize-light-accent.py
.venv-model/bin/python scripts/prepare-light-accent-parity.py
node scripts/check-light-accent-parity.mjs
```

`--resume`은 완료된 receipt를 재사용한다. 실제 추론을 새로 반복하려면 먼저 결과 폴더의 `*-fidelity.json`과 `*-benchmark.json`을 별도 보관 폴더로 옮겨 원본을 보존한 뒤 실행한다. 요약·검증 명령은 새 receipt로 다시 집계한다. 이 실험을 위해 앱의 production dependency·배포 파일을 바꾸거나 새 모델을 기본값으로 추가하지 않았다.
