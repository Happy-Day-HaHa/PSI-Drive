# 단계 02 완료 검증

검증일: 2026-11-17 KST. 판정: **단계 02 목표 달성, 단계 03 착수 가능**.

평가 기준은 실행 안내의 단계 02와 `02-execution-prompt.md`의 A–F입니다. 현재 샘플 한 개의 시연 준비에 한정하여 판단했습니다.

| 조건 | 직접 확인한 근거 | 판정 |
| --- | --- | --- |
| A 실제 영상에서 새 결과 생성 | 인수인계 명령으로 `/private/tmp/psi-pedal-02-review.json` 생성. 333개 표본, 13320ms. 기존 웹 결과와 cmp 일치. 코드에서 픽셀 비교 함수를 호출하며 이전 결과나 시간별 정답을 읽지 않음 | 충족 |
| B 결과 계약·웹 영상 | 최상위 필드, 세 라벨/null, 정수 시각, 0ms 시작, 중복 없는 증가, duration 미만을 검사. 원본·웹 영상 cmp 일치, JSON의 `/pedal-demo/pedal.mp4`에 해당하는 파일 존재 | 충족 |
| C 대표 세 상태 | 새 JSON에서 400ms none, 2000ms brake, 5200·8400·9200ms accelerator, 12400ms none 조회 확인. 접촉 인화의 실제 모습과 대체로 일치 | 충족 |
| D 유지·주변 구간 | 0–13.2초를 200ms 간격으로 보여 주는 overview 4장을 직접 확인. 액셀 유지 구간에서 none으로 변하지 않음. 애매한 전환은 null | 충족 |
| E 누락 오류 처리 | 임시 경로의 영상 누락·기준 이미지 누락으로 각각 재실행. exit 1, 명확한 오류, 새 결과 파일 없음 | 충족 |
| F 재개 가능한 인수인계 | 설치·실행 명령, 의존성, 원본·웹 파일 위치, 계약, 알려진 한계가 02-analysis.md에 있음. 상태 문서·작업 로그 존재. Git 제외도 재확인 | 충족 |

## 실행 근거

저장소 루트에서 다음 명령을 실행했습니다.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python tools/pedal_demo/analyze.py --video data/real-driving/pedal-demo-selection/pedal.mp4 --config data/real-driving/pedal-demo-selection/rule-probe.json --out /private/tmp/psi-pedal-02-review.json
cmp apps/web/public/pedal-demo/result.json /private/tmp/psi-pedal-02-review.json
cmp data/real-driving/pedal-demo-selection/pedal.mp4 apps/web/public/pedal-demo/pedal.mp4
```

세 명령 모두 종료 코드 0입니다. 별도 임시 스크립트로 JSON 계약·대표 상태·누락 시 실패 동작을 확인했습니다. 새 의존성 설치는 수행하지 않고 인수인계의 기존 가상환경을 재사용했습니다.

## 단계 03에 전달할 한계

- 표본은 brake 117개, accelerator 64개, none 86개, null 66개입니다. null은 2640ms로 전체의 약 19.8%입니다. 정확도 측정값이 아닙니다.
- 전환의 null과 후반 40–80ms의 짧은 판정 누락이 있습니다. 현재 시연 기준에서는 허용되며, UI에서 이를 '조작없음'으로 바꾸지 말고 '판정 불가'로 보여 주어야 합니다. 화면이 깜빡일 가능성은 단계 03 재생에서 확인합니다.
- 결과는 해당 샘플의 영상상 자세 추정입니다. 교육 영상 세 샷의 편집 경계를 실제 연속 동작으로 해석하지 않습니다.
- CFR 단일 샘플용 도구라는 범위와 일치합니다. 범용 디코더·품질 시스템·다른 영상 성능을 이번 완료 조건으로 요구하지 않았습니다.
- 웹 자산은 로컬에는 있지만 Git 제외입니다. 다른 환경에서는 인수인계의 재생성 절차가 필요합니다.
- UI·seek·타임라인·브라우저 재생은 아직 확인하지 않았습니다. 단계 03과 04의 작업입니다.

현재 단계의 완료를 막는 결함은 발견하지 못했습니다. 구현 코드는 수정하지 않았습니다.
