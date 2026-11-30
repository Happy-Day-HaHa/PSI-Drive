# 독립 페달 블랙박스 테스트 샘플 — 파인뷰 LXQ3300 3CH

확보일: 2026-11-17 KST. **다운로드·실제 프레임 확인·디코딩 검증 완료. 기존 분석 설정에는 부적합(501개 모두 판정 불가)**입니다. 기존 Drive 교육 영상이나 그 변형이 아닌 별도 출처의 실제 주행 페달 카메라 화면입니다.

## 출처

- [파인뷰 공식 채널 — LXQ3300 3CH 야간주행영상](https://www.youtube.com/watch?v=z4mbkTCb1Go), 게시일 2024-12-06.
- 제공자: 파인뷰ㆍ파인드라이브ㆍ파인캐디(FineVu · FineDrive · FineCaddie).
- 공개 플랫폼 인코딩본(format137, video-only H.264)을 다운로드했습니다. 카메라의 원본 녹화 파일은 아닙니다.
- 공식 게시 영상은 전방·후방·적외선 페달 화면과 제품명이 있는 2×2 구성입니다. 실제 픽셀을 확인하여 왼쪽 아래 페달 화면을 추출했습니다. 발과 페달·발 움직임이 보이며 모니터 재촬영 영상이 아닙니다.
- 출처 설명에서 허가 없는 사용을 제한하고 있으며 자유 재사용 라이선스를 확인하지 못했습니다. 로컬 검토 자산으로 보관하고 미디어는 Git 제외했습니다. 공개 배포·상업 이용·학습용 사용 허가를 확보한 자료로 취급하지 않습니다.

## 사용할 파일

| 파일 | 실제 확인한 규격 | 용도 |
| --- | --- | --- |
| `source.mp4` | 1920×1080,30fps,H.264,601프레임,20.033333초,6,740,593바이트 | 다운로드한 전체 합성 화면 보존 |
| **`pedal-upload-25fps.mp4`** | **960×540,25fps CFR,H.264/yuv420p,501프레임,20.04초,1,195,483바이트** | 웹 파일 선택에서 사용할 페달 영역 추출본 |
| `contact-sheet.jpg` | 원본2초 간격 | 전방·후방·페달 구성 확인 |
| `pedal-contact-sheet.jpg` | 추출본2초 간격 | 발·페달과 가림 확인 |
| `provenance.json`, `SHA256SUMS` | 출처·가공·규격·SHA-256 | 재개·무결성 확인 |
| `validation.json`, `current-config-check.json` | 기존 설정의 실제 픽셀 분석 결과 | 형식 호환과 알고리즘 한계 확인 |

업로드 파일 절대 경로:

```text
/Users/ihan/dev/PSI-Drive/data/real-driving/finevu-pedal-test/pedal-upload-25fps.mp4
```

## 현재 분석기와의 관계

업로드 형식 제한(960×540·25fps CFR·50MiB 이하)을 만족합니다. ffmpeg 전체 디코딩 exit0, ffprobe501프레임, 기존 분석기로 실제 PTS·CFR 확인과 결과 생성 exit0을 확인했습니다.

**하지만 현재 Drive 샘플 전용 ROI·기준 이미지로 분석하면501개 표본이 전부 null(판정 불가)입니다.** 독립 영상의 상태 인식 성공을 뜻하지 않습니다. 화각·발 위치·흑백IR 영상·신발이 다르므로 이 샘플용 ROI와 기준 이미지 설정이 필요합니다. 이번 작업은 샘플 확보이며 분석기·API·UI의 설정은 변경하지 않았습니다. 세 상태의 정답 라벨이나 페달 힘 센서 데이터도 없습니다.

`current-config-check.json`은 별도 CLI 확인 출력이고 웹에 연결한 결과가 아닙니다. 웹에서는 파일 선택과 분석 버튼을 통해 요청별 새 분석을 실행해야 합니다. 비교 자료의 시각을 정답 타임라인으로 사용하지 않습니다.

## 재현 명령

저장소 루트에서 실행합니다. 기존 파일을 보존하며 출력 경로가 비어 있을 때 사용합니다.

```sh
SSL_CERT_FILE=/etc/ssl/cert.pem /private/tmp/psi-pedal-selection-venv/bin/python -m yt_dlp --no-playlist --no-cache-dir -f 137 -o data/real-driving/finevu-pedal-test/source.mp4 'https://www.youtube.com/watch?v=z4mbkTCb1Go'
ffmpeg -hide_banner -loglevel error -i data/real-driving/finevu-pedal-test/source.mp4 -vf 'crop=960:540:0:540,setsar=1,fps=25' -an -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart data/real-driving/finevu-pedal-test/pedal-upload-25fps.mp4
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/analyze.py --video data/real-driving/finevu-pedal-test/pedal-upload-25fps.mp4 --config data/real-driving/pedal-demo-selection/rule-probe.json --out data/real-driving/finevu-pedal-test/current-config-check.json --require-demo-format
```

크롭은 source의(x=0,y=540,w=960,h=540)이며 확대나 페달 영상 합성은 하지 않았습니다.30→25fps 변환은 프레임 재표본화로 배속 변경이 아닙니다. 마지막 프레임 끝이 프레임 주기에 맞춰20.04초가 됩니다. 원본 플랫폼 영상도 별도 보존했습니다.

다른 후보 `cavJL6wubNQ`(스토닉 페달 블랙박스 시연)는 다운로드 후 모니터 재촬영임을 확인하여 분석용으로 제외했습니다. 그 조사 파일은 Git 제외 경로 `out/pedal-sample-research/stonic-monitor-rejected/`에 보존했습니다.
