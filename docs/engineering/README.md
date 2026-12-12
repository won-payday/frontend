# Frontend Engineering · 사용자 경험과 상태 관리

[프론트 README](../../README.md) · [트러블슈팅 사례](CASE_STUDIES.md) · [실행 가이드](../GETTING_STARTED.md)

> 기준일 2026-12-12. 개발 [fec531b](https://github.com/won-payday/frontend/tree/fec531b7390ba50862e2f663beb7e7ce5a1336d5), 시연 main [82dcba4](https://github.com/won-payday/frontend/tree/82dcba4025c5d97471ef905b696e1f3ea2385e03). 실제 코드와 기존 계약을 연결하는 탐색용 문서입니다. 현재 서버·기기·실모델의 동작을 새로 검증하지 않았습니다.

## 1. 사용자 여정과 계층

![사용자 여정](../images/payday-service-journey.svg)

| 책임 | 설계 | 구현·문서 |
| --- | --- | --- |
| 화면 | 모바일 공통 레이아웃, 캐릭터·금액·상태 표시, 입력 제약 | [UI 규격](../payday-ui.md), [브랜드](../payday-brand.md), [PaydayShell](../../src/components/layout/PaydayShell.tsx) |
| 앱 | Router/세션/QueryClient/모드 경계 | [App](../../src/app/App.tsx), [serviceMode](../../src/app/serviceMode.ts) |
| API | 동일 출처 REST, 공통 응답, 인증·오류 처리 | [client](../../src/api/client.ts), [auth](../../src/api/auth.ts), [Backend 연동 가이드](https://github.com/won-payday/backend/blob/develop/docs/api/FRONTEND_GUIDE.md) |
| 업무 흐름 | 원금 선택·분석·의견·수정·승인·실행 상태 전환 | [LiveFlow](../../src/features/allocation/LiveFlow.tsx), [useLiveAction](../../src/features/allocation/useLiveAction.tsx), [LiveExecutionPage](../../src/features/execution/LiveExecutionPage.tsx) |
| 체험 | 독립된 브라우저 합성 시나리오 | [demoAdapter](../../src/features/demo/demoAdapter.ts), [공개 체험](../public-demo-flow.md) |
| PWA | 설치·알림·네트워크 오류 안내, 금융정보 캐시 금지 | [manifest](../../public/manifest.webmanifest), [Service Worker](../../public/sw.js), [PWA 가이드](../pwa.md) |

UI는 금융 계산의 권위 있는 원본이 아니다. 서버의 검산·승인·실행 결과를 표시하며, 금액 포맷·사용자 입력 제약·화면 상태와 금융 업무 검증을 구분한다.

## 2. 인증 및 계정 경계

HTTPS 브라우저 인증과 개발용 HTTP 호환 경로를 구분한다. 서버 세션 조회로 로그인 상태를 복원하며 정상 인증 실패(401)와 일시적 통신/서버 실패를 구별한다. 보호 요청은 발급 당시의 API 세션과 현재 세션이 같은지 대조해 늦게 돌아온 401이 새로운 세션을 종료하지 않도록 한다. 로그아웃과 계정 전환 시 이전 고객의 조회 캐시를 정리한다.

근거: [인증 전환 이력](../browser-session.md) · [FE #86](https://github.com/won-payday/frontend/pull/86) · [BE #160](https://github.com/won-payday/backend/pull/160).

## 3. 금융 요청의 상태 전이와 복구

```mermaid
flowchart TD
    A["서버 상태와 입력 확인"] --> B["업무 요청: 요청 시그니처·멱등 키 보존"]
    B --> C{"응답"}
    C -->|"확정"| D["서버 결과 반영"]
    C -->|"처리 중·응답 유실"| E["기존 키 또는 실행 ID로 확인"]
    C -->|"충돌·버전 변경"| F["새 GET 및 재확인"]
    E --> D
    F --> A
```

- useLiveAction은 활성 요청과 중복 시그니처를 제어하고, 요청의 불확실성과 refresh/retry 복구 상태를 구분한다.
- 분석 결과가 준비되지 않은 상태와 실패 상태, 계획의 적용·승인과 거래 실행을 분리한다. 취소·재조회·이탈에서 진행 중 요청을 정리한다.
- 실행 202/PENDING 및 409의 기존 executionId, UNKNOWN은 백엔드 계약에 따라 기존 실행을 조회한다. 무조건 신규 POST로 다시 실행하지 않는다.

[FE #83](https://github.com/won-payday/frontend/pull/83) · [FE #70](https://github.com/won-payday/frontend/pull/70) · [BE 실행 계약](https://github.com/won-payday/backend/blob/develop/docs/api/EXECUTION_IMPLEMENTATION.md).

## 4. 공개 Mock과 서버 연동 모드

| 모드 | 권위 있는 데이터 | 제한 |
| --- | --- | --- |
| 공개 Mock | 사전 구성 합성 프리셋, 탭별 sessionStorage | 실제 API·푸시 금지, 준비된 원금/지출 조건 |
| 일반 서버 모드 | 인증된 백엔드 고객·실제 REST 조회 | 금융 검산과 승인·실행은 서버 책임 |
| 행사 전용 서버 모드 | 행사 접근 정책으로 발급한 합성 DB 계정 | 학생/심사위원 접근·비용·시연 기간의 서버 승인 필요 |

공개 Mock 초기화는 전용 저장 키에 한정하고 일반 세션을 지우지 않는다. 공개 Mock에서 사용자 금융·인증 API로 우회하지 않는다. 서버의 학생 자동 발급 PWA는 main의 별도 발표 코드이며 공개 Mock과 동일하지 않다. [모드 경계](../demo-mode.md) · [시연 미디어 원천](../images/README.md) · [main의 모드 코드](https://github.com/won-payday/frontend/blob/82dcba4025c5d97471ef905b696e1f3ea2385e03/src/app/serviceMode.ts).

## 5. PWA와 실시간 상태

서비스 워커는 고객 정보나 금융 API 응답을 캐시하지 않는다. 네트워크 단절 시 연결 안내를 제공하고 앱 설치와 로그인/알림 권한은 별도로 관리한다. 실제 설치 앱은 브라우저·OS의 저장 경계와 manifest/아이콘 캐시에 따라 달라지므로 실기기 검증이 필요하다.

관리자 SSE는 상태 자체가 아닌 invalidate 신호다. 활성 탭에서 단일 연결을 관리하고 ready 이후 성공한 GET을 기준으로 갱신 상태를 표시한다. coalesce, single-flight/trailing 및 주기 정합 조회로 burst를 처리하며 연결 오류는 조건에 따라 polling으로 복귀한다. 인증·한도·서버 오류의 기존 중단 정책은 보존한다.

[useAdminRealtime](../../src/features/admin/useAdminRealtime.ts) · [전송 모듈](../../src/api/adminRealtime.ts) · [SSE 설계/구현 이력](../admin-realtime-design.md) · [PWA](../pwa.md).

## 6. 검증과 인수 경계

| 수준 | 근거 | 무엇을 검증하는가 |
| --- | --- | --- |
| 단위·컴포넌트 | [테스트 가이드](../testing.md), Vitest/Testing Library | 입력, 상태 전이, 응답 계약, 실패 복구 |
| 브라우저 합성 | [public-demo E2E](../../e2e/public-demo.spec.ts), [live-contract](../../e2e/live-contract.spec.ts), [salary-journey](../../e2e/salary-journey.spec.ts) | 브라우저 사용 흐름과 합성 계약 |
| 원격 CI | [Actions](https://github.com/won-payday/frontend/actions), [#295 특정 CI](https://github.com/won-payday/frontend/actions/runs/48251185153) | 대상 커밋의 lint/test/build/browser smoke |
| 실제 환경 | 서버 이미지, Gateway, 브라우저·OS, 공급자와 승인 자료 | 실제 API/모델/설치·알림·다중 사용자 성능 별도 |

[FE #302](https://github.com/won-payday/frontend/pull/302)의 develop 로딩 UX와 [#328](https://github.com/won-payday/frontend/pull/328)의 main 백포트 범위는 동일하지 않다. [#296](https://github.com/won-payday/frontend/pull/296)·[#318](https://github.com/won-payday/frontend/pull/318)의 발표용 진입 변경도 main에 반영된 이력과 현재 운영 적용을 구분한다. 실서비스·실기기·최종 FE/BE 계약 검증의 성공을 기존 합성 테스트에서 추론하지 않는다.

[트러블슈팅 사례 →](CASE_STUDIES.md)
