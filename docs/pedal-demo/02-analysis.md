# 단계 02 인수인계 — 실제 픽셀 분석과 로컬 재생 자산

- 상태: **완료**, 2026-11-17 KST. 실행 프롬프트의 A–F를 확인했습니다.
- 실제 완료 범위: 순차 분석 CLI, 실제 결과 JSON, 같은 시간축의 웹용 영상 복사본, 구간·계약·실패 처리·재실행 확인.
- 선택한 방법과 이유: 01의 정적 ROI 템플릿 비교를 그대로 사용했습니다. 전체 구간에서 대표 세 상태가 나와 ROI·기준 이미지·임계값을 조정하지 않았습니다. 정지 자세도 비교하므로 움직임이 없다고 무조작으로 바꾸지 않습니다.
- 미실행: **단계 03 UI·단계 04 통합 시연**. 웹 서버·브라우저를 실행하지 않았으며 전체 기능 시연 완료를 뜻하지 않습니다.

## 설치·재분석·영상 연결

작업 디렉터리와 실제 사용한 환경입니다. Python 3.12.7, NumPy 2.5.5, OpenCV headless 5.0.0.93(런타임 표기 5.0.0), macOS arm64에서 실행했습니다. 기존 `/private/tmp/psi-pedal-selection-venv`를 재사용했습니다. 이 임시 환경이 없으면 다음 두 설치 명령으로 준비합니다. Torch·가중치·추가 서버는 필요하지 않습니다.

```sh
cd /Users/ihan/dev/PSI-Drive
python3 -m venv /private/tmp/psi-pedal-selection-venv
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install -r tools/pedal_demo/requirements-selection.txt
```

아래가 실제 분석·연결 명령입니다. 영상 복사본이 이미 있으면 `cp -n`은 보존하므로 `cmp`로 동일성을 확인합니다. 다른 파일이 있으면 먼저 그 파일을 별도 보존한 후 이 샘플을 복사하십시오. 분석기는 영상을 복사하거나 재인코딩하지 않습니다.

```sh
mkdir -p apps/web/public/pedal-demo
cp -n data/real-driving/pedal-demo-selection/pedal.mp4 apps/web/public/pedal-demo/pedal.mp4
cmp data/real-driving/pedal-demo-selection/pedal.mp4 apps/web/public/pedal-demo/pedal.mp4
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/analyze.py --video data/real-driving/pedal-demo-selection/pedal.mp4 --config data/real-driving/pedal-demo-selection/rule-probe.json --out apps/web/public/pedal-demo/result.json
```

실제 결과(exit 0):

```text
Wrote apps/web/public/pedal-demo/result.json: 333 samples, 13320 ms, video=/pedal-demo/pedal.mp4
```

기존 결과를 입력으로 읽지 않는 재실행도 다음과 같이 수행했고 `cmp` exit 0으로 바이트 동일함을 확인했습니다.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/analyze.py --video data/real-driving/pedal-demo-selection/pedal.mp4 --config data/real-driving/pedal-demo-selection/rule-probe.json --out /private/tmp/psi-pedal-02-rerun.json
cmp apps/web/public/pedal-demo/result.json /private/tmp/psi-pedal-02-rerun.json
```

CLI의 `--web-video`를 생략하면 `/pedal-demo/<입력 영상 파일명>`을 기록합니다. 이번 입력 이름은 `pedal.mp4`이므로 `/pedal-demo/pedal.mp4`입니다. 경로를 바꾸면 예를 들어 `--web-video /pedal-demo/another.mp4`를 지정하고 **같은 입력 영상**을 `apps/web/public/pedal-demo/another.mp4`에 별도로 복사해야 합니다. CLI는 웹 파일의 존재·동일성을 대신 확인하지 않으므로 위 `cmp` 절차가 필요합니다. `--out` 위치에서 영상 URL을 추측하지 않습니다.

자산이 누락된 새 clone에서는 [선정 자산 README](../../data/real-driving/pedal-demo-selection/README.md)의 영상 확보·가공·템플릿 재추출 절차를 먼저 수행합니다. 원본이나 템플릿을 결과 JSON으로 대체할 수 없습니다. 해당 README에 원본 출처·원본↔파생 시각 대응과 기준 이미지 추출 명령이 있습니다.

## 파일과 최종 설정

| 경로(저장소 기준) | 내용 |
| --- | --- |
| `tools/pedal_demo/analyze.py` | 추가한 분석 CLI. 프레임을 하나씩 디코딩하며 이전 결과·inspection JSON을 읽지 않음 |
| `tools/pedal_demo/selection_probe.py` | `load_templates`, `classify_frame` 재사용. 읽기 불가능한 템플릿 오류 문구만 명확하게 수정 |
| `tools/pedal_demo/requirements-selection.txt` | 기존 고정 의존성 그대로 사용 |
| `data/real-driving/pedal-demo-selection/rule-probe.json` | 기존 최종 설정 그대로 사용 |
| `data/real-driving/pedal-demo-selection/templates/*.png` | 기존 9개 기준 이미지 그대로 사용, 로컬·Git 제외 |
| `apps/web/public/pedal-demo/pedal.mp4` | 바이트 동일한 로컬 웹 영상, Git 제외 |
| `apps/web/public/pedal-demo/result.json` | 실제 생성 결과, Git 제외·명령으로 재생성 |
| `apps/web/public/pedal-demo/.gitignore` | MP4·result.json의 Git 추적 방지 |
| `data/real-driving/pedal-demo-selection/analysis-02-inspection/` | `validation.json`, `segments.json`, 시각 대조 접촉 인화 `overview-1..4.jpg`, `transitions-1..2.jpg`, `transitions-late.jpg`(이미지는 Git 제외) |
| `docs/PEDAL_DEMO_AGENT_HANDOFF.md` | 단계 02 완료, 단계 03·04 대기 |
| `agent_log/20261117_102251.md` | 이번 요청의 별도 작업 기록 |

로컬 원본 절대 경로는 `/Users/ihan/dev/PSI-Drive/data/real-driving/pedal-demo-selection/pedal.mp4`이며, 웹 복사본은 `/Users/ihan/dev/PSI-Drive/apps/web/public/pedal-demo/pedal.mp4`입니다. 둘 다 H.264/yuv420p, 960×540, 25fps, 333프레임, 13.320초입니다. 영상은 재인코딩하지 않았습니다.

두 파일의 SHA-256:

```text
26b974002acda46f2ffb0fe551507567f9c16960ced9b6af457faf9270a23267
```

고정 ROI `(440,60,490,450)` → 회색조 96×96 → 기준별 `TM_CCOEFF_NORMED` → 클래스별 최대 점수입니다. 최고 점수 ≥0.75, 다른 클래스와의 차이 ≥0.08이면 해당 클래스이며 아니면 JSON `null`입니다. 기준은 none 3개·brake 4개·accelerator 2개입니다. 비교 함수에 시각·프레임 번호·편집 경계를 전달하지 않습니다. 설정의 재추출용 시각은 추론 분기에 쓰지 않습니다.

표본화·평활화는 추가하지 않았습니다. **실제 디코딩 PTS로 모든 프레임을 판정(이 파일은 25Hz)**하며, `CAP_PROP_POS_MSEC`에서 첫 PTS를 빼 영상 시작 기준으로 정규화한 후 정수 ms로 반올림합니다. 이번 파일은 PTS 0–13280ms, 간격 40ms입니다. 프레임 순번×FPS로 표본 시각을 만들지 않습니다. 길이는 마지막 PTS에 스트림의 CFR 프레임 주기를 더해 계산하고, 전체 PTS 간격·메타데이터 프레임 수와 실제 디코딩 수를 확인합니다. 웹 복사본의 ffprobe 결과도 start=0, duration=13.320000, nb_frames=333, r_frame_rate=25/1입니다. 이 최소 도구는 CFR만 지원하며 PTS 누락·역행·불규칙 간격(VFR)은 명확하게 거부합니다.

## 03이 사용할 결과 계약

계약 변경은 없습니다. JSON 최상위는 `video`, `duration_ms`, `method`, `samples`입니다.

- `video`: `/pedal-demo/pedal.mp4`. 로컬 웹 루트 `apps/web/public` 아래 실제 복사본과 대응합니다.
- 결과 JSON의 웹 경로: `/pedal-demo/result.json`.
- `duration_ms`: `13320`.
- `method`: 실제 정적 ROI·정규화 상관·임계값·전체 프레임 PTS·평활화 없음이 적힌 문자열입니다. 점수는 확률이 아닙니다.
- `samples`: `{time_ms, label}` 333개. 첫 시각 0ms, 마지막 13280ms, 정수·중복 없는 오름차순·모두 duration 미만입니다.
- `label`: `accelerator | brake | none | null`이며 판정 불가는 문자열이 아닌 JSON null입니다.
- 각 표본은 다음 표본 직전까지, 마지막은 13320ms까지 유효합니다. 조회는 `time_ms <= 현재시각` 중 가장 뒤의 표본을 사용합니다. 끝 시각 도달 시 UI의 표시 처리는 03에서 정합니다.

미디어·결과는 로컬에 실제 존재하지만 Git에는 포함되지 않습니다. `git check-ignore -v`에서 두 웹 자산이 새 `.gitignore`에 일치함을 확인했습니다. Git ignore는 공개 배포 방지 장치가 아니므로 이 로컬 `public` 폴더를 외부 호스팅에 배포하지 마십시오.

## 직접 확인한 결과

대표 시각은 추론 규칙이 아닌 **생성 후 확인**에만 사용했습니다. 원본 픽셀과 생성 결과의 구간 유지 규칙을 대조했습니다.

| 확인 시각 | 실제 조회 결과 | 직접 본 근거 |
| --- | --- | --- |
| 0.40초 | `none` | 오른발이 아래로 빠져 있고 두 페달이 보임 |
| 2.00초 | `brake` | 오른발이 가운데 브레이크를 누르는 자세 |
| 5.20초 | `accelerator` | 발이 오른쪽으로 옮겨지고 발목이 내려간 자세 |
| 8.40·9.20초 | `accelerator` | 오른쪽 액셀 자세가 유지됨 |
| 12.40초 | `none` | 오른발이 아래로 빠지고 두 페달이 드러남 |

`overview-1..4.jpg`의 0–13.2초 전체를 200ms 간격으로, `transitions-1..2.jpg`의 주요 전환을 앞뒤 40ms 프레임으로 직접 확인했습니다. 액셀 구간 **[4320,5480), [8120,9520)ms**에서 움직임이 줄어도 상태를 유지하며 none으로 바뀌지 않았습니다. 발의 이동 중간은 null로 남습니다. 편집 경계 전후의 관측 결과도 시간 분기 없이 현재 픽셀에서 나왔습니다. 후반 무조작 구간은 200ms 간격 대조에 더해 `transitions-late.jpg`에서 아래 짧은 null과 앞뒤 프레임 16개를 별도로 확인했습니다.

오류 확인은 별도 학습·시험 자료 없이 임시 파일로 수행했습니다. 영상 누락·기준 이미지 누락·가짜 MP4·중간에서 자른 MP4·ROI 범위 초과·잘못된 임계값·깨진 PNG·깨진 설정 JSON **모두 exit 1, 새 출력 없음**을 확인했습니다. 자른 영상은 `decoded 160, expected 333 frames`로 실패했습니다. 기존 출력이 있는 실패 실행은 그 출력을 바꾸지 않으므로 호출자는 반드시 종료 코드를 확인해야 합니다. 출력은 분석 성공 후 임시 파일에서 원자적으로 교체합니다. 자세한 기록은 `analysis-02-inspection/validation.json`에 있습니다.

## 알려진 한계와 남은 작업

결과의 null 구간(끝 미포함)은 아래와 같습니다. 66프레임·총 2640ms이며 이전 라벨이나 none으로 채우지 않았습니다.

```text
[1080,1560), [3920,4320), [5480,5840), [7520,8120), [9520,10080),
[11000,11040), [11240,11280), [11760,11800), [11880,11920), [12080,12160) ms
```

앞의 긴 null은 주로 발을 옮기는 전환입니다. 후반의 40–80ms null은 눈으로는 무조작에 가까운 모습에서도 기준과의 차이가 커지는 짧은 판정 누락·깜빡임입니다. 별도 기준 추가나 이전 상태 채우기 없이 보수적으로 남겼습니다. 직접 대조한 범위에서 지속적인 반대 상태 오판은 보이지 않았으나, 표본마다 실제 페달 힘을 검증한 것은 아닙니다.

고정 카메라·신발·조명·샘플에 맞춘 **영상상 조작 자세 추정**입니다. 압력·접촉력·속도·점수나 실제 차량 정확도를 뜻하지 않습니다. 영상은 풋웰 3개 샷의 편집본(경계 2.88·10.72초)이며 연속 주행·반응시간 자료가 아닙니다. 원본 구간 대응은 [01 인수인계](01-selection.md)에 있습니다. 출처는 Drive/NZTA·ACC 교육 영상이며, [자산 README](../../data/real-driving/pedal-demo-selection/README.md)의 출처·이용 제한을 그대로 유지합니다. 현재 로컬 기능 확인으로 한정하며 공개 배포·외부 문의는 하지 않았습니다.

다음 단계는 별도 지시 후 **03**에서 이 두 웹 경로를 연결하고 사전 분석 결과 재생임을 표시하는 것입니다. 03의 UI·타임라인·seek·브라우저 확인과 04의 통합 재시연은 모두 미수행입니다.
