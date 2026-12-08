# 우리WON 페이데이 · Frontend

모바일 우선 React + TypeScript + Vite 개발 기반. 실제 금융거래는 실행하지 않습니다.

- Node.js 24, React 19.1.0, Vite 6.4.6, TypeScript 5.8.3
- React Router 7.18.7, TanStack Query 5.80.7, Axios 1.21.1, Recharts 3.11.3
- CSS 디자인 토큰, ESLint 10.16.0, Prettier
- package.json과 package-lock.json을 함께 관리하며 npm ci로 설치한다.

## 실행
```bash
npm ci
npm run dev
npm run lint
npm test
npm run build
```
Node 24 사용. 로컬 주소 http://localhost:5173. Vite는 /api를 localhost:8080으로 프록시한다. DEV 배포는 대표 Gateway가 `/api` 및 `/api/` 하위 요청을 WAS로 전달하고, WEB Nginx는 React 정적 파일과 SPA fallback만 담당한다. WEB에 API 프록시를 중복 구성하지 않는다.
.env.example의 VITE_API_BASE_URL은 공개 경로만 사용하며 비밀값은 넣지 않는다.

### HTTP DEV 인증 (합성 데이터 환경 전용)
기본값은 기존 HTTPS Cookie 인증입니다. Secure 쿠키를 저장할 수 없는 IP 기반 HTTP DEV Gateway에서만 별도 빌드 옵션을 사용합니다.

```bash
docker build --build-arg VITE_ALLOW_HTTP_DEV_AUTH=true -t payday-web-dev .
```

DEV Jenkins 이미지 빌드에만 위 build arg를 추가합니다. PRD 빌드는 기본값 false를 유지합니다. HTTPS·localhost 보안 컨텍스트에서는 옵션과 무관하게 Cookie 인증을 사용합니다. HTTP DEV는 기존 Bearer 계약을 사용하며 탭의 sessionStorage에 토큰을 임시 보관합니다. 새로고침과 주소창 직접 이동 시 서버의 /auth/session 검증을 거쳐 복원하며, 로그아웃·401 시 제거합니다. 브라우저 스크립트에서 접근할 수 있고 탭 복제 시 복사될 수 있으므로 실제 고객 정보나 운영 환경에는 절대 사용하지 않습니다. 로그아웃은 이미 발급된 JWT의 서버 폐기를 보장하지 않습니다. HTTP는 전송 암호화가 없으므로 승인된 격리 시연 환경의 합성 데이터에만 사용하고 실제 고객 정보는 사용하지 않습니다. 가능하면 DEV도 HTTPS 또는 SSH 터널 localhost로 접속합니다.

## 추가 라이브러리
- lucide-react, date-fns, react-hook-form, zod, @hookform/resolvers: 아이콘, 날짜, 폼/입력 검증
- motion, zustand: 필요할 때만 사용 (서버 상태는 TanStack Query)
- Vitest, Testing Library, MSW, Playwright: [테스트 가이드](docs/testing.md)
- Windows 로컬 E2E: 터미널 하나에서 `npm run dev`, 다른 터미널에서 `npm run test:e2e` 실행. CI는 자동으로 서버를 관리한다.

## 구조

프론트엔드는 사용자 화면, 라우팅, 서버 상태 관리 및 API 통신을 담당합니다. 전체 소프트웨어 아키텍처에서 프론트엔드와 백엔드의 책임 및 데이터 흐름을 확인할 수 있습니다.

![우리WON 페이데이 소프트웨어 아키텍처](https://github.com/won-payday/backend/blob/develop/docs/architecture/payday_architecture_vector.svg?raw=true)

> 이미지는 backend 저장소에서 관리하는 MVP 목표 설계입니다. Private 저장소 권한으로 이미지가 표시되지 않는 경우 아래 원본 링크를 이용하세요.

[소프트웨어 아키텍처 원본](https://github.com/won-payday/backend/blob/develop/docs/architecture/payday_architecture_vector.svg) · [draw.io 편집용 원본](https://github.com/won-payday/backend/blob/develop/docs/architecture/payday_architecture_vector.drawio)

- src/app: Router 및 QueryClient
- src/api: 공통 axios client, 응답 타입
- src/components/ui: Button, Card, Money, AmountInput, StatusPanel, AllocationChart
- src/components/layout: 모바일 AppShell
- src/styles: 공통 디자인 토큰
- src/pages: 홈 및 개발용 라우트 자리표시자
- src/features: 도메인 기능 (명세 확정 후 구현)
- src/utils: 표시용 포맷

페이데이 화면은 [공통 UI 규격](docs/payday-ui.md)과 src/styles/payday.css를 기준으로 구현한다. 실제 API는 명세 확정 후 연동한다. 금융 계산은 서버 결과를 표시한다.

## 협업
- 프론트엔드 구현: 박신영·박은비·최낙준. 기능별 작업 범위는 담당 이슈에서 관리한다.
- main(배포) ← develop(통합) ← 작업 브랜치. 작업 PR은 Squash, release는 Merge commit.
- PR 리뷰 1명 이상, 규칙 검사 및 CI 성공 확인 후 merge. 화면 변경은 캡처 첨부.
- [팀 컨벤션 (GitHub, 조직 PR #4 병합 후)](https://github.com/won-payday/.github/blob/main/CONTRIBUTING.md) · [backend](https://github.com/won-payday/backend) · [infra](https://github.com/won-payday/infra)

## 의존성 및 검증
- 의존성 변경 시 Node 24에서 npm install 후 package.json과 package-lock.json을 함께 커밋한다. npm audit 결과를 검토한다.
- 로컬 브라우저 및 CI 검증, API/인증 계약 확정, 배포 설정은 인프라 담당과 협의.

## 배포 연동 (DEV)
- GitHub Actions: Node 24, npm ci, lint, 단위/컴포넌트 테스트, build, Chromium E2E.
- Jenkins: 관리자 관리 일반 Pipeline에서 develop Checkout → Docker 이미지 빌드 → Docker Hub SHA 태그 Push → digest 기반 WEB 배포. Webhook 자동 실행은 별도 검증 후 적용한다.
- VITE_API_BASE_URL=/api/v1은 동일 출처 공개 경로이며 실제 비밀값을 포함하지 않는다.
- DEV 검증: Gateway에서 SPA 경로 새로고침, 정적 자산, /api/v1 실제 요청 및 응답 유형 확인. WEB 직접 접근 시 /api 요청이 404인 것은 의도된 동작이다.
- 배포 설정 기준: [FE PR #19](https://github.com/won-payday/frontend/pull/19), [infra #8](https://github.com/won-payday/infra/issues/8). 해당 PR의 병합 및 실제 DEV 배포 상태는 별도로 확인한다.
