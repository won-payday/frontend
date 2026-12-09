# 프론트엔드 테스트

- npm test: Vitest + Testing Library + MSW 단위/컴포넌트/API 계약 예제
- npm run test:watch: 개발 중 반복 실행
- npm run test:coverage: 커버리지 (coverage/)
- npm run test:e2e:install: Chromium 설치 (최초 1회)
- npm run test:e2e: 브라우저 화면 이동 검증

MSW는 테스트에서만 활성화한다. 가상 /__test__/sample은 실제 API 명세가 아니다. 고객 데이터나 실제 API 키를 사용하지 않는다. 실제 화면 및 API 확정 후 테스트를 보강한다.

## Windows 로컬 E2E 실행

Windows에서는 Playwright의 개발 서버 종료 과정이 멈출 수 있으므로 서버를 별도로 실행한다.

1. 터미널 A: `npm run dev` (테스트 종료까지 유지)
2. 터미널 B: `npm run test:e2e`
3. 테스트 종료 후 터미널 A에서 Ctrl+C로 서버를 종료한다.

서버가 켜져 있지 않으면 먼저 실행해야 한다. GitHub Actions(CI)에서는 Playwright가 서버를 자동으로 시작하고 종료한다. Windows 외 로컬 환경에서는 기존 서버 재사용 또는 자동 실행을 지원한다.
