# 오픈소스 발음 평가 모델 실제 비교 — 2026-12-05

후속 [미국식 발음 대조 실험](american-accent-check.md)도 완료했다. 이 문서의
Phonoryx 추천은 SpeechOcean 단어 오류 탐지에 대한 판단이다. 그 점수를 미국식
악센트 유사도로 바꾸어 읽을 수는 없었으며, 짧은 구간 경계의 영향도 확인했다.

**단어 오류 탐지의 균형은 이 실험에서 Phonoryx context가 가장 좋았다.**
OpenPronounce 증류 모델은 더 빠르고 오지적이 적지만 실제 오류도 더 많이 놓쳤다.
Pronunciada의 교정 API로 바꾸는 것만으로 큰 품질 향상이 생기지는 않았다.
이는 실제 모델 추론 결과이며, 논문의 수치를 옮긴 표가 아니다.

실험 코드와 모든 파생 출력: [comparison-2026-12-05](../benchmarks/comparison-2026-12-05).
[사전 실험 조건](../benchmarks/comparison-2026-12-05/protocol.md),
[전체 통계·신뢰구간](../benchmarks/comparison-2026-12-05/summary.json),
[소스 버전·모델 해시](../benchmarks/comparison-2026-12-05/provenance.json).

## 무엇을 넣고 어떻게 평가했나

SpeechOcean762 공식 test split에서 이전 실험과 **완전히 같은 250개 녹음**을
사용했다. 125명당 두 녹음, 총 1,558단어, 성인 녹음 122개와 아동 녹음 128개다.
모든 모델에 녹음 전체와 읽을 문장을 넣었다. 사람의 단어 정확도 **8/10 미만**을
오류로 정했으며, 평가 중 모델 학습이나 임계값 탐색을 하지 않았다.

Apple M5 Pro / 메모리 24 GiB / macOS 26.7.2 / CPU 4스레드. 모델은 순서대로
실행했다. 유료 API나 API 키를 사용하지 않았다. 아래 시간은 모델 호출 시간이며
마이크 녹음, GUI, 설치·다운로드 시간을 포함하지 않는다.

## 같은 단어에서 비교한 결과

Phonoryx가 사전 밖 단어 때문에 두 문장에서 실패했다. 따라서 이 표는
**일곱 설정 모두 평가한 공통 1,546단어**에서 비교했다. 이 중 사람 기준 오류는
135개다. 정밀도는 지적한 단어 중 실제 오류 비율, 재현율은 실제 오류를 찾아낸
비율이다. F1은 두 비율의 균형 지표다. 어떤 값도 앱 전체의 “정확도 %”가 아니다.

| 설정 | 정밀도 | 재현율 | F1 | 단어 점수 상관 r | warm p50 / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pronunciada 기존 prob <0.6 | 44.4% | 62.2% | 0.519 | 0.585 | 52 / 82 ms |
| Pronunciada coaching careful | 46.3% | 65.2% | 0.542 | 0.585 | 52 / 82 ms |
| Pronunciada coaching balanced | 32.1% | 77.0% | 0.453 | 0.585 | 52 / 82 ms |
| OpenPronounce 증류 | 66.3% | 42.2% | 0.516 | 0.657 | 108 / 158 ms |
| OpenPronounce 원본 | 67.4% | 44.4% | 0.536 | 0.639 | 207 / 331 ms |
| Phonoryx context-v1¹ | 65.2% | 63.7% | **0.644** | 0.709 | 606 / 765 ms |
| Phonoryx temporal-v2b¹ | 56.9% | 73.3% | 0.641 | **0.720** | 497 / 576 ms |

¹ Phonoryx는 정확도 회귀 점수 **80/100 미만**을 지적으로 정의했다. 실험 전에
고정한 예시 판정선이며, 저자가 검증한 기본 오류 탐지 임계값은 아니다. 다른
모델은 각 설정의 기본 단어 판정을 사용했다. 서로 다른 판정선을 가진 모델을
한 표에 놓았다는 점을 감안해야 한다. Coaching 두 행의 연속 점수 r은 동일한
기저 word probability이며, 교정 API 자체의 별도 연속 예측력을 뜻하지 않는다.

점수의 순위 구분력인 오류 ROC AUC는 context **0.930**, temporal **0.942**,
기존 방식 **0.907**, OpenPronounce 증류 **0.881**이었다. 임계값은 바꾸지 않았다.
화자 단위 paired bootstrap 2,000회에서 context의 기존 방식 대비 F1 차이
95% 구간은 **+0.051∼+0.202**였다. 이는 이 표본과 판정선의 결과이며 새로운
화자 집단에서 같은 향상을 보장하지 않는다.

## 실패와 전체 입력 기준 결과

| 계열 | 성공한 녹음 / 요청 | 평가 단어 / 전체 | 경고가 나온 녹음 |
| --- | ---: | ---: | ---: |
| Pronunciada 세 설정 | 250 / 250 | 1,558 / 1,558 | 1 |
| OpenPronounce 증류 | 250 / 250 | 1,558 / 1,558 | 6 |
| OpenPronounce 원본 | 250 / 250 | 1,558 / 1,558 | 7 |
| Phonoryx 두 헤드 | 248 / 250 | 1,546 / 1,558 | 문장용 품질 gate 없음 |

Phonoryx 실패는 index 1055의 `grift`, index 635의 `dv`가 CMUdict에 없어서였다.
정답 발음이나 사람이 매긴 점수를 보고 발음을 보충하지 않았다. 실패를 삭제하지
않고 오류와 traceback을 저장했다. Phonoryx 커버리지는 녹음 기준 99.2%, 단어 기준
99.23%다. 실패한 입력을 올바르게 평가한 것으로 세지 않는다.

Phonoryx를 제외한 모델의 전체 1,558단어 결과도 별도로 남겼다. 기존 방식의
정밀도는 **43.5%**, careful **45.6%**, balanced **31.5%**다. 공통 단어 표의
44.4% 등과 다른 이유는 비교 대상 단어 수가 다르기 때문이다. OpenPronounce의
정밀도·재현율은 이 제외로 변하지 않았다.

위 주 표는 품질 경고가 나온 녹음도 유지한다. 실제 서비스에서 경고 입력의
결과를 숨기면 평가 가능한 범위와 지표가 달라진다. 예를 들어 OpenPronounce
증류 모델은 경고 6개를 제외하면 1,524단어에서 정밀도 **60.7%**, 재현율 **32.2%**다.
이 조건부 통계와 성인·아동별 기술 통계도 summary.json에 있다.

## 문장 점수와 실행 비용

| 계열 | 문장 총점 Pearson r | MAE /100 | init / 첫 호출 | 과정 전체 peak RSS² |
| --- | ---: | ---: | ---: | ---: |
| Pronunciada | 0.800 | 6.98 | 0.45 / 0.12 s | 1.53 GiB |
| OpenPronounce 증류 | 0.826 | 6.88 | 5.20 / 5.05 s | 2.11 GiB |
| OpenPronounce 원본 | 0.814 | 6.88 | 2.05 / 1.97 s | 4.01 GiB |
| Phonoryx | 제공하지 않음 | — | 28.08 / context 0.93 s | 2.58 GiB |

² RSS에는 전체 parquet 로딩과 Python 의존성도 들어 있다. 앱의 상주 메모리나
모델만의 메모리와 동일하지 않다. init은 runner가 측정한 모델 초기화 구간으로,
그 전의 Python·모듈 import까지 포함하는 전체 프로세스 시작 시간은 아니다.
첫 호출은 초기화 후 별도 측정했으며 일부 첫 실행 JIT 비용이 포함될 수 있다.
temporal은 같은 프로세스에서 context 다음에 실행했으므로 독립 cold-start 비교가
아니다. 별도 cold-start 반복 실험 없이 p50만으로 첫 실행 속도를 약속할 수 없다.

문장 r의 화자 bootstrap 95% 구간은 기존 **0.742∼0.850**, 증류
**0.739∼0.883**, 원본 **0.729∼0.872**였다. r=0.826을 82.6% 정답률로 읽으면 안 된다.
문장 점수가 조금 높아 보여도 단어 오류를 더 잘 찾아낸다는 뜻은 아니다.

## 실제 음성을 바꿔 넣은 기능 검사

macOS Samantha로 만든 2.181초의 `Could I get a small coffee, please?`를 넣고,
참조 문장의 coffee를 tea로 바꿨다. 별도로 전혀 다른 문장, 4초 무음, 고정 seed
잡음도 넣었다. [입력 해시·검증](../benchmarks/comparison-2026-12-05/challenges/manifest.json),
[전체 출력](../benchmarks/comparison-2026-12-05/challenges/summary.json).

| 설정 | 올바른 coffee 지적 | 음성 coffee / 참조 tea 지적 | 무음·잡음 처리 |
| --- | --- | --- | --- |
| 기존 Pronunciada | 없음 | **있음** | 둘 다 재녹음 경고 |
| coaching careful | 없음 | 없음 | 둘 다 재녹음 경고 |
| coaching balanced | coffee 없음, please 지적 | tea 없음 | 둘 다 재녹음 경고 |
| OpenPronounce 증류 | 없음 | **있음** | 둘 다 품질 경고 |
| OpenPronounce 원본 | 없음 | 없음 | 둘 다 품질 경고 |
| Phonoryx context | 없음 | **있음** | 무음 오류, 잡음은 점수 출력 |
| Phonoryx temporal | 없음 | 없음 | 무음 오류, 잡음은 점수 출력 |

예를 들어 context의 coffee 정확도 회귀 점수는 **99.7/100**, 같은 음성에 대한
tea는 **37.6/100**이었다. 증류 모델의 tea 오류 확률은 **0.625**였으며 기본
판정에서 지적했다. Temporal은 이 대조에서 tea **96.5/100**을 내어 놓쳤다.
단어 상관계수가 높다는 이유만으로 temporal을 제품의 기본 모델로 택하기 어렵다.
이 예시는 기능 검사이며 사람 발음에 대한 추가 정확도 표본으로 세지 않았다.

다른 문장 입력은 모든 계열이 여러 단어를 지적했다. OpenPronounce는 문장 불일치
경고도 냈고, Pronunciada는 이 샘플에서 문장 불일치에 대한 재녹음 경고 없이 낮은
점수와 단어 지적을 냈다. Phonoryx 문장 adapter에는 이 경고가 구현되어 있지 않다.
입력 품질 경고를 무시하고 반환된 점수를 그대로 보여주면 안 된다.

처음 macOS TTS를 제한된 환경에서 실행했을 때 0-frame 파일이 생성되어 그 기능
검사는 무효 처리했다. 호스트 음성 서비스로 다시 생성하고 길이·파형·해시를
확인한 뒤 모든 기능 검사를 다시 실행했다. 위 결과는 검증된 입력만 사용한다.

## 연결 방식과 라이선스

OpenPronounce 1.1.0은 공식 문서의
`acoustic=False, transcription=False, prosody=False` 경로를 사용했다. 학습된
점수와 단어 피드백은 유지하며, 온라인 TTS·불필요한 ASR·표시용 pitch contour를
생략하는 모드다. 따라서 이것은 기본 모든 기능의 전체 지연 시간 실험이 아니다.
원본과 증류의 서로 다른 word/scorer bundle 선택은 라이브러리에 맡겼다.

Phonoryx의 기본 공개 API는 한 단어만 받으며 문장을 넣으면 실제로 오류가 났다.
저장소 `benchmarks/evaluate_release.py`의 문장 전체 feature 추출과 단어별 head
호출 알고리즘을 [adapter](../scripts/compare-models.py)로 연결했다. 참조 발음은
텍스트만으로 CMUdict 첫 변형을 선택했다. 평가용 정답 phone이나 정답 경계 시각을
넣지 않았다. 문장 총점·스트레스·문장용 입력 gate를 만들어 낸 것은 아니다.

- [Pronunciada](https://github.com/moglearn/pronunciada): 현재 번들 엔진과 개별
  리소스의 라이선스는 [기존 고지](../THIRD_PARTY_NOTICES.md)에 유지했다.
- [OpenPronounce](https://github.com/OpenPronounce/OpenPronounce/blob/main/LICENSING.md):
  현재 코드·배포 scorer·증류 가중치는 AGPL-3.0-or-later 조건이다.
- [Phonoryx](https://github.com/zhihz/Phonoryx/blob/main/MODEL_LICENSE.md): 코드 MIT,
  SenseVoice와 연구 head는 별도 FunASR Model Open Source License Agreement 1.1이다.
  코드의 MIT 표기만으로 가중치 조건까지 판단할 수 없다.

새 후보의 패키지와 가중치는 실험용 격리 환경에만 받았다. 현재 배포된 Sayday
v1.1.0의 엔진과 설치 파일은 바꾸지 않았다. 이 보고서의 후보별 기능 검사는
Python adapter에서의 실제 추론이며, 모든 후보를 Electron UI에 넣어 배포한
테스트라는 뜻이 아니다. 기존 앱의 GUI·패키지 검증은 [별도 기록](performance.md)에 있다.

## 적용 판단과 범위

단어 교정 품질을 높일 다음 후보는 **Phonoryx context**다. 이 표본의 오류 탐지
균형과 coffee/tea 기능 검사가 그 선택을 뒷받침한다. 다만 사전 밖 단어 처리,
문장 입력 품질 검사, 배포 용량·초기화 최적화와 가중치 이용 조건을 제품에 반영해야 한다.
가벼운 기본 연습에는 현재 Pronunciada가 빠르고, 문장 점수·오지적 감소를 중시하면
OpenPronounce 증류가 유용한 다른 선택이다. Careful/balanced로 판정만 바꾸는 것은
근본적인 개선으로 보기 어렵다.

**한국인 발음에 대한 성능은 아직 검증되지 않았다.** 이 데이터는 중국어 모어
학습자이며 아동도 포함한다. 세 계열의 scorer는 이 데이터의 train split을 이용해
학습·보정되었으므로, 화자가 분리된 test라도 새로운 집단에 대한 독립 검증은 아니다.
250개는 전체 test 2,500개의 일부다. 마이크로 녹음한 사용자의 실제 발음이나 한국인
집단에 대해 위 수치가 그대로 나온다고 주장하지 않는다.

출처: Zhang et al., *speechocean762: An Open-Source Non-native English Speech Corpus
For Pronunciation Assessment*, Interspeech 2021.
[공식 데이터](https://www.openslr.org/101/),
[사용한 mirror](https://huggingface.co/datasets/mispeech/speechocean762).
원본 데이터 CC BY 4.0. 원음은 공개 저장소나 앱에 포함하지 않았다.
