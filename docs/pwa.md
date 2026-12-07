# PWA 설치 및 검증

- 기존 웹 서비스와 같은 출처에서 실행. 시작 경로 /, 로그인 및 라우팅 유지.
- 새 라이브러리 없음. 기존 favicon의 W 디자인을 설치 아이콘으로 사용.
- 서비스 워커는 production 빌드의 최상위 문서에서만 등록. API 요청과 고객 정보는 캐시하지 않음. 네트워크 단절 시 안내만 표시.
- 푸시 알림, 백그라운드 급여 감지, 자동 권한 요청은 이번 범위 제외.

## 확인 방법

Node 24에서 `npm ci`, `npm run build`, `npm run preview -- --host 127.0.0.1` 후 http://localhost:4173 접속. preview는 기존 개발 서버와 API 프록시 설정이 같다고 가정하지 않는다. 실제 로그인은 HTTPS DEV에서 검증한다.

- Chrome DevTools Application > Manifest / Service Workers에서 등록, 아이콘 및 scope 확인.
- Chrome Android: HTTPS DEV 접속 후 메뉴의 앱 설치 또는 홈 화면 추가. iPhone Safari: 공유 > 홈 화면에 추가.
- 설치된 아이콘에서 실행해 기존 로그인/홈/페이데이 경로를 확인.
- 네트워크 단절 후 새 페이지 이동 시 연결 안내, 네트워크 복구 후 정상 재진입.
- Cache Storage에 고객 정보나 API 응답이 생성되지 않는지 확인.
- 배포 후 /manifest.webmanifest, /sw.js, /icons/pwa-192.png, /icons/pwa-512.png가 실제 파일로 반환되는지 확인. /api 경로는 기존 Gateway 계약 유지.
- HTTPS 및 실제 기기에서 설치/실행/업데이트 검증 후 머지 및 배포 승인.

급여 푸시의 권한·구독·VAPID·고객별 발송·구독 해제는 백엔드와 별도 계약 필요.
