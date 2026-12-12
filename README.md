<div align="center">

<img src="public/brand/wordmark-horizontal.svg" alt="우리WON 페이데이" width="240" />

# PAYDAY · Frontend

**월급날, 세 친구와 함께.**

2030 직장인을 위한 모바일 우선 AI 월급 배분 서비스

`React 19` · `TypeScript` · `Vite` · `TanStack Query` · `PWA`

[공개 Mock 체험](https://payday-intro.vercel.app/demo/payday/intro) · [서비스 주소](https://wonpayday.site/) · [프로젝트 소개](https://github.com/won-payday) · [Backend](https://github.com/won-payday/backend)

우리WON 청년 IT 아카데미 · B반 2팀 WLP · 2026 최종 프로젝트

</div>

> 교육용 금융 서비스 프로토타입입니다. 합성 금융 데이터와 모의 거래를 사용하며 실제 금융 거래를 실행하지 않습니다. 공개 Mock은 사전 구성 응답을 사용하는 별도 체험 경로입니다. 외부 서비스의 현재 운영 가능 여부는 별도 확인이 필요합니다.

## Try PAYDAY · 직접 체험하기

| [공개 Mock 체험](https://payday-intro.vercel.app/demo/payday/intro) | [서버 연동 서비스](https://wonpayday.site/) |
| :--- | :--- |
| 별도 가입 없이 미리 구성한 월급 배분 시나리오를 체험 | 백엔드 인증·합성 고객 DB·REST API를 사용하는 경로 |
| 세 친구의 배분안 비교, 선택·수정·모의 실행 화면 | 모델 승인 및 운영 설정에 따라 실제 AI 호출 가능 |
| 브라우저 Mock이며 실제 금융 API·푸시를 호출하지 않음 | 현재 가용 여부와 체험 계정 지원은 별도 확인 필요 |

처음 방문하는 분은 **공개 Mock**에서 화면을 먼저 경험할 수 있습니다. [로컬 실행 가이드](docs/GETTING_STARTED.md)에는 백엔드 없이 체험하는 방법과 서버 연동 조건을 각각 안내합니다.

### Engineering highlights · 기술 검증 사례

| 문제 | 구현 및 확인 범위 |
| :--- | :--- |
| 공개 체험이 실서비스 API와 섞일 위험 | 모드 가드·adapter·탭별 상태 분리. [#183](https://github.com/won-payday/frontend/pull/183)의 E2E에는 실제 API 전송 0건 검사와 사전 산출 변형 161개 대조 기록이 있습니다. |
| 금융 요청 응답 유실·중복 실행 위험 | 같은 요청의 멱등성 키를 유지하고 기존 실행 결과를 재조회. [#70](https://github.com/won-payday/frontend/pull/70)의 당시 보고는 단위·컴포넌트 114건, Chromium E2E 16건 성공(합성 응답 조건)입니다. |
| 계정 전환과 실시간 갱신의 정합성 | 인증 세션 분리, QueryClient 정리, SSE 갱신 신호와 GET 재조회·polling 복구. [#86](https://github.com/won-payday/frontend/pull/86) · [#295](https://github.com/won-payday/frontend/pull/295) |

위 수치는 특정 PR의 기록이며 최신 전체 테스트 건수나 실제 운영 성능을 의미하지 않습니다. [기술 설계](docs/engineering/README.md) · [트러블슈팅 6개 사례](docs/engineering/CASE_STUDIES.md)

## 01. Service experience

이번 월급에서 생활비와 필수 납부액을 먼저 확보하고, 남은 금액을 어떻게 배분할지 세 친구의 전략을 비교하여 선택하는 서비스입니다.

<div align="center">
<table>
  <tr>
    <td align="center" width="33%"><img src="src/assets/characters/pudding.svg" width="100" alt="푸딩" /><br/><b>푸딩 · 안전</b><br/>생활 안정 우선</td>
    <td align="center" width="33%"><img src="src/assets/characters/wibee.svg" width="100" alt="위비" /><br/><b>위비 · 균형</b><br/>생활과 자산 형성의 균형</td>
    <td align="center" width="33%"><img src="src/assets/characters/dooji.svg" width="100" alt="두지" /><br/><b>두지 · 성장</b><br/>장기적인 성장 기회</td>
  </tr>
</table>
</div>

### 실제 서비스 시연

![발표 영상에서 발췌한 자산 조회, 월급 확인, AI 배분안 비교, 모의 실행 및 대시보드](docs/images/service-journey.jpg)

<div align="center">
  <img src="docs/images/service-demo.gif" width="294" alt="발표 영상 발췌 10초 시연 GIF" />
</div>

> 최종 발표 자료의 시연 영상 발췌입니다. 가상의 금융 데이터와 모의 거래 화면이며, 현재 배포 화면 및 실모델 검증 증빙으로 해석하지 않습니다. [정지 이미지 원본](docs/images/service-journey.jpg) · [GIF 원본](docs/images/service-demo.gif)

### 사용자 여정

![서비스 사용자 여정 — 연결, 설정, 월급 확인, 배분안 비교, 승인·실행, 대시보드](docs/images/payday-service-journey.svg)

[공개 Mock에서 화면 체험](https://payday-intro.vercel.app/demo/payday/intro)

<details>
<summary>사용자 여정 · Mermaid 원본 보기</summary>

```mermaid
flowchart TD
    A["서비스 소개 · 로그인"] --> B["금융정보 동의 · 기관 연결"]
    B --> C["자산 조회 · 급여 및 정기지출 설정"]
    C --> D["월급 입금 확인 · 배분 원금 선택"]
    D --> E["공통 분석 · 질문"]
    E --> F["세 친구의 회의 · 배분안 비교"]
    F --> G["배분안 선택 · 수정 · 적용"]
    G --> H["고객 승인 · 항목별 모의 실행"]
    H --> I["대시보드 · 금융 캘린더 · 배분 이력"]
```

</details>

| 주요 화면 | 사용자 경험 | 대표 구현 |
| :--- | :--- | :--- |
| 서비스 진입 | 은행 홈·메뉴에서 페이데이 진입, 서비스 소개 | [PaydayIntroPage](src/features/payday/PaydayIntroPage.tsx), [BankHomePage](src/features/home/BankHomePage.tsx) |
| 금융정보 동의 | 동의 목록 및 상세, 기관별 연결 진행 상태 | [ConsentFlow](src/features/payday/ConsentFlow.tsx), [InstitutionConnectPage](src/features/payday/connect/InstitutionConnectPage.tsx) |
| 자산·최초 설정 | 보유 자산 확인, 급여 및 정기지출 설정 | [AssetOverviewPage](src/features/onboarding/AssetOverviewPage.tsx), [PayrollSetupPage](src/features/onboarding/PayrollSetupPage.tsx) |
| 월급 배분 | 입금 확인 및 선택 가능한 원금 입력 | [LiveSalaryPage](src/features/salary/LiveSalaryPage.tsx), [SalaryEntry](src/features/salary/SalaryEntry.tsx) |
| AI 분석·회의 | 분석 질문, 세 친구의 발표와 요청형 의견 비교 | [FriendsMeeting](src/features/meeting/FriendsMeeting.tsx), [LiveFlow](src/features/allocation/LiveFlow.tsx) |
| 배분 계획 및 실행 | 배분안 선택·수정, 승인, 일정 및 모의 실행 결과 | [PlanReview](src/features/plan/PlanReview.tsx), [LiveExecutionPage](src/features/execution/LiveExecutionPage.tsx) |
| 금융 관리 | 생활비, 미실행 항목, 금융 캘린더 및 이력 | [DashboardPage](src/features/dashboard/DashboardPage.tsx) |

금융 계산과 AI 호출은 백엔드가 담당하고 프론트엔드는 서버의 검증된 값과 상태를 표시합니다.

## 02. Engineering highlights

### 1) 모바일 우선 디자인과 공통 UI

- 모바일 360~430px를 기준으로 화면을 구성하고, PC 시연은 별도 휴대폰 프레임으로 제공.
- `AppShell`과 `PaydayShell`로 은행 화면과 페이데이 흐름의 공통 레이아웃·내비게이션 관리.
- 디자인 토큰, 공통 로고, 캐릭터별 색상, 금융 차트, 하단 시트 및 버튼을 일관되게 구성.
- 작은 화면, 안전 영역, 키보드·포커스, 금액 입력 서식, 로딩·빈 상태·오류를 고려한 UI.

[공통 UI 규격](docs/payday-ui.md) · [브랜드 가이드](docs/payday-brand.md) · [PaydayShell](src/components/layout/PaydayShell.tsx) · [DesktopPresentation](src/components/layout/DesktopPresentation.tsx)

### 2) API 연동과 서버 상태 관리

```mermaid
flowchart LR
    UI["React 화면"] --> H["도메인 훅 · 상태 전환"]
    H --> Q["TanStack Query"]
    H --> A["API 모듈"]
    Q --> A
    A --> M{"실행 모드"}
    M -->|"서버 연동"| B["Axios · Spring Boot REST API"]
    M -->|"공개 Mock"| D["브라우저 Mock 서비스"]
    B --> R["서버 검증값 · 응답 상태"]
    D --> R
    R --> UI
```

- **API 경계:** 공통 응답 형식 `{ success, data, error }`와 Axios 전송 계층을 사용하며 API 호출을 `src/api/`에 모읍니다.
- **인증·계정 격리:** HTTPS Cookie 인증, 세션 복원, 만료·로그아웃 및 계정 변경에 따른 QueryClient 정리를 지원합니다. 개발용 HTTP Bearer 인증은 승인된 합성 데이터 환경에서만 사용합니다.
- **요청 실패 복구:** 실행 중 요청 취소, 중복 제출 방지, 결과가 불확실한 요청의 멱등성 키 재사용, 충돌 시 서버 상태 재조회 등으로 금융 처리 흐름을 보호합니다.
- **금융 표시:** 사용자 입력·금액 포맷과 서버 금융 계산을 구분합니다. 서버의 검산·승인 결과 없이 금융 실행을 확정하지 않습니다.

[API client](src/api/client.ts) · [인증 모듈](src/api/auth.ts) · [App 상태 관리](src/app/App.tsx) · [요청 복구 훅](src/features/allocation/useLiveAction.tsx)

### 3) 공개 Mock과 서버 연동 체험의 분리

| 모드 | 데이터 및 인증 | AI 및 실행 |
| :--- | :--- | :--- |
| 공개 Mock | 브라우저 합성 데이터, 무등록 체험, 탭별 상태 | 사전 구성 응답·정적 검산 프리셋, 실제 API 및 푸시 호출 차단 |
| 서버 연동 | 백엔드 인증, 고객별 합성 DB 및 실제 REST 호출 | 서버의 금융 계산·검증·모의 실행, 승인된 설정에서만 실제 모델 사용 |
| 행사 전용 | 시연용 계정 및 접근 제어 | 행사 설정에 따라 서버에서 제어. 발표용 main과 develop의 코드 차이 존재 |

[공개 Mock 체험](https://payday-intro.vercel.app/demo/payday/intro)은 12/10 고정 합성 시나리오를 바탕으로 기본 선택 원금 205만·300만·310만원 및 제한된 생활비 정기지출 편집을 지원합니다. 임의의 실제 금융 데이터를 넣어 계산하는 서비스가 아닙니다.

모드별 API 호출 경계와 저장 상태, 초기화 범위를 분리하고 공개 Mock에서 일반 세션의 인증·금융 API로 우회하지 않도록 설계했습니다. [모드 분기](src/app/serviceMode.ts) · [Mock adapter](src/features/demo/demoAdapter.ts) · [공개 체험 시나리오](docs/public-demo-flow.md).

### 4) PWA와 급여 알림

<div align="center">
<img src="public/brand/app-icon-192.png" width="80" alt="PAYDAY 앱 설치 아이콘" />
</div>

- 웹 앱 manifest와 설치 아이콘을 제공하며 모바일 홈 화면에서 실행할 수 있도록 구성.
- 서비스 워커에서 금융 API 응답과 고객 정보를 캐시하지 않고 네트워크 오류 안내를 제공.
- 일반 서비스의 급여 알림은 고객 동의, 서버 활성화, 기기 권한 및 구독 상태를 구분. 공개 Mock에는 실제 푸시를 발송하지 않음.
- 급여 이벤트에 따라 대시보드 상태를 갱신. 실제 iOS·Android 설치와 알림 수신 여부는 배포 환경에서 별도로 검증.

[설치 및 검증 가이드](docs/pwa.md) · [Manifest](public/manifest.webmanifest) · [Service Worker](public/sw.js) · [PushNotifications](src/pwa/PushNotifications.tsx)

### 5) 관리자 화면의 실시간 데이터 갱신

관리자 화면은 별도 인증 및 승인된 운영 설정으로 이용하는 기능입니다. SSE는 갱신 신호를 전달하고, 고객 목록과 실제 상태는 서버 조회 결과를 사용합니다. 연결이 끊기거나 비활성 상태라면 기존 안전한 polling 및 재조회 흐름을 유지합니다. 공개 README에는 행사 전용 접속 주소나 운영자 인증 정보를 게시하지 않습니다.

[관리자 UI](src/features/admin/AdminConsoleLive.tsx) · [실시간 갱신 훅](src/features/admin/useAdminRealtime.ts) · [이벤트 전송 모듈](src/api/adminRealtime.ts) · [구현 PR #295](https://github.com/won-payday/frontend/pull/295)

## 03. Tech stack

| 영역 | 기술 |
| :--- | :--- |
| Runtime | Node.js 24.x |
| UI | React 19.1.0 · TypeScript 5.8.3 |
| Build | Vite 6.4.6 |
| Routing | React Router 7.18.7 |
| Server state & HTTP | TanStack Query 5.80.7 · Axios 1.21.1 |
| Visualization & UI | Recharts 3.11.3 · CSS 디자인 토큰 · Lucide |
| Quality | ESLint · Prettier · Vitest · Testing Library · MSW · Playwright |
| Deployment | Docker · Nginx · GitHub Actions · Jenkins |

버전 및 의존성 출처: [package.json](package.json), [package-lock.json](package-lock.json).

## 04. Project structure

```text
frontend/
├── public/                     # manifest · 서비스 워커 · 브랜드 에셋
├── src/
│   ├── app/                    # Router · QueryClient · 인증 · 실행 모드
│   ├── api/                    # 공통 HTTP client 및 도메인 API
│   ├── assets/                 # 캐릭터 및 UI 에셋
│   ├── components/             # 공통 UI · 레이아웃 · 브랜드
│   ├── features/
│   │   ├── auth/ · home/ · menu/
│   │   ├── payday/ · onboarding/
│   │   ├── salary/ · analysis/ · meeting/
│   │   ├── allocation/ · plan/ · execution/
│   │   └── dashboard/ · demo/ · admin/
│   ├── hooks/ · constants/ · utils/
│   ├── pages/                  # 공통 페이지 및 개발용 화면
│   ├── pwa/                    # 설치 · 푸시 · 서비스 워커 등록
│   ├── styles/                 # 디자인 토큰 및 스타일
│   └── test/                   # 테스트 기반 설정
├── e2e/                        # Playwright 브라우저 테스트
├── docs/                       # UI · Mock · PWA · 테스트 문서
└── .github/workflows/           # PR 검사 및 CI
```

[소프트웨어 아키텍처 초기 설계 SVG](https://github.com/won-payday/backend/blob/develop/docs/architecture/payday_architecture_vector.svg) · [draw.io 원본](https://github.com/won-payday/backend/blob/develop/docs/architecture/payday_architecture_vector.drawio) · [인프라 저장소](https://github.com/won-payday/infra)

## 05. Getting started

Node.js 24.x를 사용합니다.

```bash
git clone https://github.com/won-payday/frontend.git
cd frontend
git switch develop
npm ci
npm run dev
```

| 로컬 경로 | 용도 |
| :--- | :--- |
| [localhost:5173/demo/payday/intro](http://localhost:5173/demo/payday/intro) | 공개 Mock 체험 (백엔드 불필요) |
| [localhost:5173](http://localhost:5173/) | 서버 연동 화면 (백엔드와 인증·합성 DB 준비 필요) |

Vite 개발 서버는 `/api`를 `localhost:8080`으로 프록시합니다. 배포 환경에서는 동일 출처 Gateway가 API를 전달하고 WEB Nginx는 정적 파일과 SPA fallback을 담당합니다. 프론트엔드에 비밀값을 포함하지 않습니다.

**[상세 실행·인증·배포 연동 가이드](docs/GETTING_STARTED.md)** · [Backend](https://github.com/won-payday/backend#readme)

## 06. Testing & CI

```bash
npm run lint
npm test
npm run build
npm run test:e2e:install
npm run test:e2e
```

| 검증 | 범위 |
| :--- | :--- |
| Vitest · Testing Library | 컴포넌트, 입력·상태·사용자 동작 |
| MSW · API 테스트 | 응답 계약·오류 및 인증·세션 처리 |
| Playwright | 화면 이동, 급여 배분, 공개 Mock, 서버 계약 모의 검증, 반응형 및 브랜드 회귀 |
| GitHub Actions | Node 24 환경의 의존성 설치, lint, test, build, Chromium E2E |

[테스트 가이드](docs/testing.md) · [공개 Mock E2E](e2e/public-demo.spec.ts) · [급여 흐름 E2E](e2e/salary-journey.spec.ts) · [서버 계약 E2E](e2e/live-contract.spec.ts) · [Actions 실행 기록](https://github.com/won-payday/frontend/actions)

Windows E2E는 개발 서버를 별도 터미널에서 실행합니다. E2E의 계약 fixture 및 Mock 응답 성공을 실제 백엔드·실모델·실기기 검증 성공으로 해석하지 않습니다.

## 07. Documentation & branch status

**[기술 설계 및 구현 근거](docs/engineering/README.md) · [트러블슈팅 사례](docs/engineering/CASE_STUDIES.md)**

| 문서 | 내용 |
| :--- | :--- |
| [실행 가이드](docs/GETTING_STARTED.md) | 로컬 실행, 인증, 의존성, 배포 연동 |
| [UI 규격](docs/payday-ui.md) · [브랜드](docs/payday-brand.md) | 공통 레이아웃·디자인 및 에셋 |
| [모드 경계](docs/demo-mode.md) · [공개 체험](docs/public-demo-flow.md) | 합성 시나리오 및 제한 |
| [인증 설계 이력](docs/browser-session.md) | 브라우저 인증 설계, 실제 구현은 API 모듈 참고 |
| [PWA](docs/pwa.md) · [테스트](docs/testing.md) | 설치·알림, 테스트 방법 |
| [관리자 화면](docs/admin-console.md) · [SSE 설계 이력](docs/admin-realtime-design.md) | 운영 보조 기능 및 실시간 갱신 설계 |
| [Backend API 명세](https://github.com/won-payday/backend/blob/develop/docs/api/README.md) | 서버 계약 및 연동 기준 |

**2026-12-12 브랜치 확인 기준**

- `develop`은 기본 개발 브랜치, `main`은 시연·배포 기준입니다. 기존 기술 문서의 Draft·과거 상태는 해당 작성 시점의 기록이며 실제 구현은 소스와 병합 이력으로 확인합니다.
- 발표용 main에는 서버 기반 학생·심사위원 전용 진입, 별도 설치 모드 및 iOS 설치 안내 등 추가 시연 코드가 있습니다. develop의 공개 Mock과 동일한 기능으로 간주하지 않습니다. [main의 모드 분기](https://github.com/won-payday/frontend/blob/main/src/app/serviceMode.ts) · [학생 가입 변경 이력](https://github.com/won-payday/frontend/blob/main/docs/student-signup.md)
- 화면 로딩 UX도 [#302 develop 변경](https://github.com/won-payday/frontend/pull/302)과 [#328 main 변경](https://github.com/won-payday/frontend/pull/328)의 범위가 다릅니다. 실제 배포 이미지 및 운영 가능 상태는 별도로 확인합니다.

## 08. Collaboration

| 기여 영역 | 주요 담당 |
| :--- | :--- |
| 서비스 기획, 핵심 월급 배분·AI 회의·계획 및 실행 UI, 통합·API 연동 | [최낙준](https://github.com/nakknock2) |
| UI/UX 디자인, 금융기관 연결·자산·최초 설정·대시보드·회원가입 | [박은비](https://github.com/eunbii0) |
| 초기 로그인·은행 홈·메뉴·동의 UI, 입력 사용성 개선 | [박신영](https://github.com/psy0314) |
| 초기 개발 기반, 공개 Mock, 관리자·시연 기능 및 API 계약 | [이채원](https://github.com/cheiwonlee) |
| API·인증 통합, 서비스 안정화, 디자인 보완, PWA 및 배포 | [성루비](https://github.com/quipu1) |

실제 기획·구현 과정에서 담당 범위를 조정하며 협업했습니다. [조직 프로필](https://github.com/won-payday)에서 전체 역할을 확인할 수 있습니다.

Issue → 작업 브랜치 → 구현 및 검증 → PR → CI·팀 리뷰 → 승인 후 병합 순서를 따릅니다. 화면 변경은 캡처를 첨부하며 내부 자료 공유 링크·실제 고객 정보·인증 정보를 공개 저장소에 기록하지 않습니다.

[팀 컨벤션](https://github.com/won-payday/.github/blob/main/CONTRIBUTING.md) · [AGENTS.md](AGENTS.md)

---

<div align="center">

[Team WLP · PAYDAY](https://github.com/won-payday) · [Backend](https://github.com/won-payday/backend) · [Infrastructure](https://github.com/won-payday/infra)

</div>
