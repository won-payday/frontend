# 관리자 SSE 실시간 갱신 설계 검토안 (#294)

상태: Draft / 미구현 / 기본 polling 변경 없음. 2026-12-09.
관련: #212, #285(병합), won-payday/backend#220/#221, won-payday/infra#32.

## 1. 현재 코드 및 변경 경계

기준 develop 513a721: #285 f62bdc1 전체 CI 및 사용자 로컬 빌드 성공, develop 병합 확인. AdminConsoleLive.tsx의 TanStack Query refetchInterval/OnWindowFocus, paused/expired/busy/review/resetOpen, uncertain/resetUnknown, admin.ts의 관리자 HTTPS 전송 및 GET /users 전체 keyset 검증, adminUserView.ts의 rosterRefreshMs(최소 5초, 50행 페이지 수 비례), #283 변화 알림 및 #285 미관측/행사 증빙 오류 격리를 그대로 보존한다. 기존 /preview/admin은 개발 예시이며 운영 /admin과 분리. 이 PR은 화면/라우팅/권한/금융 코드 변경 없음.

## 2. 서버 계약 제안 (BE #220/#221 승인 전 연결 금지)

GET /api/v1/internal/admin/events, same-origin HTTPS fetch stream, Authorization: Bearer + X-Payday-Admin: 1, credentials: omit, cache: no-store, redirect: error, referrerPolicy: no-referrer. 현재 assertRealApiAllowed, 독립 창, 관리자 자격 형식, 세션 만료 검사 유지. EventSource는 필요한 헤더를 직접 붙일 수 없으므로 fetch + ReadableStream + TextDecoder 후보. 토큰 URL/query/localStorage/로그 금지. 별도 제안 VITE_ADMIN_SSE_ENABLED=false; 기존 ADMIN_CONSOLE_ENABLED와 분리.

서버의 ready / invalidate / keepalive 세 가지 이벤트에 고정 JSON {"v":1}. 빈 줄로 frame 종료, UTF-8, CRLF/LF. ready 이후 새 GET, invalidate는 dirty 신호만, keepalive는 연결 신호(고객 heartbeat와 별개). 사용자 ID/금액/역할/접속 수가 stream에 없어야 하고 목록/지급 승인 정답은 adminApi.users()/preview/confirm뿐. 이벤트 ID/replay 없음, 재연결 시 전체 조회. Content-Type/HTTP 성공 및 제한된 frame schema 확인; malformed/unknown/과대 데이터/부분 frame timeout은 정상 데이터로 사용하지 않음. 파서/전송은 src/api/adminRealtime.ts 후보로 분리.

## 3. 상태 머신 (제안)

| 상태 | 표시 | 목록 조회 |
|---|---|---|
| OFF/서버 미지원 | 기존 N초 자동 조회 | 기존 rosterRefreshMs |
| CONNECTING | 실시간 연결 중 · 자동 조회 유지 | 기존 polling 유지 |
| READY | 실시간 갱신 | ready 직후 전체 GET, 변경 dirty coalesce 및 제한된 주기적 정합 조회 |
| DISCONNECTED | 연결 끊김 · 자동 조회로 복구 | 기존 안전 polling, 제한 backoff+jitter 재연결 |
| PAUSED | 자동 갱신 일시 중단 | 금융 확인창/지급/초기화/숨김 탭 동안 중단, 복귀 시 새 GET |
| AUTH_STOP/ERROR_STOP | 기존 인증 만료/자동 조회 중지 | 자격·429·일반 GET 실패 처리 유지; 임의 자동 재시도 금지 |

- 연결은 인증된 활성 독립 문서당 하나. useEffect cleanup/AbortController, React StrictMode 중복/페이지 전환/logout/만료/탭 숨김까지 정리. keepalive watchdog 후보 30초(서버 간격·Gateway 실측에 따라 확정), 최대 수명 및 backoff 1/2/4/8/15초+jitter 후보. 구버전 404/405는 정상 /session 확인 후 polling, 403/503은 인증/운영 경계를 임의 완화하지 않는다. 429는 기존 정지·수동 확인, 스트림 인증 실패 시 전체 안전 경계 유지. 오류 메시지 원문과 토큰은 표시/저장하지 않는다.
- ready만 받았다고 신선 데이터 표시하지 않는다. 새 GET 성공 후만 실시간 관측 표시. 연결 끊겨도 마지막 성공 자료·시각을 보존, 0명으로 덮지 않음. 주기적 reconciliation(예: 30초 후보) 및 15초/60초 접속 경계·분석 만료 등 무이벤트 시간 변화도 새 GET으로 반영; 실제 감지 정책 BE와 협의.
- invalidate는 최소 250~500ms debounce 후보, 전체 keyset 순회 중 dirty 플래그 1개로 합치고 완료 후 필요한 trailing GET 1회, GET 최소 간격은 50행/페이지, 관리자 수, 서버 rate limit의 실측 기준. 여러 신호에서 query.refetch 연속 호출이나 cancel/refetch 폭주 금지. 이벤트가 유실되더라도 정합 조회·재연결 GET으로 수렴. 단일 query key(토큰 없음), 기본 roster validation 실패는 기존 정지 유지. #285 judgeEvidenceInvalid처럼 행사 증빙만 오류인 경우 현황 미확인 및 기본 roster 보존.
- 확인권 review/busy/resetOpen/uncertain 상태에서 지급·초기화 자동 실행/확인권 갱신 금지. 안전한 시점에 새 전체 GET 및 필요한 재검산. 기존 작업 성공 직후 수동/자동 조회와 중복을 합친다. read-only stream은 실제 지급 또는 AI 호출 권한 아님.
- UI: ac-refresh-state 및 데이터 갱신 도움말에 '실시간 연결 중 / 실시간 갱신 / 자동 조회로 복구 / 일시 중단 / 중지', 마지막 성공 시각, 미관측 수. 신규 가입/ONLINE 전환 누적 알림은 기존 성공한 roster 비교만 사용; 이벤트 하나를 신규 1명으로 카운트하지 않음. 디자인 변경 최소. #285 목표 4명과 서버 한도 구분 유지.

## 4. 테스트 매트릭스

| 대상 | 회귀 조건 |
|---|---|
| parser | UTF-8 분할, CRLF/LF, 여러 frame/청크, 부분 frame, malformed/unknown/oversize/EOF, fixed schema, raw token/개인정보 로그 없음 |
| transport | HTTPS/same-origin/독립 창/관리자 헤더·쿠키 미전송/no-store; 401/403/503/429/404, 잘못된 content type, disconnect/abort/timeout; 구버전·flag OFF |
| scheduler | ready 후 GET, 신호 100개 burst, single flight+trailing, 주기 정합성, reconnect, tab 숨김/복귀, StrictMode·logout/만료 cleanup, 지급/초기화 중 일시 중단 |
| UI | 기존 학생·일반·공통 QR 행, 미관측/잘못된 judge 증빙 격리, 페이지 251+ 중복/커서/실패, 신규 알림 누적, 마지막 성공 유지; 명시적 preview/confirm만 수행, 409 업무 상한 유지 |
| E2E | fake SSE/GET 라우팅으로 실제 /admin 및 360~430px/PC, 연결 실패 polling 복구, 토큰 비노출, 쓰기 요청 자동 0건 |
| 실환경 | BE #220/Infra #32의 승인된 두 WAS·300명·6페이지 이상 및 관리자 1~2명 10분 비교. 변경→성공한 전체 관측 지연, GET/DB·429/5xx·timeout·누락/중복 및 기존 금융 경계 |

부하 목표 p95 2초는 제안 SLO이며 실제 보장 아님. 300명 동시 heartbeat에서 불필요한 full GET 절감, 15/60초 시간 전환 정확성 및 수렴을 확인한다. 실환경/CI/팀 승인 결과를 기록하기 전 기능 ON 금지.

## 5. 순서 및 롤백

#285 병합 완료 → BE #220/#221 계약 합의 및 격리 전달 검증(동시에 FE 순수 파서/스케줄러 단위 개발 가능) → 실제 스트림 연동 → Infra #32 Gateway/연결/부하 확인 → 팀 승인 후 운영 플래그 ON. 장애 시 FE SSE flag OFF 및 이전 정상 버전으로 돌아가 기존 polling 유지. 신규 패키지, DB/인프라 설정, 사용자 데이터/금융 코드 변경 없음. 이 문서 PR은 실행 가능한 실시간 기능이 아니라 후속 구현을 위한 설계·인수 기준이며 CI/실제 화면/운영 검증은 미수행.

## 6. #295 최초 구현 후보 (이 섹션이 이전 제안과 다르면 우선)

- VITE_ADMIN_SSE_ENABLED=true인 승인 빌드에서만 src/api/adminRealtime.ts의 기존 인증 GET 스트림. flag 공란/false는 기존 5초/페이지 적응 polling 그대로. strict ready/invalidate/keepalive + {"v":1}, 1KiB frame/64KiB chunk, UTF-8·CRLF/LF, 초기 20초/후속 25초 watchdog 및 cleanup. 404/405 및 구버전 denyAll 403은 기존 /session 성공·유효기간 확인 후 기존 polling만 허용; stream 자체의 권한 우회 없음. 401/429/503 및 /session 실패는 기존 정지/재인증. 전용 ADMIN_SSE_UNAVAILABLE 409, 일반 네트워크/EOF/프레임 오류는 polling fallback.
- src/features/admin/useAdminRealtime.ts: 활성 탭/유효 세션 단일 연결, 변경 250ms 합치기, TanStack Query 실제 in-flight 확인·trailing dirty, 완료 후 페이지 수×1.5초 최소 간격(최소 1.5초). 두 관리자 같은 WAS에서 지속 변경 시 제안 약 80 GET/min에 맞춘 보수적 후보; 기존 polling/수동 조회/연결 부하 포함 실측 필요. 300행이면 최대 6 GET/순회 및 지속 변경 시 다음 SSE 조회까지 최소 9초. 따라서 300명 burst에서도 p95 2초를 보장할 수 없다. 실부하 후 rate limit·부분 갱신 설계 및 SLO 조정 필요. 30초 정합 polling, 1~15초+jitter backoff, unsupported는 현재 활성 구간 재연결 중지.
- AdminConsoleLive.tsx: ready 후 새 GET 성공 전까지 기본 polling, 이후 실시간 갱신 표시. 연결 장애/미지원은 기존 조회 복귀, 확인창/지급/초기화/숨김/종료/오류는 stream 취소. 기존 query·승인/확인권·미관측·누적 알림 보존. SSE는 GET만 수행, 재조회로 지급/초기화 요청 없음.
- API parser/transport/timeout/구버전·권한 회귀 및 컴포넌트 burst/in-flight/trailing·금융 작업 중단·미지원·429 회귀 추가. 신규 CI 및 실제 HTTPS 브라우저·BE/두 WAS/Gateway·300명 실측/팀 승인 미수행. 기존 운영 플래그/의존성/DB/인프라 변경 없음.

## 8. 12/09 승인 후 DEV 빌드 연결

사용자가 SSE 변경 적용에 필요한 승인을 받았다고 전달했다. 승인 원문/승인자 및 실제 운영 부하 결과는 별도 기록이 필요하다. 기존 기본 OFF와 안전 경계를 보존하며 실제 DEV 적용은 호스트 담당자가 수행한다.

- Dockerfile ARG/ENV `VITE_ADMIN_CONSOLE_ENABLED`, `VITE_ADMIN_SSE_ENABLED`(둘 다 기본 false), Jenkins develop 빌드에 지속 Job 환경값 `WLP_DEV_ADMIN_CONSOLE_ENABLED`, `WLP_DEV_ADMIN_SSE_ENABLED`를 전달한다. 이전 Dockerfile에는 관리자/SSE build arg가 없어 Vite 코드가 배포 이미지에 자동으로 활성화된다고 가정할 수 없었다. true/false만 허용하며 SSE=true+console=false는 빌드 전 거절. 키·토큰을 빌드 인자로 넣지 않는다. PRD Dockerfile 기본 false 보존. .env.example은 로컬 참고만, .dockerignore/기존 실제 .env 불변.
- 승인된 DEV Job의 **지속** 설정에서 console=true, SSE=false로 먼저 관리자 polling 및 인증 검증. BE #221/Infra #32 호환 적용과 실환경 검증/승인 이후 두 값을 true로 설정하고 DEV WEB 이미지 새 빌드/배포. 이미 빌드된 정적 파일은 런타임 컨테이너 환경변수만 바꿔서는 적용되지 않는다. 자동 Jenkins 재배포에서 같은 입력을 유지하며, SSE 장애 시 WLP_DEV_ADMIN_SSE_ENABLED=false로 복구 빌드(관리자 콘솔은 true 유지), 기존 BE OFF/정상 이미지 복원 경로 병행. 실제 설정값 조회/변경, Jenkins job 실행/Registry push/DEV 접근은 하지 않았다.
- 이번 빌드 계약 변경으로 기존 head 0638d99의 CI PASS를 새 head의 PASS로 간주하지 않는다. 플래그 3개 유효 조합 및 SSE 단독/잘못된 값 거절, Docker/Job 실제 적용, DEV /admin과 스트림, 300명 부하·PRD 경계 검증 필요.

- Docker build 단계의 테스트 실행은 두 flag를 false로 격리하고, SSE ON 회귀는 기존 vi.stubEnv 테스트에서 명시한다. 실제 Vite production build에는 승인된 ARG/ENV 그대로 적용. 운영 true 빌드에서 기본 OFF 테스트가 의도치 않게 실시간 요청을 시작하는 것을 방지한다.

## 9. 12/09 #221 슬롯 한도 및 읽기 예산 리뷰 후속 (현재 계약 우선)

- BE #221의 429 `ADMIN_SSE_STREAM_LIMIT`(인증/공통 GET 제한 후 writer 4개 슬롯 포화)만 정확한 오류 envelope로 판별해 기존 polling으로 조용히 복귀, 15~30초+jitter 후 제한 재연결. 일반 `ADMIN_RATE_LIMIT`, Gateway/미확인 429, 실제 GET /users 429는 기존 자동 조회 정지·수동 확인/금융 작업 차단. 이 두 종류를 동일하게 fallback 처리하지 않아 공통 요청 한도를 우회하지 않는다. 서버 오류 원문·토큰 비노출.
- SSE build에서 연결 중/미지원/장애/슬롯 포화 polling도 기존 5초/페이지 적응과 페이지당 1.5초 하한 중 큰 값을 사용. 기본 OFF build는 기존 300행 6초 polling 그대로. 300행(50행×6페이지)에서 SSE 연속 갱신/복구 polling 후보 9초, 두 관리자 지속 순회 약 80 GET/min. 공통 GET 120/min에는 세션/스트림/수동·최초 조회 및 reconciliation, 여러 탭과 minute-window burst도 포함될 수 있으므로 절대 한도 보장 아님. 실제 300명 혼합 부하/동시 1~2 관리자 실측과 Gateway 한도 검증 필요. 30초 정합 조회도 페이지 수 하한을 준수. FE 429 자동 차단 유지.
- BE 유휴 keepalive 5초로 단축되었으나 FE watchdog 25초 유지(중간 프록시/지연 내성), 실제 disconnect 감지/슬롯 반환 시간 보장은 아님. transport의 정확 코드 및 실패 분기, 300명 간격, fake timer 15초 대기/cleanup, 실제 컴포넌트의 슬롯 포화 vs 공통 GET 429/금융 경계 회귀 추가. 실제 브라우저 강제 종료/Gateway/부하 검증은 #33에 남겨 둔다.


## 10. PRD Hotfix (#309)

- main 9efed13의 #296 실제 심사위원 인증·#305 신규 브랜드를 유지하고 #285/#295의 현황판과 SSE 코드를 선별 반영한다. #298/#300/#301의 급여 입력·가입 UI만 함께 반영한다. 기존 QR 회귀와 급여 입력 E2E를 통합한다.
- PRD 이미지에는 기존 #295의 Docker ARG/ENV 계약(관리자 콘솔 및 SSE 기본 false)을 반영하지만 DEV 전용 저장소 Jenkinsfile과 실제 관리자 관리 PRD Pipeline은 변경하지 않는다. PRD 관리자 콘솔을 사용하려면 기존 승인된 콘솔 빌드 입력을 보존해야 한다. SSE 활성화는 별도 PRD 빌드 입력, 서버 두 승인 플래그, 실제 Gateway/두 WAS/연결 예산·부하 검증과 운영 승인 이후에만 가능하다. 본 작업에서는 실제 설정을 확인하거나 변경하지 않는다. 배포와 활성화를 구분한다.
- BE #223 / 기존 #221의 서버 계약과 함께 검증한다. 기본 OFF에서는 기존 polling 사용. 서버를 먼저 배포한 다음 호환 FE를 배포하는 순서를 권장하며, 실제 CI 및 팀 검토 전 병합하지 않는다.
