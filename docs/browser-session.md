# 브라우저 인증 전환 (Draft 이력)

> 2026-12-12 안내: 아래는 초기 전환 제안입니다. FE #86과 BE #160은 병합되었으며, 현재 인증 경계와 구현 근거는 [기술 설계](engineering/README.md) 및 [BE 브라우저 인증 계약](https://github.com/won-payday/backend/blob/develop/docs/api/BROWSER_SESSION.md)을 먼저 참고합니다. 이전 제안의 미검증 항목을 현재 운영 통과로 간주하지 않습니다.
BE PR #160과 함께 검증한다. API 요청에 X-Payday-Browser: 1을 보내고 Cookie 응답은 JWT를 JS에 보관하지 않는다. 초기 GET /auth/session에서 인증 상태를 복원하고 401은 로그인으로, 통신 실패는 재시도로 처리한다. 명시적 로그아웃은 POST /auth/logout 및 캐시 초기화. PWA #82에서 백그라운드 재인증·푸시 구독 인증을 별도 통합한다. 회원가입 #85의 readLoginData 검증도 Cookie 계약에 맞춰 조정해야 한다. 기존 Bearer 응답은 호환용이며 쿠키 전환 완료 전 머지하지 않는다. 로컬 HTTPS/브라우저/CI 검증 및 테스트 보강 필요.
