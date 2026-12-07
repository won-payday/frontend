/* global self, fetch, Response, URL */
// 금융 정보 및 API 응답을 Cache Storage에 저장하지 않는다.
// 페이지 이동만 네트워크 우선 처리하며 연결 실패 시 개인정보 없는 안내만 제공한다.
const offline = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>우리WON 페이데이</title><style>body{font-family:system-ui,sans-serif;margin:0;background:#fff;color:#111827}main{max-width:390px;margin:12vh auto;padding:24px}h1{font-size:24px}p{line-height:1.6;color:#4b5563}a{display:block;text-align:center;padding:16px;background:#0067ac;color:white;border-radius:12px;text-decoration:none}</style><main><h1>인터넷 연결을 확인해 주세요</h1><p>금융 정보는 안전한 네트워크 연결 후 확인할 수 있어요.</p><a href="/">다시 연결하기</a></main></html>';

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin ||
      url.pathname === '/api' || url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/preview/')) return;
  event.respondWith(fetch(request, { cache: 'no-store' }).catch(() =>
    new Response(offline, {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    }),
  ));
});
