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
Node 24 사용. 로컬 주소 http://localhost:5173. Vite는 /api를 localhost:8080으로 프록시한다. 배포 환경은 Nginx에서 SPA fallback 및 /api 프록시를 설정한다.
.env.example의 VITE_API_BASE_URL은 공개 경로만 사용하며 비밀값은 넣지 않는다.

## 추가 라이브러리
- lucide-react, date-fns, react-hook-form, zod, @hookform/resolvers: 아이콘, 날짜, 폼/입력 검증
- motion, zustand: 필요할 때만 사용 (서버 상태는 TanStack Query)
- Vitest, Testing Library, MSW, Playwright: [테스트 가이드](docs/testing.md)
- Windows 로컬 E2E: 터미널 하나에서 `npm run dev`, 다른 터미널에서 `npm run test:e2e` 실행. CI는 자동으로 서버를 관리한다.

## 구조
- src/app: Router 및 QueryClient
- src/api: 공통 axios client, 응답 타입
- src/components/ui: Button, Card, Money, AmountInput, StatusPanel, AllocationChart
- src/components/layout: 모바일 AppShell
- src/styles: 공통 디자인 토큰
- src/pages: 홈 및 개발용 라우트 자리표시자
- src/features: 도메인 기능 (명세 확정 후 구현)
- src/utils: 표시용 포맷

UI 컬러는 잠정 기본값이며 은비님의 디자인 설계에 맞춰 수정한다. 실제 API는 명세 확정 후 연동한다. 금융 계산은 서버 결과를 표시한다.

## 협업
- 프론트엔드 구현: 이채원, UI/UX 설계: 박은비(업무 분담 제안), 기획: 최낙준, 배포: 성루비
- main(배포) ← develop(통합) ← 작업 브랜치. 작업 PR은 Squash, release는 Merge commit.
- PR 리뷰 1명 이상, 규칙 검사 및 CI 성공 확인 후 merge. 화면 변경은 캡처 첨부.
- [팀 컨벤션](https://app.notion.com/p/4213c9cbb5a480ecaf7df88391ea5bf6) · [backend](https://github.com/won-payday/backend) · [infra](https://github.com/won-payday/infra)

## 의존성 및 검증
- 의존성 변경 시 Node 24에서 npm install 후 package.json과 package-lock.json을 함께 커밋한다. npm audit 결과를 검토한다.
- 로컬 브라우저 및 CI 검증, API/인증 계약 확정, 배포 설정은 인프라 담당과 협의.
