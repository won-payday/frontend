// 개발용 Vite 서버와 iframe에서는 서비스 워커를 새로 등록하지 않는다.
// 기존 인증 흐름과 API Client는 변경하지 않는다.
if (import.meta.env.PROD && window.self === window.top &&
    window.isSecureContext && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js', {
    scope: '/',
    updateViaCache: 'none',
  }).catch(() => {
    // 설치 기능이 지원되지 않아도 기존 웹 서비스는 정상 사용한다.
  });
}
