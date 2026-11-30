# 핵심 기능 시연용 데이터 후보 사전 심사

조사일: 2026-11-16 KST. 상태: 목표 미달성, 탐색 진행 중.

## 심사 순서

1. 동일 주행의 전방·풋웰 영상 및 영상과 독립적인 실제 양 페달 조작 기록이 있는지 확인합니다. 기존 자료구조 호환성은 요구하지 않습니다.
2. 실제 배포 파일 목록, 접근 경로, 영상과 신호의 시간 대응 및 신호 정의를 확인합니다. 수집 장비에 있다는 사실과 배포 파일에 있다는 사실을 구분합니다.
3. 전방 사건→가속 해제→브레이크→차량 반응을 보여줄 공통 구간과 필요한 사건 수를 확인합니다. 압력·감속 등 기능별 필요한 신호를 대조합니다.
4. 이 조건을 통과한 후보에 한해 최소 파일을 받아 재생·신호·동기화를 검증합니다. 최종적으로 기능별 산출 근거가 있어야 충분하다고 판정합니다.

## 후보별 증거와 다음 행동

| 우선순위 | 후보 | 확인 근거 | 미확인·제약 | 다음 행동 |
| --- | --- | --- | --- | --- |
| 1 | NU-Drive | 2011 원 연구 논문은 동기 수집된 영상·양 페달 압력·가속도·GPS와 소규모 웹 샘플 배포를 설명 | 현재 샘플 URL 및 배포 파일 미확보. 카메라 구성은 실제 세션 확인 필요. 사건·동기 오차·이용 조건 미확인 | 현 연구실/배포 페이지에서 세션 파일 목록 추적. 논문 존재를 확보 완료로 판정하지 않음 |
| 2 | VCC50 Elite NDS | 연구기관 보고서는 전방·풋웰·계기판 영상과 속도·가속도 수집, 공식 데이터 DOI를 명시 | 공개 배포가 영상 원본·페달 신호까지 포함하는지 미확인. DOI 및 Dataverse 페이지 도구 접근 실패 | Dataverse 파일 목록·코드북 확인. 자동화 제동과 운전자 페달 조작 구분 필요 |
| 3 | LISA-P | 저자 학위논문은 전방·발 카메라와 CAN의 동기 수집 설명 | stop/go 실험 배포에 전방 영상이 포함되는지, 파일 접근·라이선스 미확인 | 연구실 공식 자료에서 실험 세션·배포 범위 확인 |
| 보류 | UDRIVE | 데이터 카탈로그에 전방·페달 등 7시점 및 차량 기록 명시 | 카탈로그의 접근 설명은 2022년 기준으로 공동연구·보안 환경 접근. 압력·정밀 시간 조건은 추가 검증 필요 | 당장 다운로드할 후보로 취급하지 않음 |
| 낮음 | UTDrive Classical | 공식 corpus 안내에 영상·페달 압력·CAN·GPS 및 다운로드 문구 존재 | 풋웰 카메라가 확인되지 않음. 페이지 열기는 502, 검색 인덱스는 읽힘 | 풋웰 제공 근거가 생기기 전 다운로드하지 않음 |
| 제외 | NATIX Multi-Camera 공개본 | 배포 카드의 카메라 목록은 차량 외부 시점 | 풋웰 없음. 다른 telemetry 릴리스 존재가 이 조건을 해결하지 않음 | 가공하지 않음 |

## 출처

- NU-Drive 포함 원 연구: https://personal.utdallas.edu/~jxh052100/Publications/JP-82-IEEE-ITS-UTDrive-Takeda-Hansen-Boyraz-Malta-Miyajima-Abut-Dec2011.pdf (수집: pp. 3–5, 샘플 배포 설명: p. 11).
- 추가 원 연구: https://aclanthology.org/L08-1505.pdf — 서론은 발 영상 수집을 언급하나 2.3절 카메라 설명은 얼굴 2시점·전방으로 서술되어 실제 파일 확인이 필요합니다.
- NU-Drive 이전 배포 경로: http://www.sp.m.is.nagoya-u.ac.jp/NEDO/DriveBest/ — 이번 도구 접근 실패. 폐쇄 확정 근거는 아닙니다.
- UTDrive 공식 corpus: https://utdrive.utdallas.edu/corpus/
- VCC50 기관 보고서: https://vtechworks.lib.vt.edu/server/api/core/bitstreams/5e809e2d-73e3-47f7-8fae-d0248ab0822d/content
- VCC50 데이터: https://doi.org/10.15787/VTT1/98NBN7
- LISA-P 저자 학위논문: https://escholarship.org/uc/item/4tr1g5q5
- UDRIVE 카탈로그: https://www.connectedautomateddriving.eu/data-sharing/dissemination-data-catalogue/
- NATIX 배포 카드: https://huggingface.co/datasets/natix-network-org/natix-multi-camera-driving-dataset

## 실행 결과와 한계

새 미디어 다운로드·크롭·재인코딩은 수행하지 않았습니다. 모든 필수 조건이 검증된 후보는 아직 없습니다. 네트워크 직접 요청은 실행 환경의 DNS 오류로 실패했으며 웹 검색/열기로 원 연구를 확인했습니다. 접근 오류만으로 데이터 부재를 단정하지 않습니다. 다음 조사에서 같은 일반 검색을 반복하기보다 NU-Drive 배포 경로, VCC50 파일 목록, LISA-P 공식 배포 범위를 순서대로 확인합니다.

## 후속 검증: 공개 배포 범위 확인

- **VCC50 해당 공개 배포본 제외**: 미국 교통부 NTL 데이터 안내 PDF의 2페이지는 ZIP에 `VCC_SCE_Feature_Use_v3.xlsx`, `VCC_SCE_Feature_Use_data_dictionary.xlsx`, `baseline_reduction_v3.xlsx`, `baseline_reduction_data_dictionary.xlsx`만 있다고 명시합니다. 연구의 영상 수집 설명과 이 공개 배포본의 파일 목록은 다릅니다. 이 DOI가 영상 원본을 제공한다고 취급하지 않습니다. 안내의 마지막 저장소 확인일은 2021-12-01이므로 이후 변경 여부는 미확인입니다. 출처: https://rosap.ntl.bts.gov/view/dot/58883/dot_58883_DS1.pdf
- **UTDrive Classical 제외**: 공식 2020 배포 설명서의 PDF 13페이지는 전방·운전자 얼굴 카메라 2대를 설명하며, 22–23페이지 파일 규격도 CAM_0=front-forward, CAM_1=driver-face로 명시합니다. 양 페달 압력은 100Hz RAW/MAT로 제공되므로 자료구조가 제외 사유가 아닙니다. 필수 풋웰 영상 부재가 제외 사유입니다. 이 설명서에 해당하는 대용량 corpus 다운로드는 생략했습니다. 출처: https://utdrive.utdallas.edu/files/2021/06/UTDrive_Corpus_Release3.0_Augustl2020.pdf
- UTDrive 공식 페이지는 curl로 정상 읽었으며 공개 corpus의 Dropbox 링크까지 확인했습니다. 이전 도구의 502만으로 서비스 중단을 추정해서는 안 됩니다.
- NU-Drive의 과거 DriveBest URL은 직접 요청에서도 시간 초과였습니다. 데이터가 존재하지 않는다는 증거는 아니며 현재 공개 다운로드 확인은 실패했습니다.
- LISA-P 연구실의 현 홈페이지와 공개 논문 목록은 열리지만, 조사한 범위에서 발·전방·CAN 동시 세션의 공개 파일 링크는 확인되지 않았습니다. 장비 구성만으로 배포본 적합성을 판정하지 않습니다.
- Vicomtech DMD 공식 안내의 카메라 구성은 얼굴·몸·손이므로 전방·풋웰의 대체 후보로 다운로드하지 않습니다. 출처: https://dmd.vicomtech.org/

### 다음 조사 우선순위 변경

VCC50 공개 분석표와 UTDrive Classical의 추가 다운로드는 중단합니다. NU-Drive 현 배포 창구 및 LISA-P 원 세션 제공 범위를 우선하되, 이미 읽은 일반 논문 검색을 반복하지 않습니다. 이 경로에서 실제 파일 배포 근거가 확인되지 않으면 제한 접근 자료와 공개 자료를 구분한 뒤 새로운 공개 동시 수집 후보를 탐색합니다. 현재 충분성 통과 후보 0건이며 목표는 계속 활성 상태입니다.

## 현 제공 창구 및 다른 수집 경로 확인

- NU-Drive 현 공식 연구그룹 페이지는 NU-Drive/1000-lane change 구축·제공을 명시합니다: https://takedalab.g.sp.m.is.nagoya-u.ac.jp/groups/driving-behavior-group . 그러나 현 Repository 페이지 https://takedalab.g.sp.m.is.nagoya-u.ac.jp/repository 는 논문·발표 목록이며 확인 범위에 세션 다운로드 링크는 없습니다. 연구실 대표 연락 창구에 실제 세션 파일 목록·제공 조건을 먼저 묻는 초안을 `NUDRIVE_DATA_ACCESS_INQUIRY.md`에 작성했습니다. 발송하지 않았습니다.
- VBOX 공식 Circuit Tools 페이지 https://vboxmotorsport.co.uk/en/circuit-tools 에 영상·데이터 예제 https://vboxmotorsport.co.uk/downloads/Donington.zip 링크가 있습니다. 직접 HEAD 요청은 403이었고 파일 목록은 미확인입니다. 예제의 풋웰 영상 제공 여부도 미확인이므로 대용량 다운로드를 진행하지 않았습니다.
- DPR Motorsport 공식 https://www.dpr-motorsport.com/academy/caterham_academy_advice/ 는 Snetterton hot lap 풋캠 예제를 소개합니다. 내장 영상 ID aBC3Ban60Lg의 썸네일은 사용불가 이미지여서 실제 내용 확인에 실패했습니다.
- 원 게시자 https://tomforsyth1000.github.io/racing/video_setup.html 는 전방·후방·풋캠과 텔레메트리 합성 사례를 설명합니다. 연결된 7NES232cfjg의 작은 썸네일에서 전방·발 인셋·속도 표시를 확인했습니다. 양 페달의 독립 신호와 동기 오차, 반응 사건, 원 데이터 다운로드는 미확인입니다. 충분한 후보로 채택하지 않았으며 영상 다운로드·크롭은 하지 않았습니다.
- AI-Hub 차량 OBD 데이터셋 277은 공식 안내상 텍스트 자료이며 전방·풋웰 동시 영상 제공 근거가 없어 다운로드 우선순위에서 제외했습니다: https://www.aihub.or.kr/aihubdata/data/view.do?currMenu=115&dataSetSn=277&topMenu=100 .

직전 목표 턴은 실제 공개 파일 목록 검증과 부적합 후보 제외로 진척이 있었습니다. 이번 턴은 NU-Drive의 현 제공 창구 확인, 모터스포츠 별도 경로의 사전 심사, 제공 문의 초안 작성으로 진척이 있습니다. 다만 충분한 실제 파일 확보는 여전히 미완료입니다.

주의: 연구실 메인 페이지는 현재 Fujii Lab 및 스포츠 연구를 소개하고, 기존 Driving Behavior 하위 페이지에는 NU-Drive 제공 설명이 남아 있습니다. 대표 이메일은 확인했지만 현재 데이터 관리 담당자라는 확인은 없으므로, 문의 초안은 담당 창구 연결을 먼저 요청합니다.

## 사용자 접근 방식 변경 및 추가 공개 경로 점검

- 사용자 지시: 개인용으로 사용할 예정이며 별도 문의 발송·제공 요청은 하지 않습니다. NU-Drive 문의 초안은 실행하지 않는 과거 자료로 전환했습니다. 공개 자료 탐색을 계속하며 외부 배포 허가 확보를 개인용 확보 목표의 필수 조건으로 두지 않습니다.
- Aizu 대학/ALPSALPINE 카셰어링 실차 연구를 추가 확인했습니다. 공식 대학 포스터는 페달 촬영 및 센서를 활용한 연구를 설명하지만, 확인 범위에서 원자료 다운로드·동일 주행 전방 영상·시간 대응 근거는 확보하지 못했습니다. 연구 자료 소개에 그쳐 다운로드 후보로 승격하지 않습니다. 출처: https://web-ext.u-aizu.ac.jp/conference/ieeeuoas/files/CFP_GS_Info_2023/Posters/04.pdf 및 https://ipsj.ixsq.nii.ac.jp/records/220162 . NII 논문 직접 요청은 503으로 실패했습니다.
- DAHLIA의 운영사 공식 홈페이지는 데이터 제공·분석과 문의 이메일을 안내합니다. 확인한 홈페이지에는 원자료 다운로드 링크가 없습니다. 공개 논문의 Open data 표시는 곧바로 원 영상 파일 다운로드를 뜻하지 않습니다. 문의·유료 제공 경로는 사용자 지시로 추적하지 않습니다. 출처: https://mohitolab.org/ 및 https://www.jstage.jst.go.jp/article/jje/56/1/56_1/_article/-char/en .
- 영상에 실측 텔레메트리 표시가 있는 경우도 후보 가능성을 검토하되 표시 신호의 의미·추출 부담·원 영상과 시간 대응을 확인하기 전에는 충분 판정을 하지 않습니다. 모터스포츠 소개 페이지나 썸네일만으로는 통과시키지 않습니다.
- 직전 턴의 문의 승인 대기는 최신 사용자 지시로 해소되었습니다. 앞으로 승인 대기나 기관 회신 대기를 활성 작업의 전제로 두지 않습니다. 현재 공개 파일로 모든 기능의 충분성이 입증된 후보는 여전히 0건입니다.

## 공개 파일 목록 검증: CANdid 및 Purdue 시연 자료

- **CANdid 제외**: https://api.figshare.com/v2/articles/29068553 의 실제 파일 목록과 4KB README를 읽었습니다. CAN·GPS·MP4 파일은 공개이며 형식 호환성 문제는 없습니다. 그러나 원 README는 영상이 steering wheel/dashboard라고 명시합니다. 원 논문 Figure 4를 렌더링해 운전자 상체·계기판 화면을 확인했습니다. 전방·풋웰 영상 제공 근거가 없으므로 미디어는 다운로드하지 않았습니다. 파일 목록·판정 근거는 `data-source-evidence/candid-release-review.json`에 보존했습니다. 원 논문: https://www.usenix.org/system/files/vehiclesec25-howson.pdf ; 데이터: https://adelaide.figshare.com/articles/dataset/CANdid/29068553 ; README: https://ndownloader.figshare.com/files/54553535 .
- **Purdue CAN 시연: 보류**: 공식 보고서 Figure 2.3에 브레이크 페달 카메라·브레이크등 카메라·압력 그래프 사례가 있습니다. 보고서의 링크 주석을 점검했지만 YouTube·데이터셋·GitHub 링크는 찾지 못했습니다. 확인 범위에서 동일 실제 주행 전방·양 페달·차량 반응의 공개 원자료 제공은 입증되지 않았습니다. 보고서 삽화를 기능 시연용 데이터로 취급하지 않습니다. 출처: https://rosap.ntl.bts.gov/view/dot/55957/dot_55957_DS1.pdf .

이 단계에서는 새로 확인된 실제 공개 파일 목록을 기준으로 후보를 탈락시켰으므로 이전 턴의 상태 반복과는 구별되는 진척입니다. 전체 완료 기준을 통과한 자료는 아직 없습니다. 문의·제공 신청 경로는 계속 사용하지 않습니다.

## 공개 접근 범위 최종 점검 및 차단 판정

목표는 달성되지 않았습니다. 이는 적합한 자료가 세상에 없다는 판정이 아니라, 조사하여 검증한 공개 접근 경로에서 현재 실행 가능한 확보 방법을 찾지 못했다는 판정입니다.

마지막 확인 후보: Choi/Gil (2026), Optimizing CNN Class Granularity for Power-Efficient Edge AI in Sudden Unintended Acceleration Verification. 원문 https://www.techscience.com/cmc/v87n2/66592/html 의 Availability of Data and Materials는 “Not applicable.”이며, 확인한 본문에서 공개 데이터 저장소 링크를 찾지 못했습니다. 논문은 풋웰·OBD·IMU의 수집 구성을 설명하지만 동일 주행 전방 영상 및 실제 배포 세션은 입증하지 않습니다. 미디어 다운로드 후보로 채택하지 않았습니다.

### 완료 조건별 증거

| 조건 | 현재 증거 | 판정 |
| --- | --- | --- |
| 실제 동일 주행 전방·풋웰 영상 | Tedward 분리 영상 보유. 연구 후보의 장비 설명도 있음 | 일부 충족 후보만 있음 |
| 영상과 별개인 실제 페달 조작 기록이 같은 주행에 있음 | comma2k19·UTDrive·CANdid는 신호가 있으나 필수 영상 구성 누락. Tedward는 독립 신호 없음 | 미충족 |
| 영상·페달·차량 반응 시간 대응 | Tedward 파생 PTS 일치만 확인. 센서 포함 공통 시간 대응은 없음 | 미충족 |
| 핵심 기능에 필요한 사건·입력·표본 | 기존 충분성 검토의 압력/반응/차량 신호/사건 부족이 해결되지 않음 | 미충족 |
| 최소 가공으로 시연 가능 | 모든 핵심 입력을 가진 실제 파일이 없어 어댑터 변환만으로 해결 불가 | 미충족 |
| 센서 자료구조 불일치 허용 | RAW/MAT/CAN 등을 형식 때문에 배제하지 않음 | 탐색 기준에 반영 |
| 개인용·문의/제공 신청 없이 접근 | 외부 배포 허가를 필수로 두지 않고 공개 경로만 확인. 외부 발송 없음 | 작업 제약 준수 |

차단 조건: 필수 영상과 독립 페달·차량 기록의 동시 제공을 검증한 공개 원파일 경로가 없음. 20261116_115413(개인용·신청 금지 조건 적용), 20261116_115652(CANdid 공개 배포 검증), 이번 최종 점검에서 같은 조건이 연속 확인되었습니다. 후보 제외라는 진척은 있었으나, 현재 남은 확인된 경로로 목표에 필요한 파일을 얻을 다음 실행은 없습니다. 문의·신청은 사용자 금지 조건이므로 대안으로 실행하지 않습니다.

목표 상태는 blocked로 변경합니다. 완료로 표시하지 않으며 전체 기능 시연 기준을 축소하지 않습니다. 차단 해소에 필요한 외부 변화는 조건을 갖춘 공개 세션의 구체적인 다운로드 경로 확보입니다. 동일한 일반 검색, 부적합 자료 재다운로드, 영상으로 없는 센서 값을 만드는 가공을 반복하지 않습니다.

## UTDrive 실제 다운로드 확인에 따른 정정

2026-11-16 KST 후속 시연 구성 요청에서 공식 Classical 다운로드를 직접 열었습니다. Dropbox가 “이 항목은 삭제되었습니다.”라고 표시했습니다. 설명서와 다운로드 링크의 존재만으로 실제 corpus가 제공 중이라고 판단했던 부분을 정정합니다. UTDrive의 구성상 장점은 유지되지만 현재 즉시 확보 가능한 후보라는 추천은 철회합니다. 세부 증거와 미완료 범위는 `UTDRIVE_DEMO_STATUS.md` 및 `data-source-evidence/utdrive-access-check.json`을 참조합니다.
