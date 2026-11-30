# 실제 시연 데이터 탐색 결과 통합 목록

정리일: 2026-11-16 KST. 기존 조사 당시의 기록을 통합한 문서이며 이번에 모든 링크의 현재 상태를 재검증한 것은 아닙니다.

이름과 검토 근거가 남은 본 검토 대상 26개를 정리했습니다. 검색 결과에서만 발견했거나 예비 설명만 확인한 자료는 별도 표에 포함합니다. 모든 자료를 실제로 내려받아 분석한 것은 아닙니다.

판정 기준은 실제 동일 주행의 전방·풋웰 영상, 영상 판독과 별개의 실제 페달 조작 기록, 시간 대응, 핵심 기능에 필요한 사건·차량 반응입니다. 센서 형식 완전 호환, 외부 재배포 허가 확보는 필수 조건이 아닙니다. 문의·제공 신청은 하지 않습니다.

## 본 검토 대상

| 자료 | 최종 상태 | 확인한 범위 | 제외·보류 이유 |
| --- | --- | --- | --- |
| [comma2k19 확보 샘플](https://github.com/commaai/comma2k19) | 부분 보존·전체 시연 제외 | 실제 전방 60초와 CAN 6,000건을 확보·검증했습니다. | 풋웰 영상이 없고 확보 구간에 브레이크 조작도 없습니다. 발 이동·페달 전환·제동 반응을 연결할 수 없습니다. |
| [Tedward Civic Si 교육 영상](https://www.youtube.com/watch?v=PntTra6wJPE) | 부분 보존·전체 시연 제외 | 동일 편집 화면의 전방·풋웰 약 14초를 확보하고 파생 영상 PTS를 검증했습니다. | 독립 페달·압력·차량 신호 및 명확한 위험 사건이 없습니다. 촬영 동기 오차도 미확인입니다. Heel-toe 자체를 오조작으로 취급할 수 없습니다. 개인용이므로 재배포 허가 미확인을 결정적 제외 사유로 삼지 않습니다. |
| [Honda HDD](https://usa.honda-ri.com/HDD) | 접근 조건상 보류 | 초기 공식 다운로드 안내까지 조사했습니다. | 당시 안내는 대학 소속·이메일을 이용한 신청이 필요했습니다. 현재 사용자 조건상 신청하지 않습니다. 풋웰 포함 여부는 검증하지 못했으므로 기술적 부적합까지 확정한 것은 아닙니다. |
| [DriveDNA](https://huggingface.co/datasets/HenryYHW/DriveDNA) | 기술 제외·접근 제약 | 전방 영상·CAN과 실내 영상 미포함 설명을 확인했습니다. | 풋웰 영상이 없습니다. gated 접근도 제약이지만 영상 구성 누락이 핵심입니다. |
| [DriveDNA-Controlled](https://huggingface.co/datasets/HenryYHW/DriveDNA-Controlled) | 접근 조건상 보류 | 초기 탐색에서 gated·연구용 접근 조건을 확인했습니다. | 계정 정보 공유와 조건 동의가 필요한 경로로 기록되어 신청하지 않았습니다. 실제 파일 구성·풋웰 포함 여부까지 검증한 기록은 없습니다. |
| [UDRIVE](https://www.connectedautomateddriving.eu/data-sharing/dissemination-data-catalogue/) | 접근 조건상 보류 | 전방·페달 등 7시점과 차량 기록 수집 설명을 확인했습니다. | 공개 다운로드 파일을 확보하지 못했습니다. 카탈로그는 공동연구·보안 환경 접근을 설명합니다. 문의·신청 없이 접근한다는 현재 조건에 맞는 경로가 확인되지 않았습니다. |
| [NHTSA Level 2 자연주행 연구](https://www.nhtsa.gov/sites/nhtsa.gov/files/documents/812642_naturalistic-study-of-level-2-driving-automation-functions.pdf) | 원파일 미확보·보류 | 보고서에 전방·운전자·풋웰 촬영 구성이 있습니다. | 수집 장비 설명만 확인했고 영상과 센서의 공개 원파일은 확보하지 못했습니다. 연구 전체가 기술적으로 불충분하다고 판정한 것은 아닙니다. |
| [OBDPEAK K2 개인 후기](https://blackcat35.tistory.com/1288) | 재생 경로 소실·보류 | 전방·페달 시간·좌표·속도 비교 설명과 영상 게시 위치를 확인했습니다. | 페이지에 동영상 서비스 종료 표시가 있어 실제 재생 파일을 확보하지 못했습니다. 동기화와 독립 페달 신호는 미검증입니다. |
| [TeamTestDrive 페달 촬영 후기](https://www.teamtestdrive.com/boards/4521904) | 접근 실패·보류 | 주야간 페달 촬영 비교를 소개한 후보입니다. | 원 페이지가 HTTP 403으로 파일과 공통 주행 구간을 검증하지 못했습니다. 접근 실패를 데이터 부재로 확정하지 않습니다. |
| [국내 페달 영상 분류 연구(2025)](https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003177740) | 충분성 미입증·보류 | 초록에서 24,000장 이상의 페달 조작 이미지와 분류 연구를 확인했습니다. | 공개 연속 영상·동일 주행 전방 영상·센서 시간축을 확인하지 못했습니다. 정지 이미지 분류 연구만으로 사건 시계열 시연이 가능하다고 볼 수 없습니다. |
| [Wikimedia 수동변속기 교육 영상](https://commons.wikimedia.org/wiki/File:How_to_-Drive_a_MANUAL_CAR_--_DRIVING_LESSON.webm) | 영상 조건 제외 | 게시 설명과 이용 조건을 확인했습니다. | 작성자 설명은 실제 시연을 후속 영상에서 하겠다는 내용이었습니다. 해당 자료를 전방·페달 동시 실제 주행 후보로 채택할 근거가 없었습니다. |
| [NU-Drive](https://takedalab.g.sp.m.is.nagoya-u.ac.jp/groups/driving-behavior-group) | 원파일 접근 미확인·보류 | 논문에 전방·발 영상·페달 힘·가속도 등의 수집 근거, 현 하위 페이지에 구축·제공 설명이 있습니다. | 옛 배포 URL은 시간 초과, 현 Repository에서는 세션 다운로드를 찾지 못했습니다. 실제 배포 세션·동기 오차·사건 구성은 미확인입니다. 현재 대표 연락처가 데이터 담당자라는 확인도 없습니다. 문의 초안은 발송하지 않고 중단했습니다. |
| [UTDrive Classical](https://utdrive.utdallas.edu/files/2021/06/UTDrive_Corpus_Release3.0_Augustl2020.pdf) | 기술 제외 | 공식 배포 설명서와 실제 corpus 링크를 확인했습니다. | 배포 규격상 CAM_0은 전방, CAM_1은 운전자 얼굴입니다. 풋웰 스트림이 없습니다. 양 페달 100Hz RAW/MAT 형식은 허용 가능하며 제외 이유가 아닙니다. |
| [VCC50 Elite NDS 공개 배포본](https://rosap.ntl.bts.gov/view/dot/58883/dot_58883_DS1.pdf) | 해당 배포본 제외 | 연구에는 전방·풋웰 영상이 있으나 NTL의 배포 ZIP 목록을 대조했습니다. | 확인된 ZIP 구성은 분석용 Excel 4개입니다. 수집한 영상이 공개 배포본에 포함된다고 볼 수 없습니다. NTL 안내의 저장소 확인일은 2021-12-01이며 이후 변경 여부는 미확인입니다. |
| [LISA-P](https://escholarship.org/uc/item/4tr1g5q5) | 원파일 접근 미확인·보류 | 학위논문·실험 논문에서 전방·발 카메라와 CAN 동기 수집을 확인했습니다. | 연구실 공식 페이지에서 해당 동시 세션의 공개 파일 경로를 찾지 못했습니다. stop/go 실험의 실제 배포 범위도 미확인입니다. 장비 설명만으로 충분 판정할 수 없습니다. |
| [NATIX Multi-Camera 공개본](https://huggingface.co/datasets/natix-network-org/natix-multi-camera-driving-dataset) | 기술 제외 | 배포 카드의 실제 카메라 시점 목록을 읽었습니다. | 카메라는 차량 외부 시점이며 풋웰이 없습니다. 별도 텔레메트리 릴리스 소식만으로 이 누락이 해결되지는 않습니다. |
| [Vicomtech DMD](https://dmd.vicomtech.org/) | 기술 제외 | 공식 데이터 안내를 확인했습니다. | 카메라는 얼굴·몸·손 시점입니다. 전방·풋웰 동시 주행 구성의 대체 자료가 아닙니다. |
| [VBOX Circuit Tools Donington 예제](https://vboxmotorsport.co.uk/en/circuit-tools) | 접근·구성 미검증·보류 | 공식 페이지에서 영상·데이터 예제 ZIP 링크를 찾았습니다. | 직접 HEAD 요청은 403이었고 ZIP 파일 목록·풋웰 제공 여부·페달 채널을 확인하지 못했습니다. 적합성 미확인 상태에서 대용량 다운로드하지 않았습니다. |
| [DPR Motorsport Snetterton 풋캠](https://www.dpr-motorsport.com/academy/caterham_academy_advice/) | 영상 접근 미확인·보류 | 공식 페이지의 Darren Burke hot lap 풋캠 소개를 확인했습니다. | 연결된 aBC3Ban60Lg 썸네일은 사용불가 이미지였습니다. 실제 영상·독립 페달 데이터·시간 대응을 검증하지 못했습니다. |
| [Tom Forsyth Caterham 영상](https://tomforsyth1000.github.io/racing/video_setup.html) | 충분성 미검증·보류 | 원 게시자의 동시 화면 설명과 7NES232cfjg 썸네일의 전방·발 인셋·속도를 확인했습니다. | 양 페달 독립 신호·원 데이터 링크·촬영 동기 오차·필요 반응 사건을 확인하지 못했습니다. 썸네일 확인을 영상 전체 검증으로 취급하지 않았습니다. |
| [AI-Hub 차량 OBD 데이터셋 277](https://www.aihub.or.kr/aihubdata/data/view.do?currMenu=115&dataSetSn=277&topMenu=100) | 영상 조건 제외 | 공식 설명에서 텍스트형 OBD 자료 구성을 확인했습니다. | 전방·풋웰 영상 제공 근거가 없습니다. 독립 센서 자료만으로 필수 영상 구성을 충족하지 못합니다. |
| [Aizu·ALPSALPINE 카셰어링 연구](https://web-ext.u-aizu.ac.jp/conference/ieeeuoas/files/CFP_GS_Info_2023/Posters/04.pdf) | 원파일 접근 미확인·보류 | 대학 공식 포스터·논문 초록에서 페달 촬영과 실제 조작 자료 활용을 확인했습니다. | 공개 원자료·동일 주행 전방 영상·시간 대응은 미확인입니다. NII 논문 직접 요청도 503이었습니다. 자료 수집의 존재와 파일 확보는 구분했습니다. |
| [DAHLIA](https://mohitolab.org/) | 제공 요청 경로·보류 | 운영사 홈페이지의 데이터 제공·분석 서비스를 확인했습니다. | 확인된 홈페이지에는 공개 원파일 다운로드 경로가 없고 문의 창구가 있습니다. 문의·제공 요청을 하지 않는 현재 조건에서 진행하지 않았습니다. 풋웰 포함 여부도 미검증입니다. |
| [CANdid](https://adelaide.figshare.com/articles/dataset/CANdid/29068553) | 기술 제외 | Figshare 실제 파일 목록·README와 논문 Figure 4를 확인했습니다. | 영상은 운전자·계기판 시점입니다. 전방·풋웰 스트림 제공 근거가 없습니다. CAN·GPS·MP4가 공개여도 필수 영상이 빠져 제외했습니다. |
| [Purdue CAN 도로상태 연구](https://rosap.ntl.bts.gov/view/dot/55957/dot_55957_DS1.pdf) | 원자료 미확보·보류 | 보고서 Figure 2.3에 페달 카메라·브레이크등 카메라·압력 그래프 사례가 있습니다. | 보고서 링크 주석에서 영상·데이터셋 배포 경로를 찾지 못했습니다. 같은 주행의 전방·양 페달·차량 반응이 담긴 실제 원파일은 미확보입니다. |
| [Choi·Gil Edge AI 페달 연구(2026)](https://www.techscience.com/cmc/v87n2/66592/html) | 공개 원자료 미확인·보류 | 본문에서 풋웰·OBD·IMU 구성과 데이터 제공 항목을 확인했습니다. | 데이터 제공 항목은 Not applicable이며 공개 데이터 저장소 링크를 찾지 못했습니다. 전방 영상과 실제 배포 세션도 입증되지 않았습니다. |

## 검색·예비 확인 단계에서 멈춘 자료

이 표의 자료는 본 검토 대상과 같은 수준의 파일 검증을 받지 않았습니다. 따라서 기술적 부적합이 확정된 것으로 표현하지 않습니다. 관련 없는 검색 노이즈·광고·법률 및 의료 문헌은 자료 후보로 집계하지 않습니다.

| 자료 | 확인 범위와 심사 중단 이유 |
| --- | --- |
| Visual-Acoustic Vehicle Dataset | 외부 카메라·차량 신호 설명까지만 발견. 풋웰·원파일 검증 없음. |
| Zenseact Open Dataset(ZOD) | 전방·차량 제어·IMU 설명 확인. 풋웰 제공 근거 및 시연 세션은 검증하지 않음. |
| CoVLA | 전방·CAN·GNSS/IMU 설명이 검색됨. 풋웰 근거 없음, 파일 검사 없음. |
| PDB | 전방·차량 신호·얼굴/심박 설명이 검색됨. 풋웰 검증 없음. |
| OpenLKA·EV Acceleration Dataset | 전방·CAN 설명을 확인했으나 풋웰 제공 근거 없음. 완전 후보로 심사하지 않음. |
| VTT·CANTraj | 텔레메트리 중심 자료로 발견. VTT는 영상 미포함 명시. CANTraj 풋웰 검증 없음. |
| OpenDriver | 운전자 상태 연구용 저장소가 검색됨. 카메라 시점·필수 신호 검증 없음. |
| PhysDrive | 얼굴/생체 측정 중심 자료로 발견. 필수 전방·풋웰·페달 기록 검증 없음. |
| manD 1.0 | 운전자 모니터링·시뮬레이터 자료로 발견. 실제 주행 조건 충족 검증 없음. |
| Warwick-JLR DMD | Vicomtech DMD와 다른 자료. CAN/생체 자료와 익명 신호 설명을 확인했으나 필수 영상 구성 검증 없음. |
| ANAID | 전방·텔레메트리 공개 연구로 발견. 풋웰 제공 근거·원파일 검사 없음. |
| Yaak L2D·NVIDIA PhysicalAI AV·OctoSense | 다중 외부 카메라/센서 자료로 검색됨. 풋웰 조건 검증 없음. |
| HciLab Driving | 관련 논문에서 개인정보 때문에 영상 배포 제외라고 설명. 시연 후보로 확장하지 않음. |
| Older-Driver Foot Movements(NHTSA) | 페달 힘·발 움직임 계측 연구의 보고서를 발견. 실제 공개 세션 파일은 검증하지 않음. |
| DriveSafe·UYANIK·CIAIR 구형 자료 | 다중 신호 수집에 관한 문헌을 접했으나 별도의 충분한 배포 세션은 검사하지 않음. NU-Drive/UTDrive와 혼동하지 않음. |
| DrivingTestDataset·Wikimedia 외 교육 영상 | 공개 교육 영상 기반 자료로 발견. 같은 주행 독립 페달 기록의 근거 없음. |
| Eric Kutil·HPDE.TV 풋캠 소개 | 제3자 목록에서 발견. 원 게시자 파일·양 페달 신호·동기화는 검증하지 않음. |
| LowerLaptime·랠리 텔레메트리 구상·F1 풋캠 | 강좌/시뮬레이터 또는 시연·미래 구상 수준의 검색 결과. 실제 필수 자료 조합은 검사하지 않음. |
| Coach Pedal·페달 블랙박스 제품/특허 | 계측 제품·구상으로 발견했을 뿐 공개 시연 원자료를 제공하는 데이터셋으로 검증하지 않음. |

## 판정의 한계와 이전 보고 정정

- 실제 확보·검증한 미디어는 comma2k19와 Tedward입니다. 나머지 대다수는 문서·파일 목록·미리보기 단계에서 걸렀습니다.
- 기술 제외와 접근·검증 실패는 다릅니다. 403·503·시간 초과는 자료 자체의 기술적 부적합이나 부재를 증명하지 않습니다.
- NU-Drive·LISA-P·UDRIVE 등은 구성상 가능성이 남아 있습니다. 충분한 공개 세션을 검증하지 못해 이번 확보 대상에서 보류한 것입니다.
- Tedward의 현 제외 이유는 기술적 정보 부족입니다. 과거의 재배포 허가 중심 판정은 개인용이라는 최신 조건에 맞게 적용하지 않습니다.
- 현행 PSI의 센서 기반 지표 전체를 시연하는 조건을 적용했습니다. 특정 지표에 압력/힘이 필요할 때 위치·ON/OFF를 동일 측정값으로 간주하지 않았습니다.
- 이전의 “더 진행할 경로가 없다”는 표현은 확인된 경로를 소진했다는 뜻으로 제한해야 합니다. 전체 공개 자료를 완전히 탐색했다거나 적합한 자료가 존재하지 않음을 입증한 것은 아닙니다.

## 근거 문서

- `PEDAL_VIDEO_SAMPLE_SEARCH.md`
- `REAL_DATA_CANDIDATE_TRIAGE.md`
- `PEDAL_SAMPLE_SUITABILITY_REVIEW.md`
- `../data/real-driving/comma2k19-sample/README.md`
- `../data/real-driving/tedward-pedal-sample/README.md`
- `data-source-evidence/utdrive-release-review.json`
- `data-source-evidence/candid-release-review.json`
- `../agent_log/` 작업별 기록 및 이 대화의 실제 검색·읽기 결과

## UTDrive 실제 다운로드 확인에 따른 정정

2026-11-16 KST 후속 시연 구성 요청에서 공식 Classical 다운로드를 직접 열었습니다. Dropbox가 “이 항목은 삭제되었습니다.”라고 표시했습니다. 설명서와 다운로드 링크의 존재만으로 실제 corpus가 제공 중이라고 판단했던 부분을 정정합니다. UTDrive의 구성상 장점은 유지되지만 현재 즉시 확보 가능한 후보라는 추천은 철회합니다. 세부 증거와 미완료 범위는 `UTDRIVE_DEMO_STATUS.md` 및 `data-source-evidence/utdrive-access-check.json`을 참조합니다.
