# PWA 설치 및 검증

- 기존 웹 서비스와 같은 출처에서 실행. 시작 경로 /, 로그인 및 라우팅 유지.
- 새 라이브러리 없음. 신규 WON PAYDAY 브랜드 시안 기반 PNG를 설치 아이콘으로 사용한다. 일반/학생/심사위원의 아이콘 이미지는 동일하되 기존 manifest ID·시작 주소·scope와 표시 이름은 유지한다. Android maskable 전용 PNG는 별도로 사용한다.
- 서비스 워커는 production 빌드의 최상위 문서에서만 등록. API 요청과 고객 정보는 캐시하지 않음. 네트워크 단절 시 안내만 표시.
- 급여 알림: 활성 앱은 5초 heartbeat로 알림을 받고 대시보드 캐시를 무효화한다. 금융 대시보드는 별도 4초 폴링을 하지 않는다(FE #78 연동).
- 내부 급여 토스트와 배너는 대시보드에서만 표시한다. 다른 화면에서는 이동이나 UI 표시 없이 알림을 보류하고, 대시보드에서 실제 표시한 뒤 ACK한다.
- 비활성 기기는 별도 시스템 푸시 구독 및 서버 활성화 조건에 따라 OS 알림을 받는다. 알림 클릭은 인증된 서비스 진입으로 연결한다. 자동 권한 요청 없음.

## 확인 방법

Node 24에서 `npm ci`, `npm run build`, `npm run preview -- --host 127.0.0.1` 후 http://localhost:4173 접속. preview는 기존 개발 서버와 API 프록시 설정이 같다고 가정하지 않는다. 실제 로그인은 HTTPS DEV에서 검증한다.

- Chrome DevTools Application > Manifest / Service Workers에서 등록, 아이콘 및 scope 확인.
- Chrome Android: HTTPS DEV 접속 후 메뉴의 앱 설치 또는 홈 화면 추가. iPhone Safari: 공유 > 홈 화면에 추가.
- 설치된 아이콘에서 실행해 기존 로그인/홈/페이데이 경로를 확인.
- 네트워크 단절 후 새 페이지 이동 시 연결 안내, 네트워크 복구 후 정상 재진입.
- Cache Storage에 고객 정보나 API 응답이 생성되지 않는지 확인.
- 배포 후 /manifest.webmanifest, /sw.js, /brand/app-icon-192.png, /brand/app-icon-512.png, /brand/app-icon-maskable-512.png, /brand/apple-touch-icon.png, /brand/favicon.png가 실제 파일로 반환되는지 확인. /api 경로는 기존 Gateway 계약 유지.
- HTTPS 및 실제 기기에서 설치/실행/업데이트 검증 후 머지 및 배포 승인.

급여 푸시 계약: BE #154/#159. 서버 기능 OFF이면 heartbeat 및 시스템 푸시가 시작되지 않으며 대시보드 진입/복귀 시 조회로 급여를 확인한다. 외부 기기 푸시 해제는 서비스 급여 알림 동의와 별개다. 실제 HTTPS 기기 수신과 계정 전환은 검증 필요.


## 발표 모드 분리 (#148)

- 일반 설치는 기존 manifest 및 / 시작 경로를 유지한다. /demo 및 /judge 진입은 별도 manifest ID와 시작 주소를 사용한다. 실제 설치 및 업데이트는 HTTPS PC/Android/iOS에서 추가 확인해야 한다.
- 학생 체험에는 실제 알림 구독이나 heartbeat를 시작하지 않는다. 기존 실제 세션의 OS 알림은 남을 수 있으나 알림 클릭으로 /demo 또는 /judge 창을 실제 서비스로 바꾸지 않는다.
- 기존 서비스 워커의 네트워크 우선 및 no-store 정책을 유지한다. 오프라인 안내는 해당 모드로 복귀하며 인증 토큰을 포함하지 않는다.

- 모드별 manifest의 ID, scope, start_url은 /demo/ 및 /judge/로 일치시킨다. 슬래시 없는 공개 진입 주소는 문서 로딩 시 정규화하며 기존 검색·fragment를 보존한다. 초대 교환 및 fragment 제거는 #150에서 처리한다.

기존 설치 앱은 브라우저/OS의 manifest 및 아이콘 캐시 때문에 기존 아이콘이 남을 수 있다. 새 경로로 제공된 manifest/아이콘 응답을 먼저 확인하고, 필요하면 기존 앱을 홈 화면에서 제거한 뒤 같은 모드 URL에서 재설치한다. 서비스 워커는 금융 정보 및 API 응답을 캐시하지 않는 기존 정책을 유지한다. 실제 기기에서 확인하기 전에는 설치 아이콘 갱신 완료로 판단하지 않는다.

### 발표 시연 기기 설치 준비 (#287)

신규 브랜드 이미지 배포 및 manifest 응답을 확인한 뒤 기존에 설치한 PWA를 홈 화면에서 제거하고 같은 모드 주소(/, /demo/, /judge/)에서 다시 설치한다. OS 캐시 때문에 새 아이콘의 즉시 반영은 보장되지 않는다. 모드별 표시 이름·설치 경로·로그인/재접속·필요한 푸시 권한을 확인하고 실제 Android/iOS 설치 화면을 캡처한다. 설치 앱 제거는 고객 DB 초기화가 아니며 기기의 로컬 세션/권한은 재확인한다. 실제 재설치 검증은 미수행 상태다.

### iPhone/iPad 설치 안내 (#311)

실제 main /judge/ 미인증 QR 진입에서 iOS Safari/Chrome 모두 '앱 설치하기'를 누르면 브라우저별 홈 화면 추가 방법을 표시한다. Safari는 공유 또는 페이지 메뉴 → 공유 → 홈 화면에 추가(안 보이면 공유 메뉴의 ‘더 보기’를 먼저 누르고, 그래도 없으면 ‘동작 편집’에서 ‘홈 화면에 추가’ 항목 추가), Chrome은 주소 표시줄 오른쪽 공유 → 홈 화면에 추가. '웹 앱으로 열기' 옵션이 있으면 켜고 추가 후 홈 화면 아이콘에서 실행한다. Chrome 메뉴 미지원/일반 브라우저로만 열리는 경우 Safari 재시도 안내. Safari/Chrome을 감지하면 해당 브라우저의 안내만 표시하며 전환 버튼은 노출하지 않는다. 다른/인앱 브라우저에서만 Safari/Chrome에서 다시 열도록 안내하고 브라우저별 설명을 수동 선택할 수 있다. iPad 데스크톱 UA도 감지 후보에 포함하며 Whale/, DaumApps, BAND/ 등 알려진 국내 앱 표식을 먼저 제외한다. UA가 일반 Safari와 완전히 같거나 앱이 표식을 변경하면 식별이 불가능할 수 있다. 감지는 안내용이며 인증 판정은 아니다.

공식 참고: [Apple](https://support.apple.com/ko-kr/guide/iphone/iphea86e5236/ios), [Google Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=ko). iOS의 시스템 설치 팝업 직접 호출 또는 설치 완료를 자동 보장하지 않는다. Android 기존 prompt, standalone 진입, 기존 계정 전환/재시도, 서비스 워커 및 manifest는 유지한다. 학생·일반 페이지는 이번 심사위원 진입 Hotfix 범위 밖. #296의 develop 역반영 시 이 컴포넌트와 #299를 함께 조율한다.

CI는 기존 Chromium 전체 회귀에 WebKit의 ios-install.spec.ts만 추가 실행한다. 기존 Playwright 의존성을 사용하며 추가 패키지 없음. 로컬 기본 E2E는 Chromium만 사용하고 WebKit은 `npx playwright install webkit` 후 PAYDAY_WEBKIT_TEST=true로 선택한다. Windows 로컬에서는 Playwright가 Vite를 자동 실행하지 않으므로 별도 PowerShell에서 `npm run dev -- --host localhost --port 5173 --strictPort`를 실행하고 http://localhost:5173 접속을 확인한 뒤, 다른 터미널에서 `$env:PAYDAY_WEBKIT_TEST = 'true'; npm run test:e2e -- --project=webkit-ios`를 실행한다. E2E는 개발 서버 5173을 사용하며 위의 production preview 4173과 다르다. WebKit과 합성 UA는 브라우저 UI 검증이며 실제 iOS 공유 시트/홈 화면 추가/설치 후 HTTPS 인증을 대체하지 않는다. 실기기 및 실제 배포 결과는 별도 기록한다.

#### 설치 먼저, 체험은 홈 화면 앱에서 시작 (리뷰 후속)

- WebKit [Safari 17.2 공식 설명](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/): Safari에서 최초 웹 앱 설치 시 브라우저 쿠키를 복사할 수 있지만 설치 후 저장소는 독립적이다. iOS Chrome에서 설치할 때도 같은 방식으로 복사된다는 점은 확인되지 않았으므로 별도로 검증한다. 무조건 쿠키가 분리된 상태로 시작한다고 단정하지 않는다. [iOS 26 Apple 안내](https://support.apple.com/guide/iphone/iphea86e5236/26/ios/26): 간결한 탭 레이아웃의 More → Share와 상단/하단 탭의 직접 공유 버튼을 구분한다. Safari 가이드에 두 경우와 아이콘을 함께 표시한다. iOS 18 및 iPad 레이아웃도 기존 공유 안내로 대응하며 실제 캡처는 별도 필요하다.
- [BE 공통 QR 계약](https://github.com/won-payday/backend/blob/main/docs/api/JUDGE_COMMON_QR.md): 유효한 로그인 세션은 복원, 복구 쿠키가 유효하면 기존 계정 재사용, 둘 다 없으면 새 계정이 발급될 수 있다. 기기 자격 4시간 및 발급 한도 유지. 쿠키 유실 상태의 동일인 식별을 공통 QR로 보장하지 않는다. 브라우저에서 먼저 발급하면 별도 저장소에서 신규 발급/정원 소모/현황판 초과 경고 및 설정·분석 불연속 위험이 있다.
- iOS 미인증 초기 화면에서 먼저 설치 → 홈 화면 아이콘 실행 → 기존 #296 자동 진입을 권장한다. 브라우저 대체 진입은 계정 분리 위험 고지 후 명시적 확인을 요구한다. 일반 계정 전환, 이미 시작한 세션 복원, Android 및 실제 인증/쿠키/manifest/서버 발급 정책은 변경하지 않는다. 브라우저 사용 이후 다른 저장소의 동일 계정 복구를 새로 보장하는 기능은 아니다.
- 실기기 인수(승인된 격리 DEV/별도 테스트 행사, 실제 발표 발급 한도 소모 금지): iOS 26/18 Safari 및 iOS Chrome에서 미가입 QR → 설치 → standalone 첫 실행 전후 계정 집계/합성 내부 사용자 식별값 및 설정·분석 연속성 확인. 앱 재실행 시 동일 계정인지 확인. 별도 승인된 테스트에서는 브라우저 선발급 → 홈 화면 설치·실행 시 동일 ID/발급 수인지, 로그인·복구 쿠키 유실 시 신규 발급/한도 차단 여부를 기록한다. 쿠키 원문·토큰·실제 개인 정보는 출력하지 않는다. 실제 OS 공유 메뉴 캡처와 설치/재실행 결과를 기록하기 전 완료 처리하지 않는다. Safari 26, Safari 18, iOS Chrome의 브라우저/OS 버전, 설치 전후 합성 계정 ID 일치 여부, 발급 수 증가량, 재실행 및 설정·분석 연속성은 각각 분리 기록한다. Chrome 쿠키 복사 여부는 Safari 결과로 대체하지 않는다.
- 새 judgeAuth.test.ts는 HTTPS jsdom/MSW에서 쿠키가 전달된 상태와 유실된 상태의 응답·FE 호출 순서를 모사한다. 실제 쿠키 복사 및 DB 발급은 검증하지 않는다. WebKit E2E는 Safari 18/26 UA, Chrome 및 안내·대체 확인/취소 시 계정 발급 API 미호출을 검증한다.

- UI 간소화: iOS 미인증 진입은 앱 아이콘, 심사위원 제목, 설치 후 앱에서 시작하라는 한 문장과 설치/브라우저 대체 진입만 표시한다. 설치 안내와 계정 분리 확인은 별도 native dialog 하단 시트로 표시하고 닫으면 트리거에 포커스를 복귀시킨다. 3개 큰 아이콘과 짧은 브라우저별 문구, 기존 설치·복구 주의사항을 유지한다. iOS 이외 및 기존 계정/standalone 경로는 변경하지 않는다. E2E는 320/390/430px에서 초기 두 버튼과 시트 확인 버튼의 가시성, 수평 넘침 및 안내 시트 내부 스크롤 없는 배치, 확인·취소/포커스 및 계정 발급 미호출을 확인하며 화면 3종(진입/안내/확인)을 캡처한다.

## 12/10 학생 실제 QR 설치 (#315)
- 기존 /student/signup QR은 /student/로 이동하며 새 manifest-student.webmanifest의 id/scope/start_url은 /student/로 일치한다. 기존 일반·/demo·/judge manifest와 아이콘 유지.
- 학생 실제 체험은 심사위원과 동일한 설치 안내 및 브라우저 대체 확인을 재사용한다. 서버에서 발급·복구한 별도 학생 계정만 수락한다. 이전 /demo는 로컬 Mock이며 실제 학생 체험의 대체 경로가 아니다.
- 학생은 기존 실제 고객과 같이 동의 및 서버 승인에 따른 급여 heartbeat/푸시를 사용한다. 서비스 워커의 기존 정책에 맞춰 다른 모드의 열린 창을 일반 알림 주소로 이동시키지 않는다. OS 알림 클릭/학생 PWA 재진입 및 실제 iOS/Android 쿠키 복사·유실·정원은 실기기 검증 대상이다. 쿠키 유실 또는 4시간 복구 기간 경과 시 새 계정이 발급될 수 있다.
