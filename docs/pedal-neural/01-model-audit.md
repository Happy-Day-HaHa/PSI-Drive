# N01 — 실제 가중치 조사·실행 기록

상태: 진행 중. 전이학습 기반은 확보했지만 페달 상태 전용 가중치는 아직 확보하지 못했습니다.

- Hugging Face models/datasets API와 GitHub repository search를 실제 호출했습니다. 원본 응답은 `out/pedal-neural/source-audit/`에 저장했습니다.
- `KunFang/PedalDetection` 및 `kunfang98927/PedalDetection`은 [공식 README](https://github.com/kunfang98927/PedalDetection) 확인 결과 피아노 오디오 모델입니다. `Jzzquant/PedalNet`은 [모델 카드](https://huggingface.co/Jzzquant/PedalNet) 확인 결과 기타 이펙터용입니다. 이름만으로 자동차 모델로 채택하지 않았습니다.
- [페달 CNN 연구 원문](https://www.techscience.com/cmc/v87n2/66592/html)의 데이터 제공 항목은 `Not applicable`이며 공개 가중치·데이터 다운로드를 확보하지 못했습니다. 연구가 존재한다는 사실을 사용 가능한 체크포인트로 보고하지 않습니다.
- 공식 TorchVision MobileNetV3 Large IMAGENET1K_V2 가중치 22,132,113바이트를 실제 다운로드하고 SHA-256을 계산했습니다: `5c1a416349c4cf298f2a6a5e2600ed0ee55e604713578f5e74e6bc8bcaef7997`.
- 저장 위치: `out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth`. 출처: https://download.pytorch.org/models/mobilenet_v3_large-5c1a4163.pth
- `python -m tools.pedal_neural.audit_backbone ...`으로 기존 Drive/FineVu/Tedward 각 영상의 실제 첫 프레임에서 CPU 추론을 실행했습니다. 유한한 960차원 특징이 생성됐고 호출 시간은 약 0.057~0.082초였습니다. 3회 표본으로 처리량을 일반화하지 않습니다.
- 환경: Python 3.12, torch 2.15.0, torchvision 0.29.2, macOS arm64. 현재 실행 환경에서 CUDA·MPS는 사용 불가입니다.

실행 결과 원본: [backbone-audit.json](backbone-audit.json). 재현 명령: [모듈 README](../../tools/pedal_neural/README.md).

이 실행은 ImageNet encoder의 정상 로드·입력 처리 확인입니다. 페달 헤드는 학습하지 않았고 페달 분류 성능은 측정하지 않았습니다. 최종 모델 선정과 VideoMAE 시계열 비교는 남아 있습니다.
