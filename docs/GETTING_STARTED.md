# Frontend 로컬 실행 및 배포 연동 가이드

[← Frontend README](../README.md) · [테스트 가이드](testing.md) · [백엔드](https://github.com/won-payday/backend)

## 시작 전 확인

- Git, Node.js 24.x, npm을 설치합니다. `package.json`의 Node 범위는 24 이상 25 미만입니다.
- 공개 저장소를 복제하고 기본 개발 브랜치에서 실행합니다. 기존 작업 파일은 먼저 보존합니다.

```bash
git clone https://github.com/won-payday/frontend.git
cd frontend
git switch develop
node --version
npm --version
```

공개 Mock은 합성 데이터와 사전 구성 응답을 사용하므로 백엔드 없이 브라우저에서 체험할 수 있습니다. 서버 연동 모드는 별도로 로컬 백엔드와 PostgreSQL, 시연용 데이터 및 인증 준비가 필요합니다. [백엔드 실행 안내](https://github.com/won-payday/backend#readme) 및 [공개 Mock 시나리오](public-demo-flow.md)를 참고합니다.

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
- Vitest, Testing Library, MSW, Playwright: [테스트 가이드](testing.md)
- Windows 로컬 E2E: 터미널 하나에서 `npm run dev`, 다른 터미널에서 `npm run test:e2e` 실행. CI는 자동으로 서버를 관리한다.

### 로컬 접속과 실행 모드

| 경로 | 용도 |
| :--- | :--- |
| [http://localhost:5173/](http://localhost:5173/) | 서버 연동 서비스 진입 (별도 로컬 API·인증 필요) |
| [http://localhost:5173/demo/payday/intro](http://localhost:5173/demo/payday/intro) | 백엔드 호출 없는 공개 Mock 체험 |

`npm run dev`는 개발 서버를 실행합니다. Vite의 기본 포트는 5173이며 이미 사용 중이면 strictPort 설정에 따라 기동에 실패할 수 있습니다. 기존 프로세스가 무엇인지 먼저 확인하고 다른 작업을 임의로 종료하지 않습니다. `npm run build`는 TypeScript 검사와 Vite 프로덕션 빌드를 수행합니다.

### 브라우저 테스트

```bash
npm run test:e2e:install
npm run test:e2e
```

Windows에서는 위의 별도 개발 서버 실행 절차를 따릅니다. 테스트 전용 MSW·Playwright 응답 및 공개 Mock과 실제 서버 응답을 구분합니다. 실기기 PWA 검증 절차는 [PWA 문서](pwa.md)를 확인합니다.

## 환경 설정 및 의존성

- 브라우저 설정은 공개 가능한 `VITE_*` 값만 사용합니다. 실제 고객 데이터, API 키, 관리자 자격 증명을 프론트엔드 빌드에 포함하지 않습니다.
- 기존 `package-lock.json`을 사용해 `npm ci`로 설치합니다. 승인된 의존성 변경 때에만 Node 24 환경에서 lockfile을 갱신하고 함께 커밋하며 npm audit 결과를 검토합니다.
- 로그인 실패, 401, API 오류는 백엔드 기동 여부·동일 출처 요청·실제 API 계약을 함께 확인합니다. 비밀값이나 개인정보를 로그에 출력하지 않습니다.
- 공개 Mock에서 실제 인증·금융 API 호출을 시도하지 않습니다. 일반 세션의 저장 정보를 임의 삭제하지 않습니다.

## 배포 연동 (DEV)
- GitHub Actions: Node 24, npm ci, lint, 단위/컴포넌트 테스트, build, Chromium E2E.
- Jenkins: 관리자 관리 일반 Pipeline에서 develop Checkout → Docker 이미지 빌드 → Docker Hub SHA 태그 Push → digest 기반 WEB 배포. Webhook 자동 실행은 별도 검증 후 적용한다.
- VITE_API_BASE_URL=/api/v1은 동일 출처 공개 경로이며 실제 비밀값을 포함하지 않는다.
- DEV 검증: Gateway에서 SPA 경로 새로고침, 정적 자산, /api/v1 실제 요청 및 응답 유형 확인. WEB 직접 접근 시 /api 요청이 404인 것은 의도된 동작이다.
- 배포 설정 기준: [FE PR #19](https://github.com/won-payday/frontend/pull/19), [infra #8](https://github.com/won-payday/infra/issues/8). 해당 PR의 병합 및 실제 DEV 배포 상태는 별도로 확인한다.

> 배포 흐름은 설계·개발 문서이며, 현재 실제 배포 상태와 동일하다고 간주하지 않습니다. main의 행사 전용 시연 코드 및 운영 설정은 별도 승인·검증 대상입니다.
