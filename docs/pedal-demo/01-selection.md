# 단계 01 인수인계 — 샘플과 판정 방법 선정

- 상태: **완료**. 2026-11-17 KST.
- 실제 완료 범위: 기존 영상 실물 확인, 대체 영상 확보·선정, 공개 사전학습 가중치 다운로드·CPU 실행, 비학습 비교 실험 및 인수인계.
- 선택한 방법과 이유: **고정 ROI의 정적 기준 이미지와 정규화 상관 비교**. 확인한 발 탐지 모델은 필요한 오른발을 놓쳤으나 이 방법은 대표 세 상태를 실제 픽셀에서 구별했습니다. 전이학습은 수행하지 않았습니다.
- 다음 단계: **02만 구현 가능**. 순차 분석 스크립트·최종 결과 JSON·웹용 자산 연결·UI는 아직 구현하지 않았습니다.

## 선정 영상과 실제 확인

로컬 절대 경로:
`/Users/ihan/dev/PSI-Drive/data/real-driving/pedal-demo-selection/pedal.mp4`

[출처: Drive의 Accelerator & brake pedals (automatic)](https://www.youtube.com/watch?v=vD_2LFD2SUM), 게시일 2019-08-02. [NZTA·ACC 공식 교육 페이지](https://drive.govt.nz/restricted-licence/skills/set-up-and-get-moving/using-the-pedals-and-gearshift-auto)에서 연결한 영상입니다. 무조작 시 두 페달이 보이고, 오른발을 옮겨 발목을 내리고 들어 올리는 동작이 보이는 자동변속기 교육 장면입니다. 왼발은 정지해 있습니다. 도로 주행·압력 실측 자료로 취급하지 않습니다.

- H.264/yuv420p, 960×540, 무음, **13.320초, 25fps, 333프레임**, 약 2.52MB.
- 원본은 같은 폴더의 `drive-source.mp4`(1920×1080, 실제 스트림 67.48초). 세 풋웰 장면만 이어 붙이고 축소했습니다. **연속 촬영/연속 주행 영상이 아닙니다.** 전방·인물 장면을 분석에 넣지 않았습니다.
- 재생 영상 시작 PTS=0ms, 마지막 프레임=13280ms, 프레임 간격=40ms. 전체 순차 디코딩과 PTS 간격을 확인했고 ffmpeg 전체 디코딩도 오류 없이 끝났습니다.
- 시각은 **이 파생 영상 기준**으로 계산합니다. 아래 편집 경계는 라벨 규칙으로 사용하지 않습니다. 자동 분석에서는 갑작스러운 모습 변화도 현재 픽셀로 처리합니다.

| 출력 범위(끝 미포함) | 원본 범위(끝 미포함) | 대응 |
| --- | --- | --- |
| 0–2880ms | 27600–30480ms | 원본 = 출력 + 27600ms |
| 2880–10720ms | 34880–42720ms | 원본 = 출력 + 32000ms |
| 10720–13320ms | 49560–52160ms | 원본 = 출력 + 38840ms |

사람이 확인할 대표 시각은 아래와 같습니다. 실제 실행한 비교 점수를 함께 적었으며, 기준 이미지 자체와 다른 프레임입니다. 점수는 확률이나 검증 정확도가 아닙니다.

| 파생 영상 시각 | 눈으로 확인한 상태와 근거 | 실제 규칙 출력 / 최고 상관 / 차순위와 차이 |
| --- | --- | --- |
| 0.40초 | 무조작: 오른발은 아래 바닥, 두 페달 면이 드러남 | `none` / 0.9999 / 0.7627 |
| 2.00초 | 브레이크: 오른발이 가운데 페달로 올라가 눌림 자세, 액셀은 드러남 | `brake` / 0.9284 / 0.7026 |
| 5.20초 | 액셀: 발이 오른쪽으로 이동한 뒤 발목이 내려간 자세, 브레이크는 복귀해 보임 | `accelerator` / 0.9872 / 0.8118 |
| 8.40·9.20초 | 오른쪽 액셀 자세 유지 | 두 프레임 모두 `accelerator` / 0.9650·0.9686 |
| 12.40초 | 무조작: 오른발이 아래 바닥으로 빠지고 두 페달이 보임 | `none` / 0.8953 / 0.7300 |

기존 `data/real-driving/tedward-pedal-sample/pedal.mp4`도 새로 디코딩하여 0·2·3·4·6·8·10·13초 프레임을 확인했습니다. 오른발이 액셀을 가리고 heel-toe/클러치 조작이 겹치며 무조작의 확실한 예시를 정하기 어려워 채택하지 않았습니다. 기존 파일·메타데이터는 수정하지 않았습니다.

## 기존 가중치 우선 확인 결과

공개 검색어는 `pedal action recognition pretrained weights accelerator brake github`, `foot pedal detection YOLO pretrained model weights`, `페달 이미지 전이학습 가중치` 및 GitHub/Hugging Face 대상 검색입니다. 확인한 범위에서 바로 사용할 페달 세 상태 전용 체크포인트는 확보하지 못했습니다. 모델이 어디에도 없다는 결론은 아닙니다.

| 후보 | 실제 확인·실행 여부 | 판단 |
| --- | --- | --- |
| [자동차 페달 블랙박스 전이학습 연구, KCI](https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003177740) | 초록·서지 확인. 확인 페이지에서 코드/체크포인트 다운로드 링크 미확보, 다운로드·실행 못 함 | 논문 존재를 가중치 확보로 간주하지 않음 |
| [CNN 클래스 구분 연구, 2026 원문](https://file.techscience.com/files/onlinefirst/2026/1.29/TSP_CMC_74511/TSP_CMC_74511.pdf) | 페달 이미지 연구 후보. 공개 검색에서 원문의 데이터/자료 제공 항목 `Not applicable` 확인. 실행 파일 미확보 | 연구 성능을 이번 영상에 전용하지 않음 |
| [Tony Assi / foot-detection 모델 카드](https://huggingface.co/tonyassi/foot-detection/blob/main/README.md) | **165,725,913바이트 실제 다운로드**, 전체 state_dict 로드, CPU 6프레임 실행 성공 | 오른발 전체 탐지가 불안정하여 미채택 |

실행한 모델은 Faster R-CNN ResNet50 FPN 기반 발/신발 1종 탐지기이며, 모델 카드는 MIT로 표시합니다. 페달 상태 분류기가 아니므로 정상 탐지되더라도 별도 눌림 규칙이 필요합니다. 카드에 연결한 GitHub 저장소는 조회 시 404였지만 Hugging Face 파일은 다운로드됐습니다.

- 로컬 가중치: `/Users/ihan/dev/PSI-Drive/data/real-driving/pedal-demo-selection/fasterrcnn_foot.pth`
- 고정 revision: `2ca03a582095eb7cd7f0840a2f88ee9ed35df1e9`.
- [직접 다운로드](https://huggingface.co/tonyassi/foot-detection/resolve/2ca03a582095eb7cd7f0840a2f88ee9ed35df1e9/fasterrcnn_foot.pth), 해시는 자산 `SHA256SUMS` 참조.
- `weights=None, weights_backbone=None`로 네트워크를 만들고 2클래스 head를 지정한 뒤 `torch.load(..., weights_only=True)`로 로드했습니다. 불필요한 COCO 재다운로드나 원격 코드는 실행하지 않았습니다.
- confidence ≥0.1에서 Tedward 0초는 왼쪽 가장자리 발 일부만 0.316, 4·8초는 0건이었습니다.
- Drive 원본 28초는 0건, 35·37초는 신발 전체가 아닌 작은 밑창 조각을 각각 0.773·0.448로 잡았습니다. 표시한 박스 이미지도 직접 확인했습니다. ROI 상태 규칙의 안정적 입력으로 쓰기 어렵습니다.
- 실제 결과: `foot-model-existing/inspection.json`, `foot-model-drive/inspection.json`. 모델 후보 실패 후 아래 비학습 대안으로 진행했고 추가 학습은 시작하지 않았습니다.

## 단계 02가 구현할 구체적 방법

설정은 `data/real-driving/pedal-demo-selection/rule-probe.json`, 이미 구현해 짧게 실행한 비교 함수는 `tools/pedal_demo/selection_probe.py`의 `load_templates`, `roi_gray`, `classify_frame`입니다. 이 파일은 **선정 실험 도구**이며 최종 analyzer가 아닙니다.

1. 반드시 선정 영상(960×540)을 읽습니다. 고정 ROI는 `(x=440,y=60,width=490,height=450)`으로, 페달과 오른발의 위치·발목 자세가 바뀌는 영역입니다.
2. ROI를 회색조 96×96으로 축소합니다. 기준 이미지도 똑같이 처리합니다.
3. 각 기준과 `cv2.matchTemplate(..., TM_CCOEFF_NORMED)`의 상관을 구합니다. 클래스마다 여러 기준 중 최대값을 사용합니다.
4. 가장 높은 클래스 점수가 **0.75 이상**이고 차순위 클래스와의 차이가 **0.08 이상**이면 해당 라벨, 아니면 `null`입니다. `none`도 두 페달이 해제된 모습을 가진 기준과의 일치를 요구합니다. 단순히 발이 검출되지 않았다는 이유로 `none`을 주지 않습니다.
5. **프레임 시각·순번을 분류 함수에 넘기지 않습니다.** 움직임 유무도 조건이 아니므로 밟은 채 정지한 자세가 유지됩니다. 짧은 투표/히스테리시스는 02에서 필요할 때만 추가하며 애매한 구간을 무조건 이전 상태로 채우지 않습니다.

기준 이미지 출처(영상 시각은 재추출용이며 출력 분기가 아님): `none` 0.2·11.2·12.0초, `brake` 1.6·3.2·6.4·10.4초, `accelerator` 4.8·8.8초. 같은 영상에서 선택한 모습 비교이므로 별도 학습·검증 세트나 일반화 성능은 없습니다. 기준은 내려누르는 동작과 해제된 페달 모습을 함께 시각 확인한 프레임입니다. 판정 의미는 **영상에서 추정한 조작 자세**이며 접촉력·압력을 증명하지 않습니다.

22개 별도 확인 프레임을 실행했습니다. 대표 세 상태가 나오고 1.2·5.6·7.6·8.0·9.6·10.0·11.0초는 낮은 점수/차이 때문에 `null`이었습니다. 이동 중간 자세나 샷 변경 후의 모습 차이가 포함됩니다. 이 출력과 접촉 인화는 `rule-inspection/`에 있습니다. 전체 시간축 출력과 평활화는 아직 검증하지 않았습니다.

## 의존성·실행 명령

선정 방법에 필요한 것은 **Python 3.12 + NumPy + OpenCV headless**뿐입니다. 설치 고정 파일은 `tools/pedal_demo/requirements-selection.txt`입니다. 이미 실행 가능한 임시 환경은 `/private/tmp/psi-pedal-selection-venv`이며 임시 폴더 삭제 시 재설치합니다.

```sh
python3 -m venv /private/tmp/psi-pedal-selection-venv
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install -r tools/pedal_demo/requirements-selection.txt
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/selection_probe.py --video data/real-driving/pedal-demo-selection/pedal.mp4 --times 0.4,2,5.2,8.4,9.2,12.4 --template-config data/real-driving/pedal-demo-selection/rule-probe.json --out-dir /private/tmp/psi-pedal-recheck
```

실행 결과는 프레임 JPEG·접촉 인화와 `inspection.json`입니다. 최종 데모 JSON이 아닙니다. 실제 22프레임 실험 전체 명령, 영상 재확보·가공 명령, 기준 이미지 재추출, 미채택 모델 실행 명령은 [자산 README](../../data/real-driving/pedal-demo-selection/README.md)에 남겼습니다. 가중치 실험만 Torch 2.15.0·Torchvision 0.29.2·Pillow 13.0.0을 사용했고, 영상 확보만 yt-dlp 2026.10.26과 ffmpeg 8.1을 사용했습니다. 이들은 비학습 추론 실행에는 필요하지 않습니다.

## 파일·계약·남은 작업

생성 파일:

- `docs/pedal-demo/01-selection.md` — 이 인수인계.
- `tools/pedal_demo/selection_probe.py`, `requirements-selection.txt` — 짧은 프레임 실험 및 선정 방법 의존성.
- `data/real-driving/pedal-demo-selection/` — 영상·가중치·기준 이미지·설정·출처·디코딩 검증·실험 결과·해시·재현 안내. 미디어/가중치는 폴더 `.gitignore`에 따라 Git에서 제외됐으며 현재 로컬에 실제 존재합니다. 새 clone에는 영상과 기준 이미지 재확보가 필요합니다.
- `docs/PEDAL_DEMO_AGENT_HANDOFF.md` — 01 완료, 02–04 대기 유지.
- `agent_log/20261117_100447.md` — 새 작업 기록.

02는 순차 디코딩하는 `tools/pedal_demo/analyze.py`를 구현하고 이 비교 함수를 재사용하거나 옮기십시오. OpenCV의 실제 디코딩 PTS(ms)를 사용하고, 필요하면 5–10Hz 정도로 표본화하십시오. 현재 파일은 CFR 25fps지만 임의의 FPS 값으로 시간을 재구성하지 마십시오. 원본은 보존하고 이 `pedal.mp4`와 같은 시간축의 웹용 복사본을 준비해야 합니다.

02→03 계약은 실행 안내 그대로입니다. `video`, `duration_ms=13320`, `method`, `samples:[{time_ms,label}]`; label은 `accelerator|brake|none|null`. 첫 표본 0ms, 오름차순, 다음 표본까지 상태 유지, 마지막 표본은 duration까지 유효입니다. `video`는 실제 웹 접근 경로를 02에서 정합니다. 대표 시각 정답표·현재 실험 JSON을 최종 결과로 복사하지 않습니다.

알려진 한계와 미완료:

- 전체 프레임을 순서대로 **디코딩**했지만 전체 프레임 **판정 결과 JSON**은 생성하지 않았습니다. 분석 CLI·평활화·UI·브라우저 검증은 02–04 범위입니다.
- 고정 카메라·신발·조명·ROI 전용입니다. 눌림과 단순 얹기를 모든 상황에서 구분하는 방법은 아닙니다. 애매한 전환은 `null`로 두고, 02에서 실제 프레임을 대조해 필요하면 같은 샘플의 기준/ROI를 조정합니다.
- 편집점 2.88·10.72초는 실제 연속 동작/반응시간이 아닙니다. 시연에서도 편집 교육 영상이라는 사실을 유지하십시오. 압력·속도·점수·안전 판정은 산출하지 않습니다.
- [공식 이용 조건](https://drive.govt.nz/about-us/terms-of-use)은 수정·상업 사용에 별도 조건을 둡니다. 이 영상의 수정·외부 시연·공개 배포 허가를 확인한 것은 아닙니다. 로컬 기능 확인으로 제한하고 공개 배포하지 않았습니다. 외부 문의도 보내지 않았습니다.
- 이번 선정은 단일 샘플 기능 시연 준비 완료이며 실제 차량 성능 검증이나 전체 시연 구현 완료가 아닙니다.
