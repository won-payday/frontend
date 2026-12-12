# Frontend Case Studies · 기술적 문제 해결 기록

[기술 설계](README.md) · [프론트 README](../../README.md)

> 2026-12-12 기준. 증상·원인·조치·검증 범위와 한계를 구분한다. 실제 서비스나 OS에서 재시험하지 않은 항목은 별도 검증으로 남긴다.

| ID | 문제 | 대응 | 근거 |
| --- | --- | --- | --- |
| FE-01 | 인증 복원·이전 계정 요청의 늦은 응답 | Cookie 세션·계정별 상태 정리 | #86, client |
| FE-02 | 분석·실행 요청 충돌·응답 유실 | 동일 요청 키·서버 조회 복구 | #83, #70 |
| FE-03 | 브라우저 Mock과 실제 서비스의 혼용 | 모드 가드·전용 상태 | #183 |
| FE-04 | PWA 설치 및 브라우저 API 미지원 | 설치/세션 경계·안전 감지 | #296, #318 main |
| FE-05 | 관리자 polling 부하·스트림 단절 | SSE 변경 신호·GET·fallback | #295 |
| FE-06 | 비차단 로딩 표시의 시각적 방해 | 인라인 진행 상태·접근성 유지 | #302/#328 |

## FE-01. 세션 복원과 계정 간 상태 격리

**문제/위험.** 새로고침 시 인증을 잃거나, 이전 고객의 늦은 요청·캐시가 새 계정 상태를 오염시킬 수 있다. 네트워크 오류를 로그아웃으로 처리하는 것도 정상 세션을 손상시킨다.

**조치.** #86의 서버 Cookie 세션 복원, 401 처리 및 로그아웃 캐시 정리를 사용한다. 현재 client는 요청 시점의 apiSession을 WeakMap에 기록하고 401 응답 때 현재 세션과 동일한 경우만 만료 콜백을 호출한다. 실제 API 호출은 모드 가드의 검사를 거친다.

**검증.** #86 develop 병합과 현재 client 구현 확인. 실제 HTTPS 및 설치 앱의 세션 복원·계정 교체는 이 문서 작성에서 재시험하지 않았다.

**재발 방지.** 401과 503/통신 실패를 구분하고 늦은 401, 로그아웃, 계정 교체, 새로고침을 회귀 조건으로 삼는다. 인증 정보나 실제 고객 응답을 로그에 남기지 않는다.

근거: [#86](https://github.com/won-payday/frontend/pull/86) · [client](../../src/api/client.ts) · [BE 인증 계약](https://github.com/won-payday/backend/blob/develop/docs/api/BROWSER_SESSION.md).

## FE-02. 분석 및 실행 요청의 안전한 재시도

**증상/위험.** 요청 중 충돌, 응답 유실 또는 후속 조회 실패로 진행 상태가 고정될 수 있다. 신규 실행 요청으로 반복하면 중복 거래 위험이 있다.

**조치.** useLiveAction은 활성 요청/시그니처를 추적해 중복을 차단하고 동일 시그니처의 불확실한 요청은 기존 키를 재사용한다. 충돌 상태는 다시 조회하고 입력을 잠그며 확인된 상태를 바탕으로 복구한다. 조회 실패는 기존 GET 재시도로 처리한다.

**검증.** #70 작성자 보고에서 제출 브랜치 lint·단위/컴포넌트 114건·Chromium E2E 16건·운영 빌드 통과. 합성 응답으로 수정안 새로고침·재로그인, 견적 변경, 같은 멱등 키, 409 실행 ID 유무 및 GET 재시도를 검증했다. 실제 AI와 공유 DEV 통합은 별도였다. #83은 오류별 복구 보완으로 develop에 병합됐다.

**재발 방지.** 새 키 재발급을 무조건 재시도의 해법으로 삼지 않고 서버의 PENDING/UNKNOWN·버전 충돌을 구분한다.

근거: [#70](https://github.com/won-payday/frontend/pull/70) · [#83](https://github.com/won-payday/frontend/pull/83) · [useLiveAction](../../src/features/allocation/useLiveAction.tsx) · [BE #118](https://github.com/won-payday/backend/pull/118).

## FE-03. 공개 체험의 실제 금융 API 호출 방지

**문제/설계 요구.** 다수의 발표 관람자가 서비스를 경험하면서도 실제 계정·AI 비용·서버 금융 상태와 혼용되지 않아야 한다.

**조치.** 문서별 모드 가드와 adapter, 탭별 sessionStorage, 전용 초기화 범위를 분리한다. 지원되는 합성 원금·생활비 편집 조건만 허용하고, 고정 응답과 모의 실행을 재사용한다. 실제 API를 우회 호출하는 경로를 막는다.

**검증.** #183의 public-demo E2E에 실제 API 전송 0건, 질문·의견·승인·실행·새로고침을 검사하는 시나리오가 추가됐다. 당시 161개 사전 산출 변형의 합계·잔액 보존식 대조 기록이 있으나 최종 CI 및 팀 검산/실제 BE 대조의 확인 범위를 확대하지 않는다.

**재발 방지.** 공개 Mock과 서버 학생 계정을 혼용하지 않는다. Mock 응답을 실제 API 명세·실모델 결과·금융 기대값의 원본으로 사용하지 않는다.

근거: [#183](https://github.com/won-payday/frontend/pull/183) · [demoAdapter](../../src/features/demo/demoAdapter.ts) · [E2E](../../e2e/public-demo.spec.ts) · [모드 경계](../demo-mode.md).

## FE-04. PWA 진입 및 브라우저 API 미지원

**증상.** #318의 학생 자동 접속 변경 후 jsdom에서 window.matchMedia 미지원으로 기존 심사위원 진입 렌더가 중단되어 단위·컴포넌트 테스트 3건이 실패했다. iOS 설치 앱의 세션 분리 및 기존 manifest/아이콘 캐시는 별개의 기기 제약이다.

**조치.** e0c3f3a에서 기존 설치 감지의 미지원 안전 처리를 추가했다. 발표용 main은 학생/심사위원 서버 발급과 복구 흐름을 유지하며 다른 계정을 자동 덮어쓰지 않는다. 실제 OS에서는 같은 모드로 설치하고 앱 안의 세션·권한을 다시 확인한다.

**검증.** #296과 #318의 main 병합 확인. #318 PR에 실패 원인과 패치 기록이 있다. 이 문서에서 후속 CI 전체 결과, 실제 iOS/Android 설치 및 80명 동시 접속은 재검증하지 않았다.

**재발 방지.** 브라우저 API 존재 여부, standalone/일반 모드, 오프라인 복귀, 다른 세션 보호를 분리해 테스트한다. jsdom 성공으로 OS 설치/푸시 수신까지 보장하지 않는다.

근거: [#296](https://github.com/won-payday/frontend/pull/296) · [#318](https://github.com/won-payday/frontend/pull/318) · [PWA 가이드](../pwa.md) · [발표용 main](https://github.com/won-payday/frontend/tree/main).

## FE-05. 관리자 실시간 상태와 장애 복구

**문제/위험.** 주기적 전체 조회는 비용이 늘 수 있고, SSE 연결에만 의존하면 단절 시 최신 상태를 알 수 없다. 이벤트 건수를 그대로 신규 접속 인원으로 세는 것도 부정확하다.

**조치.** ready 이후 성공한 GET으로 실시간 상태를 표시하고 변경 burst를 coalesce, 단일 in-flight와 trailing 갱신으로 처리한다. 정합성 조회와 조건부 polling fallback을 유지한다. 지급·초기화 작업, 숨김 탭, 인증 만료 등 기존 안전 경계를 지킨다.

**검증.** #295의 0638d99 [Frontend CI](https://github.com/won-payday/frontend/actions/runs/48251185153) 성공. parser/transport/abort/watchdog, 오류별 복구, burst·지급 중단·미지원 경계를 다룬 기록이다. 최종 head와 실제 두 WAS·Gateway·300명 성능은 별도다.

**재발 방지.** 신호 유실/단절/재연결, 중복 갱신, 읽기 한도, 마지막 성공 시각을 관측한다. 임의의 SSE 성능 개선율·p95를 주장하지 않는다.

근거: [#295](https://github.com/won-payday/frontend/pull/295) · [useAdminRealtime](../../src/features/admin/useAdminRealtime.ts) · [BE #221](https://github.com/won-payday/backend/pull/221) · [Infra #33](https://github.com/won-payday/infra/pull/33).

## FE-06. 불필요한 전역 로딩 표시

**증상.** 일반 API 호출 때 상단 파란 진행 바가 나타나 화면 전환에 방해가 된다는 사용자 피드백이 있었다.

**조치.** develop #302에서 비차단 진행 바를 제거하고 버튼별 처리 중 표시·중복 클릭 방지·차단형/취소 가능 진행 다이얼로그와 스크린리더 상태를 구분했다. main #328은 상단 진행 표시와 실행 상세 대기 상태 위주로 백포트했으며 develop의 모든 인라인 표시를 포함하지 않는다.

**검증.** #302는 PR 기록상 lint·단위·컴포넌트·build·browser smoke 및 PR 규칙 통과. #328은 E2E 기대값을 갱신했으며 본 문서에서 그 head의 CI 및 실제 시각을 재시험하지 않았다.

**재발 방지.** 접근성과 차단성에 필요한 피드백을 제거하지 않고, 요청 범위에 맞는 표시와 중복 클릭·E2E 조건을 유지한다.

근거: [#302](https://github.com/won-payday/frontend/pull/302) · [#328](https://github.com/won-payday/frontend/pull/328).

---

새 사례는 증상·환경·원인 확인 범위·조치·검증 SHA/테스트·미확인 항목을 구분한다. 실제 고객 화면·운영 접속 경로·인증 정보는 기록하지 않는다.
