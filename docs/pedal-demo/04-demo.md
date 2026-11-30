# 단계 04 인수인계 — 업로드 영상의 실제 분석

- 상태: **완료**, 2026-11-17 KST. 수정된 04 실행 지시의 A–G를 실제 로컬 브라우저에서 확인했습니다.
- 실제 완료 범위: 파일 선택 → FastAPI 업로드 → 요청별 파일에서 분석 CLI 실행 → 새 응답 검증 → 같은 요청 영상·판정·타임라인 재생. 정적 JSON이나 해시 캐시를 사용하지 않습니다.
- 방법: 기존 ROI·기준 이미지·상관 비교를 유지합니다. UUID별 폴더에 업로드 바이트와 SHA-256을 저장하고 API와 같은 `sys.executable`로 분석기를 실행합니다. 동기 FastAPI 경로가 threadpool에서 실행되므로 subprocess가 async 이벤트 루프를 막지 않습니다.
- 범위: 선정 샘플 한 개의 로컬 기능 시연입니다. 임의 영상의 일반화 성능, 실제 차량 정확도, 압력·속도·점수, 공개 배포는 구현·검증 범위에 없습니다.
- 관련 작업 기록: `agent_log/20261117_152103.md`.

## 설치와 실행

저장소 루트에서 실행합니다. 실제 환경은 Python 3.12.7, NumPy 2.5.5, OpenCV 5.0.0.93, FastAPI 0.163.1, Starlette 1.10.0, Pydantic 2.14.3, uvicorn 0.54.0, python-multipart 0.0.34였습니다. Torch·DB·워커는 필요하지 않습니다.

```sh
cd /Users/ihan/dev/PSI-Drive
# 환경이 없을 때만 생성
python3 -m venv /private/tmp/psi-pedal-selection-venv
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install -r tools/pedal_demo/requirements-selection.txt
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install -e apps/api
/private/tmp/psi-pedal-selection-venv/bin/python -m uvicorn psi_api.main:app --host 127.0.0.1 --port 8000
```

별도 터미널에서 웹을 실행합니다. 사용한 Node는 24.22.1이며 기존 package.json의 명령을 사용했습니다.

```sh
cd /Users/ihan/dev/PSI-Drive/apps/web
export PATH=/Users/ihan/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH
# node_modules가 없을 때
npm ci --cache /private/tmp/psi-pedal-npm-cache --no-audit --no-fund
NEXT_PUBLIC_PEDAL_API_URL=http://127.0.0.1:8000 npm run dev -- --hostname 127.0.0.1 --port 3000
```

`NEXT_PUBLIC_PEDAL_API_URL`은 origin이며 미설정 기본값도 `http://127.0.0.1:8000`입니다. 빌드 시 브라우저 번들에 반영됩니다. CORS 허용 웹 origin은 `http://127.0.0.1:3000`, `http://localhost:3000`만입니다. 웹 호스팅에 API가 함께 배포되지는 않습니다.

시연 절차:

1. `http://127.0.0.1:3000/analysis/` → **페달 영상 시연 열기**.
2. `/Users/ihan/dev/PSI-Drive/data/real-driving/pedal-demo-selection/pedal.mp4` 선택.
3. **분석 시작**을 누릅니다. 수동 CLI 실행은 필요 없습니다.
4. 업로드·분석 중에는 중복 실행을 막고 실제 응답을 기다립니다. 진행률 퍼센트는 없습니다.
5. 결과의 요청 ID·입력 해시·표본 수와 업로드 영상, 현재 판정, 타임라인을 확인합니다. 같은 파일로 분석 버튼을 다시 누르거나 다시 선택해도 새 요청이 실행됩니다.
6. 0초 무조작, 1.20초 판정 불가, 2.00초 브레이크, 4.67초 액셀을 확인할 수 있습니다. 타임라인 클릭·방향키·Home/End·재생·정지·되감기를 사용할 수 있습니다.

영상·9개 기준 PNG는 기존 01/02와 마찬가지로 로컬 Git 제외 자산입니다. 없는 환경에서는 `data/real-driving/pedal-demo-selection/README.md`의 자산 준비 절차가 먼저 필요합니다. 원본·기준 이미지·판정 규칙은 바꾸지 않았습니다.

## API·파일 계약

- `POST /v1/pedal-analyses`: multipart `video`, 최대 **50 MiB (52,428,800바이트)**. 서버 파일명은 항상 `input.mp4`이며 사용자 파일명을 경로로 쓰지 않습니다.
- 실제 디코딩된 960×540·25fps 형식과 전체 프레임의 CFR/PTS·디코딩 수를 확인합니다. 확장자만으로 성공 처리하지 않습니다. 60초 CLI 실행 제한, UI 응답 대기 제한은 75초입니다.
- 호출 인수는 `sys.executable analyze.py --video <이번 UUID/input.mp4> --config <기존 rule-probe.json> --out <이번 UUID/result.json> --web-video /v1/pedal-analyses/<UUID>/video --require-demo-format`입니다. shell 실행을 사용하지 않습니다.
- 응답은 `{analysis_id, source_sha256, result: {video, duration_ms, method, samples}}`. 표본 시각·라벨/null·길이와 현재 UUID의 영상 경로를 서버와 웹 양쪽에서 확인합니다.
- `GET /v1/pedal-analyses/{UUID}/video`: 성공 마커가 있는 해당 업로드 파일만 제공합니다. UUID 오류는 422, 미완료/없는 요청은 404입니다. 실제 브라우저 요청에서 **206 Partial Content**를 확인했습니다.
- 업로드 초과 413, 빈 파일/잘못된 영상/분석 거부 422, 서버 준비/저장/실행 실패 500, 결과 계약 오류 502, 실행 제한 초과 504. 개발용 상세 stderr는 서버 로그에만 남깁니다.
- `out/pedal-upload-demo/<UUID>/input.mp4`, `result.json`, `success.json`을 사용합니다. 완전한 결과 검증 후 원자적으로 `success.json`을 발행하며 실패 요청의 영상·결과는 공개하지 않고 제거합니다. 성공 파일은 재생 중 지우지 않습니다.
- 루트 `.gitignore`의 기존 `out/` 규칙으로 실행 데이터가 제외됩니다. 서버 재시작 후에도 완료된 파일은 재생 가능하며 작업을 자동 재개하지 않습니다.
- 수동 정리: API를 중지하고 모든 결과 재생을 닫은 뒤 Finder에서 **`out/pedal-upload-demo/`만** 휴지통으로 옮깁니다. 원본 데이터·기준 이미지·기존 public 자산은 정리 대상이 아닙니다. 다음 요청 시 폴더가 다시 생성됩니다.

브라우저가 파일을 교체하거나 새 분석을 시작하면 이전 결과·영상·오류를 제거합니다. AbortController와 요청 토큰을 함께 사용해 이전 요청의 지연 응답을 무시합니다. 취소된 브라우저 요청의 서버 분석은 끝날 수 있지만 그 결과를 현재 화면에 연결하지 않습니다.

## A–G 직접 확인 근거

| 조건 | 실제 확인 결과 |
| --- | --- |
| A | 실제 파일 chooser로 원본 선택 후 UI 버튼에서 분석. `23482efe-ce46-4886-82c1-ff55cc190b11`, 해시 아래 값과 일치, 333개·13320ms. 서버 `analysis_start`·`analysis_complete`에 이번 파일 경로와 같은 해시 기록 |
| B | `public/pedal-demo/result.json`, `pedal.mp4`를 `/private/tmp/psi-pedal-04-static-backup/`으로 임시 이동한 상태에서 A/C/D와 실제 재생·시크 성공. 이후 두 파일 복원 및 이전 SHA-256 일치 확인 |
| C | 동일 바이트를 `psi-pedal-04-renamed.mp4`로 다시 선택. `e6de9c4d-9f7b-4bba-ad2d-408c2b33c52a`, 같은 해시·333개·13320ms지만 시작·완료 로그와 별도 입력/출력 폴더 생성. 캐시 반환 없음 |
| D | 실제 0–3초 파생 클립을 chooser로 선택 후 UI 분석. `be941150-40ed-4e8c-861e-97a8e95de037`, 해시·길이·표본 수가 아래처럼 달라짐. 액셀 표본을 강제로 추가하지 않음 |
| E | 첫 요청의 video.currentSrc가 해당 UUID의 API GET URL이며 duration=13.32, readyState=4. 0초 무조작, 1.20초 판정 불가, 2.00초 브레이크. 타임라인 중앙 클릭 약6.67초 → 2초 되감기 약4.67초 액셀. 재생 시 4.94초로 진행·일시정지 시 paused=true. End=13.32초, 처음으로=0초. 재업로드 결과도0초·정지로 초기화 |
| F | 11바이트 가짜 MP4 →422 오류·재시도, 이전 결과/영상 없음. 정상 클립으로 기준 PNG 하나 임시 누락 → 분석기 exit1·422, 복원. API 중지 → 로컬 연결 오류·재시도. 별도 임시 검증 모듈에서 실제 CLI 호출만6초 지연해 처리 중 다른 파일 선택: 이전 요청 `19972795-9e13-475d-9f4e-b4834f1226a6`이 서버에서75개 표본으로 완료된 뒤에도 새 파일 대기 상태·video 0개·결과 제목 0개 유지. 지연 모듈 중지 후 정상 API 복원 |
| G | `npm run build` 최종 exit0, TypeScript·10개 정적 페이지 생성 통과. 정상 API 복원 후 UI로 전체 샘플 재분석 `bde888fb-c323-4f10-b4df-e09cee2d683a`, 333개·13320ms·0초 초기화·4.67초 액셀 재확인. 실행·제약·파일 경로 기록 완료 |

원본/이름 변경 파일의 SHA-256:

```text
26b974002acda46f2ffb0fe551507567f9c16960ced9b6af457faf9270a23267
```

3초 클립은 960×540·25fps로 재인코딩했으며 파일은 `/private/tmp/psi-pedal-04-short.mp4`입니다. 해시:

```text
3f1b34a384d4a091b6d868fde64ae56e8aa2bad25069f1d698291fb3b542b3a4
```

원본은 none86·brake117·accelerator64·null66, **333개·13320ms**입니다. 짧은 클립은 none27·brake36·null12, **75개·3000ms**이며 accelerator는 없습니다. 각 요청 입력 파일을 다시 해시해 성공 응답과 일치함을 확인했습니다. 세 실제 성공 영상에 `Range: bytes=100-199`를 요청해206·정확히 원본의100바이트·Content-Range도 확인했습니다.

확인용 클립 생성 명령(기존 원본·기준 이미지 보존):

```sh
ffmpeg -hide_banner -loglevel error -i data/real-driving/pedal-demo-selection/pedal.mp4 -t 3 -an -c:v libx264 -pix_fmt yuv420p -r 25 /private/tmp/psi-pedal-04-short.mp4
cp data/real-driving/pedal-demo-selection/pedal.mp4 /private/tmp/psi-pedal-04-renamed.mp4
```

임시 증거: 서버 로그 `/private/tmp/psi-pedal-04-api.log`, 웹 로그 `/private/tmp/psi-pedal-04-web.log`, 최종 화면 `/private/tmp/psi-pedal-04-upload-result.jpg`, 요청별 요약 `out/pedal-upload-demo/verification-summary.json`. 지연 검증용 `/private/tmp/psi_pedal_04_delay.py`는 제품 코드에 포함하지 않았으며 현재 API는 정상 모듈입니다.

## 검사와 알려진 한계

API 자동 검사 실행:

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m pip install httpx pytest
/private/tmp/psi-pedal-selection-venv/bin/python -m pytest --confcutdir=apps/api/tests apps/api/tests/test_pedal_upload.py
```

**6 passed**, 0.85초. 용량/빈 파일·실패 영상 비공개·UUID·CORS·실행 실패/시간 초과/깨진 결과와 실제 CLI 호출을 검사합니다. 테스트가 만든3프레임 영상의 두 번 업로드가 서로 다른 UUID,120ms·3개 표본과 정확한 입력 해시를 반환하고 해당 바이트의 Range를 제공하는 회귀 검사도 포함합니다. TestClient의 httpx 사용에 대한 기존 Starlette deprecation 경고1개가 있으며 검사 실패는 아닙니다. 루트 센서 테스트는 이 가상환경의 pandas 미설치로 수집되지 않아, API 검사를 별도 경계에서 실행했습니다. 전체 센서 테스트 통과를 주장하지 않습니다.

웹 빌드: `apps/web`에서 위 Node PATH를 적용한 `npm run build`의 최종 exit0. 첫 시도는 샌드박스의 Turbopack 내부 포트 생성 EPERM으로 실패했습니다. 실패 캐시·생성 산출물을 `/private/tmp/psi-pedal-04-*stale*` 등으로 보존해 이동한 후 포트 생성 가능한 환경에서 재실행했습니다. 재실행 도중 기존 `.next/standalone` 충돌(ENOTEMPTY)도 해당 생성 폴더만 보존해 이동하여 해결했습니다. 기존 Next16.4.3의 보안 업그레이드 안내로 명령이 중단돼 안내에 따른 동일 명령 재시도의 최종 성공을 확인했습니다. **보안 경고는 해결되지 않았으며 Next 업그레이드가 권장됩니다.** 의존성 업그레이드는 이번 범위에서 하지 않았습니다. dev도 같은 안내 이후 재실행해 정상 실행 중입니다. dev가 자동 생성한 `apps/web/AGENTS.md`는 임시 경로에 보존해 구현 변경에 섞지 않았습니다.

API의 Pydantic2 검증과 FileResponse Range를 위해 전이 의존성에도 최소 버전 제약을 명시했습니다. Range 지원은 [Starlette 공식 릴리스 노트](https://www.starlette.io/release-notes/)와 설치 환경의 실제206 응답을 확인했습니다.

기존 알고리즘의 고정 ROI·샘플 전용 기준과 후반40–80ms null 깜빡임 한계는 유지됩니다. 영상은3개 교육 샷의 편집본이며 실제 페달 힘을 측정하지 않습니다. 작은 로컬 업로드용 동기 처리이며 대량 요청·사용자 인증·영구 보관·임의 코덱 브라우저 호환성은 구현하지 않았습니다. 형식은 맞지만 다른 화각의 영상은 성공적으로 디코딩되어도 정확한 판정을 보장하지 않습니다. 출처·이용 제약은01/02 문서를 따르며 공개 배포하지 않았습니다.

## 변경 파일과 후속 작업

- API: `apps/api/psi_api/pedal.py`, `main.py`, `apps/api/pyproject.toml`, `apps/api/tests/test_pedal_upload.py`.
- 분석기: `tools/pedal_demo/analyze.py`에 업로드용 형식 강제 옵션만 추가. 기존 CLI 기본 동작·설정·분류 규칙 보존.
- 웹: `PedalVideoDemo.tsx` 업로드 상태/요청과 재사용 플레이어, `lib/pedal-demo.ts` 응답 계약, `VideoAnalysisPage.tsx` 진입 설명.
- 문서: 본 인수인계, 공통 실행 안내·최신 개발 계획·04 실행 지시 상태, 새 작업 기록.
- 이번 요청의 필수 미완료 사항: 없음. 샘플 한 개의 로컬 업로드 분석 기능 시연이 완료되었습니다.
