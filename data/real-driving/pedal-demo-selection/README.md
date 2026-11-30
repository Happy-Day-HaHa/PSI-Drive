# 단계 01 로컬 페달 시연 자산

2026-11-17 KST. 선정 결과는 [`docs/pedal-demo/01-selection.md`](../../../docs/pedal-demo/01-selection.md)에 있습니다.

- 출처: [Drive / Accelerator & brake pedals (automatic)](https://www.youtube.com/watch?v=vD_2LFD2SUM), 게시일 2019-08-02. NZ Transport Agency Waka Kotahi(NZTA) 및 Accident Compensation Corporation(ACC)에 출처를 표시합니다.
- [공식 교육 페이지](https://drive.govt.nz/restricted-licence/skills/set-up-and-get-moving/using-the-pedals-and-gearshift-auto), [이용 조건](https://drive.govt.nz/about-us/terms-of-use).
- `drive-source.mp4`: 공개 인코딩본 video-only format 137, 1920×1080, 25fps, 실제 스트림 67.48초. 플랫폼 메타데이터는 반올림한 68초입니다.
- `pedal.mp4`: 원 영상의 풋웰 장면 세 구간을 이어 붙인 960×540, 25fps, 333프레임, 13.32초 로컬 시연 후보. **연속 주행이 아닌 편집한 조작 교육 장면**입니다. 합성 페달·시간 배속·정답 오버레이는 없습니다.
- `provenance.json`: 원본↔파생 영상 시각 대응, 출처 및 모델 정보. `validation.json`: 실제 디코딩·PTS 확인. `SHA256SUMS`: 로컬 자산 해시.
- `templates/*.png` 및 `rule-probe.json`: 선택한 정적 ROI 비교 방법의 기준 이미지와 설정. 기준 이미지는 이 영상에서 직접 잘랐습니다. 학습한 가중치나 수동 결과 타임라인이 아닙니다.
- `rule-inspection/inspection.json`: 일부 프레임의 실제 픽셀 비교 점수. 단계 02의 결과 계약 JSON이 아닙니다.
- `foot-model-{existing,drive}/inspection.json`: 다운로드한 발 탐지 모델의 CPU 실행 결과. `fasterrcnn_foot.pth`는 실행됐으나 채택하지 않았습니다.
- `*-inspection/*.jpg`: 실제 프레임 및 접촉 인화. 메타데이터 JSON에 요청 시각과 디코딩 PTS가 있습니다.

MP4·PNG·JPG·가중치는 `.gitignore`로 제외됩니다. 파일은 이 컴퓨터에 실제로 있으며 새 clone에는 없습니다. 모델 카드의 MIT 표기는 모델에 관한 것입니다. 영상 메타데이터는 `license=null`이고 공식 이용 조건은 수정·상업 이용에 별도 조건을 둡니다. 영상 수정·외부/상업 시연·공개 재배포 허가는 확인하지 않았습니다. 현재는 로컬 검토 자산이며 공개 배포하거나 외부 문의를 보내지 않았습니다.

## 재현

저장소 루트에서 실행합니다. 이미 있는 자산을 덮어쓰기 전에 보존 여부를 확인합니다. 이번 실행 환경은 Python 3.12.7, ffmpeg 8.1, macOS arm64입니다.

```sh
python3 -m venv /private/tmp/psi-pedal-selection-venv
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install -r tools/pedal_demo/requirements-selection.txt
# 원본을 다시 받을 때만 필요
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install yt-dlp==2026.10.26
SSL_CERT_FILE=/etc/ssl/cert.pem /private/tmp/psi-pedal-selection-venv/bin/python -m yt_dlp --no-playlist --no-cache-dir -f 137 -o data/real-driving/pedal-demo-selection/drive-source.mp4 'https://www.youtube.com/watch?v=vD_2LFD2SUM'
```

현재 컴퓨터의 Python 기본 CA 경로로는 인증서 오류가 났고, 시스템 CA를 지정한 명령은 성공했습니다. 다른 OS에서는 해당 시스템의 정상 CA 경로를 사용합니다. 인증서 검증을 끄지 않았습니다.

선택 영상 생성에 실제 사용한 명령입니다. 시작·끝은 25fps 프레임 경계이며 끝 시각은 미포함입니다.

```sh
ffmpeg -hide_banner -loglevel error -i data/real-driving/pedal-demo-selection/drive-source.mp4 -filter_complex '[0:v]split=3[a][b][c];[a]trim=start=27.6:end=30.48,setpts=PTS-STARTPTS[a0];[b]trim=start=34.88:end=42.72,setpts=PTS-STARTPTS[b0];[c]trim=start=49.56:end=52.16,setpts=PTS-STARTPTS[c0];[a0][b0][c0]concat=n=3:v=1:a=0,scale=960:540,setsar=1[out]' -map '[out]' -an -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -movflags +faststart data/real-driving/pedal-demo-selection/pedal.mp4
```

기준 이미지가 없을 때만 설정에 기록한 출처 프레임에서 재생성합니다. 이 시각들은 **기준 이미지 추출에만** 사용하며 추론 분기에 사용하지 않습니다.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python - <<'PY'
import json
from pathlib import Path
import cv2
from tools.pedal_demo.selection_probe import read_frame
root = Path('data/real-driving/pedal-demo-selection')
config = json.loads((root / 'rule-probe.json').read_text())
x, y, w, h = config['roi_xywh']
(root / 'templates').mkdir(exist_ok=True)
for label, times in config['reference_provenance_seconds_only_for_rebuilding'].items():
    for name, seconds in zip(config['templates'][label], times):
        frame, _ = read_frame(root / 'pedal.mp4', seconds)
        cv2.imwrite(str(root / name), frame[y:y+h, x:x+w])
PY
```

선정 방법을 다시 간단 실행합니다. `--times`는 관찰할 입력 프레임만 고르며 `classify_frame()`은 영상 시각을 받지 않습니다.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/selection_probe.py --video data/real-driving/pedal-demo-selection/pedal.mp4 --times 0.4,0.8,1.2,2,2.8,3.6,4.4,5.2,5.6,6,6.8,7.6,8,8.4,9.2,9.6,10,11,11.6,12.4,12.8,13.2 --template-config data/real-driving/pedal-demo-selection/rule-probe.json --out-dir /private/tmp/psi-pedal-rule-check
```

미채택 모델의 실행을 재현할 때만 아래 의존성과 다운로드가 추가로 필요합니다. 선택한 비학습 방법에는 필요하지 않습니다.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install torch==2.15.0 torchvision==0.29.2 pillow==13.0.0
curl -L --fail 'https://huggingface.co/tonyassi/foot-detection/resolve/2ca03a582095eb7cd7f0840a2f88ee9ed35df1e9/fasterrcnn_foot.pth' -o data/real-driving/pedal-demo-selection/fasterrcnn_foot.pth
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/selection_probe.py --video data/real-driving/pedal-demo-selection/drive-source.mp4 --times 28,35,37 --weights data/real-driving/pedal-demo-selection/fasterrcnn_foot.pth --out-dir /private/tmp/psi-pedal-model-check
```
