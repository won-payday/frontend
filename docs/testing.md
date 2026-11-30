# 프론트엔드 테스트

- npm test: Vitest + Testing Library + MSW 단위/컴포넌트/API 계약 예제
- npm run test:watch: 개발 중 반복 실행
- npm run test:coverage: 커버리지 (coverage/)
- npm run test:e2e:install: Chromium 설치 (최초 1회)
- npm run test:e2e: 브라우저 화면 이동 검증

MSW는 테스트에서만 활성화한다. 가상 /__test__/sample은 실제 API 명세가 아니다. 고객 데이터나 실제 API 키를 사용하지 않는다. 실제 화면 및 API 확정 후 테스트를 보강한다.
