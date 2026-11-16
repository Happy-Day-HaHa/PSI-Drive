# 실제 주행 시연 샘플 — comma2k19 Example_1 / segment 40

**적합성 갱신(2026-11-16): 부분 후보입니다.** 웹 인터페이스에 페달 영상 업로드·미리보기 영역이 있으므로, [현재 데이터 확보 조건](../../../docs/REAL_DATA_REQUIREMENTS.md)은 동일 주행의 동기화 가능한 풋웰 영상을 필수로 포함합니다. 이 샘플에는 풋웰 영상이 없어 전체 시연용 확보 완료로 판정하지 않습니다. 아래의 사용 가능 설명은 전방·CAN 일부 기능에 한정합니다.

확보일: 2026-11-16 (Asia/Seoul). 합성 데이터가 아닌 실제 전방 카메라 영상과 차량 CAN 기반 기록입니다. **영상 + 가속 페달 조작 시연에 사용 가능**합니다. 브레이크를 밟는 사건은 없으며, 풋웰 영상과 페달 압력센서 데이터도 없습니다. 기존 PSI 인터페이스·파서에는 아직 연결하지 않았습니다.

## 출처

- 제공자: comma.ai. [공식 저장소](https://github.com/commaai/comma2k19).
- 데이터셋: comma2k19. 미국 캘리포니아 통근 주행을 수집한 자료입니다. 이 샘플의 정확한 도로명은 별도 확인하지 않았습니다.
- 고정 리비전: `4c7f1a6e1957745beadc1def0e7225f559b09a2a`.
- 원본 경로: `Example_1/b0c9d2329ad1606b|2018-08-02--08-34-47/40`.
- [원본 샘플 폴더](https://github.com/commaai/comma2k19/tree/4c7f1a6e1957745beadc1def0e7225f559b09a2a/Example_1/b0c9d2329ad1606b%7C2018-08-02--08-34-47/40).
- 차량: Toyota RAV4 계열(제공자의 dongle ID 매핑 기준). 연식·세부 트림은 확정하지 않았습니다.
- 녹화 식별자의 날짜는 2018-08-02입니다. `08-34-47`은 전체 route 식별자의 시각이며 이 1분 샘플의 UTC 시작시각으로 사용하지 않습니다.
- 논문: Harald Schafer, Eder Santana, Andrew Haden, Riccardo Biasini, *A Commute in Data: The comma2k19 Dataset*, 2018, [arXiv:1812.05752](https://arxiv.org/abs/1812.05752).
- 원본 저장소의 MIT 라이선스는 `source/LICENSE`, 원본 설명은 `source/README.md`에 보존했습니다. 재배포 시 저작권 및 라이선스 고지를 유지해야 합니다.
- 파일별 다운로드 URL, 바이트 크기, Git blob SHA, SHA-256: `source/files.json`. 전체 확보 내역과 파생 처리: `provenance.json`.

## 확보한 파일

| 파일 | 내용 |
|---|---|
| `front.mp4` | 브라우저 재생용 H.264 변환본. 60초, 1164×874, 20fps, 1,200프레임, 오디오 없음 |
| `video.hevc` | 제공자가 공개한 원본 영상(변경 없음) |
| `raw_log.bz2` | 제공자가 공개한 원본 로그(변경 없음) |
| `vehicle_state.csv` | 원본 `carState` 6,000개를 직접 추출한 기록 |
| `controls_state.csv` | 주행 보조 활성 상태 `controlsState.enabled` 기록 |
| `front_frames.csv` | 1,200개 프레임의 원본 장비 시각과 MP4 시각 대응 |
| `global_pose/frame_times` | 제공자의 NumPy 프레임 시각 원본 |
| `processed_log/CAN/raw_can/` | 원본 CAN address/data/src/t NumPy 배열 |
| `processed_log/CAN/speed/` | 제공자가 처리한 속도 원본 |
| `preview.png` | 제공자의 미리보기 원본 |
| `validation.json` | 추출 건수, 신호 범위, 전환 시각, 시간축 검사 결과 |
| `SHA256SUMS` | 원본·파생 데이터 파일의 무결성 확인값 |

## 실제로 시연할 수 있는 내용

직접 추출한 결과, 영상 시작 시 가속 페달 눌림 상태이고 **8.818480초에 해제**됩니다. `gas` 값은 약 0–0.39 범위로 변화합니다. 브레이크 페달 눌림은 6,000개 기록 모두 false입니다. 속도는 약 7.90–19.85m/s 범위입니다.

우선 영상 **0–9초**와 가속 페달 상태를 나란히 보여주는 장면에 적합합니다. `cruise_enabled`는 9.073621초에 true로 전환됩니다. 전체 1분을 모두 수동 운전으로 소개하면 안 됩니다. `controls_state.csv`의 별도 openpilot 활성 상태도 함께 확인하십시오.

`vehicle_state.csv` 컬럼:

| 컬럼 | 의미와 주의점 |
|---|---|
| `device_ts_us` | `carState` 이벤트의 `logMonoTime`(ns)을 반올림한 정수 µs. CAN 하드웨어 취득 시각과 동일하다는 보장은 없음 |
| `relative_ts_us` | 첫 영상 프레임의 장비 시각을 뺀 정수 µs |
| `gas` | 원본 `carState.gas` 값. 이 차량의 공개 파서는 `GAS_PEDAL` CAN 신호를 사용하지만, 공통 스키마는 user + computer 값으로 정의함. 압력/힘 또는 교정된 페달 변위로 취급하지 않음 |
| `gas_pressed` | 원본 `gasPressed`. 스키마에서 운전자 페달 눌림 상태로 명시한 0/1 값 |
| `brake` | 원본 `carState.brake`. 이 샘플에서는 0. 브레이크 압력 측정값으로 해석하지 않음 |
| `brake_pressed` | 원본 `brakePressed`. 운전자 브레이크 페달 눌림 여부(이 샘플은 전부 0) |
| `speed_mps` | 원본 `vEgo` 차량 속도 |
| `cruise_enabled` | 원본 `cruiseState.enabled` |

공통 스키마의 필드 정의는 `source/cereal/car.capnp`에 있습니다. 차량별 해석 참고: [동일 openpilot 참조 리비전의 Toyota carstate.py](https://github.com/commaai/openpilot/blob/2153d877f454af953a13b46930f5c48a0be4e9ee/selfdrive/car/toyota/carstate.py). CAN bus 1의 같은 주소를 차량 페달 신호로 오인하지 않도록, 최종 CSV는 별도의 CAN 재해석이 아니라 **로그에 이미 기록된 carState**를 추출했습니다.

## 시간축 및 한계

- 공통 기준은 장비 부팅 후 시간이며 UTC가 아닙니다. 첫 영상 시각은 `46408547498µs`입니다.
- `front_frames.csv`의 `device_ts_us`는 제공자의 `global_pose/frame_times`를 µs로 반올림한 것입니다. MP4는 프레임 순서를 유지해 20fps로 인코딩했으며 `mp4_pts_us = frame_idx × 50000`입니다.
- 실제 프레임 간격은 48.712–51.276ms이고, 고정 20fps 재생 시각과 원본 상대 시각의 최대 차이는 1.244ms입니다.
- raw log의 `frame.timestampEof`와 제공자의 pose 프레임 시각 사이에는 최대 8ms 차이가 있습니다. 이 차이를 임의로 보정하지 않았습니다. 위 1.244ms는 인코딩 시간축 차이일 뿐 카메라와 CAN의 물리적 동기화 정확도를 입증하지 않습니다.
- carState는 명목상 약 100Hz이나 새 CAN 취득률과 같지 않습니다(값이 반복될 수 있음). 기록 간격은 3.386–23.041ms입니다.
- 차량 기록은 영상 기준 0.035565–60.024068초입니다. 첫 35.565ms에는 이 CSV의 관측값이 없으며, 마지막 일부는 60초 MP4 밖입니다. 없는 값을 0으로 채우거나 센서 값으로 생성하지 않았습니다.
- 풋웰 영상, 접촉 압력, 발 이동, 실제 제동 사건, 반응시간 정답은 없습니다. 따라서 페달 전환·제동력·오조작 점수 검증용 데이터로는 부족합니다.
- PSI의 기존 `pedal.csv` 압력 채널에 억지로 맞추지 않고 별도 `vehicle_state.csv`로 유지했습니다. 향후 인터페이스 연결 시 CAN 상태와 압력센서를 구별해야 합니다.

## 재현

저장소 루트에서 임시 Python 환경에 `numpy`, `pycapnp`를 설치한 뒤 실행합니다. `source/cereal/`에는 원본 참조 스키마와 라이선스를 보존했습니다.

```bash
python3 -m venv /tmp/psi-sample-venv
/tmp/psi-sample-venv/bin/pip install numpy pycapnp
/tmp/psi-sample-venv/bin/python scripts/extract_real_driving_sample.py
```

MP4 생성에 사용한 명령(출력 파일이 이미 있으면 ffmpeg가 덮어쓰기 여부를 묻습니다):

```bash
ffmpeg -hide_banner -loglevel error -r 20 \
  -i data/real-driving/comma2k19-sample/video.hevc \
  -vf 'setpts=N/(20*TB),scale=1164:874' \
  -c:v libx264 -preset fast -crf 23 -pix_fmt yuv420p -an -movflags +faststart \
  data/real-driving/comma2k19-sample/front.mp4
```

원본 URL은 리비전으로 고정했습니다. 다운로드한 원본은 파일 크기와 Git blob SHA를 확인했고, 영상의 1,200프레임 디코딩 및 변환 MP4의 프레임 수·60초 길이를 확인했습니다. 해시는 이 폴더에서 `shasum -a 256 -c SHA256SUMS`로 확인할 수 있습니다.

## 검토했으나 이번 샘플로 사용하지 않은 후보

- [Honda HDD](https://usa.honda-ri.com/HDD): 실제 주행과 CAN 데이터가 있지만, 공식 다운로드는 대학 소속·대학 이메일로 신청해야 하고 비상업적 이용 조건이 있어 이번 확보 대상에서 제외했습니다.
- [DriveDNA](https://huggingface.co/datasets/HenryYHW/DriveDNA), [DriveDNA-Controlled](https://huggingface.co/datasets/HenryYHW/DriveDNA-Controlled): 실제 영상·신호를 제공하지만 계정 정보 공유 및 연구용 조건 동의가 필요한 gated 자료입니다. 접근 신청이나 동의는 수행하지 않았습니다.
