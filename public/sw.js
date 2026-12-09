/* global self, fetch, Response, URL, AbortSignal */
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
    new Response(/^\/demo(?:\/|$)/i.test(url.pathname) ? offline.replace('href="/"', 'href="/demo/"') : /^\/judge(?:\/|$)/i.test(url.pathname) ? offline.replace('href="/"', 'href="/judge/"') : offline, {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    }),
  ));
});

// 서버가 활성 기기에는 push 자체를 보내지 않는다. 이미 도착한 push는
// Safari 등 user-visible 정책을 준수하기 위해 시스템 알림으로 표시한다.
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (data?.type !== 'SALARY_DEPOSIT' || typeof data.notificationId !== 'string' || !data.notificationId) return;
  event.waitUntil(self.registration.showNotification('월급이 들어왔어요!', {
    body: '이번 달 월급을 나눠볼까요?',
    icon: '/icons/pwa-192.png',
    tag: 'payday-salary-' + data.notificationId,
    data: { type: 'SALARY_DEPOSIT' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.notification.data?.type !== 'SALARY_DEPOSIT') return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const isJudge = client => /^\/judge(?:\/|$)/i.test(new URL(client.url).pathname);
    let judge = false;
    try {
      const session = await fetch(new URL('/api/v1/auth/session', self.location.origin), {
        credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(1500),
      });
      if (session.ok) {
        const body = await session.json();
        judge = body?.success === true && body.data?.demoInvite === true;
      } else judge = windows.some(client => new URL(client.url).origin === self.location.origin && isJudge(client));
    } catch {
      judge = windows.some(client => new URL(client.url).origin === self.location.origin && isJudge(client));
    }
    const entry = (judge ? '/judge' : '') + '/payday/entry?fromPush=1';
    const target = windows.find(client => new URL(client.url).origin === self.location.origin &&
      !new URL(client.url).pathname.startsWith('/preview/') &&
      !/^\/admin(?:\/|$)/i.test(new URL(client.url).pathname) &&
      !/^\/demo(?:\/|$)/i.test(new URL(client.url).pathname) &&
      isJudge(client) === judge);
    if (target) {
      try {
        const navigated = await target.navigate(entry);
        if (navigated) { await navigated.focus(); return; }
      } catch { /* 새 앱 창으로 이동 */ }
    }
    await self.clients.openWindow(entry);
  })());
});
