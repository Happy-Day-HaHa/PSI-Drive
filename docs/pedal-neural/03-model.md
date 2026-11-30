# N03 — 최초 실제 학습 및 시계열 비교

상태: 초기 개발 실험 완료, 요구 성능 미달. 최종 모델 선정·독립 평가·제품 연결은 미완료입니다.

## 실제 데이터

[development-labels-v1.jsonl](development-labels-v1.jsonl) 74장: 학습 52, 검증 21, 미사용 보류 사진 1장입니다. accelerator: 눌림 6 / 해제 25 / 불명 43, brake: 눌림 17 / 해제 50 / 불명 7입니다. 사진 해제 예시, 수동 운전 풋웰, VW Lupo 페달 카메라를 검수했습니다. E30 검증 영상의 액셀은 가림 때문에 불명으로 남겼습니다.

이는 초기 개발용 시각 판정 라벨입니다. 압력 센서 정답이 아니며 독립 재검수를 마친 최종 시험 라벨도 아닙니다. 현재 눌림 예시가 특정 촬영 조건에 편중돼 있습니다. 미사용 사진을 최종 범용성 시험으로 둔갑시키지 않도록 `final_test_eligible: false`를 기록했습니다.

## MobileNetV3 기반 모델

실행 명령:

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -u -m tools.pedal_neural.train --manifest docs/pedal-neural/development-labels-v1.jsonl --backbone out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth --out out/pedal-neural/models/development-v1.pt --epochs 20 --batch-size 8
```

- CPU에서 20에포크를 실제 학습했습니다. pretrained backbone은 고정하고 페달 상태·판독 가능성 head를 학습했습니다.
- 최저 검증 손실 체크포인트는 6에포크, 42 optimizer steps, val loss 0.434397입니다. 전체 기록: [development-v1.history.json](development-v1.history.json).
- 가중치: `out/pedal-neural/models/development-v1.pt`.
- SHA-256: `143481dd2b37b75a56aa185f18a168813838ff117106f2434b84146e87c76c8a`.
- `--research` 추론으로 다른 원본 E30의 풋웰 추출 영상 60초를 실제 처리했습니다. 200ms 표본 300개가 생성됐고 **모두 null**이었습니다. 입력 파일 해시와 모델 해시는 `out/pedal-neural/development-v1-e30-inference.json`에 있습니다.
- 연구용 파일만 생성했으며 현재 업로드 API의 템플릿 분석 경로를 바꾸지 않았습니다.

## VideoMAE 기반 모델

- `MCG-NJU/videomae-base` revision `dc740ceda42fce44faed2ea03c6d447db72f6af9`의 실제 safetensors 376,873,760바이트를 확보하고 원격 LFS SHA-256과 대조했습니다.
- 가중치 SHA-256: `bc053ca2840a038b1068269a4eec06ca569689e9a1ed9376a5b2b8a111be5290`. [다운로드 manifest](videomae-manifest.json), [실제 CPU 실행](videomae-audit.json).
- 이 가중치는 CC-BY-NC-4.0 표시이며 현재 지역 연구 실험 후보입니다. 최종 사용 목적에 맞는 후보 확정은 남아 있습니다.
- 실제 연속 16프레임에서 missing encoder weights 없이 실행됐습니다. 출력 `[1,1568,768]`, 단일 CPU 호출 약 0.742초입니다. 이는 1회 측정이며 처리량 보장이 아닙니다.
- `compare_temporal`로 동일한 학습/검증 분할을 사용했습니다. 8Hz·16프레임의 중심 시각 문맥을 사용하며 경계는 프레임 반복으로 채웁니다. 정적 사진은 실제 같은 프레임을 반복하고 가짜 동작을 생성하지 않습니다. 입력 camera-view crop과 해시를 캐시 키에 포함합니다.
- 실제 encoder 특징 73개를 계산하고 판정 head를 200 optimizer steps 학습했습니다. head 초기화 seed를 특징 캐시 hit/miss와 무관하게 고정했습니다.
- 실험 가중치: `out/pedal-neural/models/temporal-development-v1-reproducible.pt`.
- SHA-256: `58bf1c010f1530a1f7cbd153b5b43ddf36b4f9c2802596aa4d0e8a8218485b7d`.
- 결과: [temporal-development-v1-summary.json](temporal-development-v1-summary.json). 현재 검증 표본은 모두 null로 나왔습니다.

## 판단과 다음 작업

두 모델 모두 합격하지 않았습니다. 현재 검증 21장 중 전체 페달 상태를 판독할 수 있는 것은 해제 사진 1장뿐이고 나머지는 부분 불명입니다. 검증에 액셀·브레이크 전체 정답 클래스가 없어 이 자료의 macro-F1을 범용 정확도로 해석할 수 없습니다. 판독 가능한 그 1장도 보류하여 coverage가 0입니다.

현재 증거는 실제 학습·신경망 실행 경로가 작동하고 초기 자료로 요구 기능을 충족하지 못했다는 것입니다. 모델 계열 변경이나 임계값 하향으로 합격 처리하지 않습니다. 다음에는 다양한 차량에서 발의 이동뿐 아니라 페달 눌림/복귀를 확인할 수 있는 라벨과 검증 구간을 확보합니다. 자동 분류 결과를 그대로 정답으로 재사용하지 않습니다.

최종 독립 시험에는 독립 검수된 라벨이 필요하며 `evaluate --split test`는 현재 개발 라벨을 거부합니다. 시간 가중 성능·전환 지표·실제 업로드 경로는 아직 검증하지 않았습니다.
