# 전방·페달 영상 샘플 탐색 결과

조사일: 2026-11-16 KST. 기준은 `REAL_DATA_REQUIREMENTS.md`의 동일 주행 전방·풋웰 영상, 시간 대응 근거, 실제 파일 접근, 출처·이용 조건입니다.

## 실제 확보한 후보

**Tedward / Honda Civic Si 수동변속기 교육 영상**에서 전방 POV와 페달 카메라가 함께 보이는 구간을 확보했습니다. 재생용 전방·페달 파생 파일 및 가공·검증 기록은 [샘플 README](../data/real-driving/tedward-pedal-sample/README.md)에 있습니다.

- 원 게시자: [Tedward 영상 PntTra6wJPE](https://www.youtube.com/watch?v=PntTra6wJPE).
- 원 영상 기준 명목상 14:53–15:07, 약 14초. 실제 도로에서 발을 가속 쪽에서 브레이크 쪽으로 옮기는 조작과 클러치 조작이 관찰됩니다.
- 같은 편집 영상의 두 영역을 분리했습니다. 제공자가 맞춘 시간 대응은 유지하되, 촬영 단계 동기화 오차는 확인하지 못했습니다.
- 재사용 라이선스는 확인하지 못했습니다. **기술 검토용 파일 확보**와 **외부 시연·배포 가능한 자료 확보**를 구분합니다. 후자는 미완료입니다.

## 다른 후보의 확인 결과

| 후보 | 조건 관련 근거 | 현재 판단 |
| --- | --- | --- |
| [UDRIVE 데이터 안내](https://www.connectedautomateddriving.eu/data-sharing/dissemination-data-catalogue/) | 전방·페달 등 7개 시점과 차량 기록을 포함. 개인정보 자료는 보안 환경에서 접근하며 외부 공동 연구 경로 안내 | 구성상 적합한 연구 후보. 이번 조사에서 공개 다운로드 샘플은 확보하지 못함 |
| [NHTSA Level 2 자연주행 보고서](https://www.nhtsa.gov/sites/nhtsa.gov/files/documents/812642_naturalistic-study-of-level-2-driving-automation-functions.pdf) | 전방·운전자·풋웰 등 촬영 구성을 기술 | 보고서의 존재는 영상 파일 공개를 뜻하지 않음. 실제 영상 미확보 |
| [깜장야옹이 OBDPEAK K2 설치 후기](https://blackcat35.tistory.com/1288) | 전방·페달의 시간·좌표·속도 표시를 비교할 수 있다는 작성자 설명, 10초 영상 2개 위치 | 페이지에 동영상 서비스 종료 표시. 재생 파일 확보 불가, 시간 일치 미검증 |
| [TeamTestDrive 페달 촬영 후기](https://www.teamtestdrive.com/boards/4521904) | 주야간 페달 촬영과 밝기 조정 비교 소개 | 원 페이지 접근 HTTP 403. 파일·공통 주행·권리 확인 못함 |
| [국내 페달 영상 분류 연구](https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003177740) | 페달 조작 이미지 24,000장 이상을 이용했다는 연구 초록 | 정지 이미지 연구. 공개 다운로드·동일 주행 전방 영상·동기화 근거 확인 못함 |
| [DriveDNA](https://huggingface.co/datasets/HenryYHW/DriveDNA/blob/main/README.md) | 전방 영상과 CAN, 실내 영상 없음 명시 | 풋웰 필수 조건 미충족. 추가 다운로드 대상에서 제외 |
| [Wikimedia 운전 교육 영상](https://commons.wikimedia.org/wiki/File:How_to_-Drive_a_MANUAL_CAR_--_DRIVING_LESSON.webm) | CC BY 3.0 표기, 라이선스 리뷰 미완료 표시. 작성자는 혼자 촬영해 실제 시연을 다음 영상에서 하겠다고 설명 | 전방·페달 동시 실제 주행 후보로 채택하지 않음 |

공개 검색에서 찾지 못했다는 결과를 해당 자료가 어디에도 없다는 의미로 해석하지 않습니다. 계정 생성, 데이터 이용 계약 수락, 외부 문의 발송은 수행하지 않았습니다.

## 다음 확보 경로

현재 확보한 샘플의 외부 시연이 목적이면 원 게시자의 해당 구간 재사용·크롭 허가와 촬영 동기화 설명을 확인하는 것이 구체적인 후속 단계입니다. 정밀 분석용이라면 공개 편집본 대신 공통 시계가 기록된 카메라 원본 두 개와 차량 신호가 필요합니다. UDRIVE 공동 연구 접근은 대안이지만 접근 가능 여부와 이용 범위를 별도 확인해야 합니다.
