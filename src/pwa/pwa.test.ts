import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path));
const origin = 'https://payday.example.test';

it('manifest 및 설치 아이콘 크기와 시작 경로를 확인한다', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest').toString());
  expect(manifest.start_url).toBe('/');
  expect(manifest.scope).toBe('/');
  expect(manifest.display).toBe('standalone');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((item: { sizes: string }) => item.sizes === size + 'x' + size);
    const bytes = read('public' + icon.src);
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
});

function worker(network: typeof fetch) {
  let handler: (event: { request: { url: string; method: string; mode: string }; respondWith: ReturnType<typeof vi.fn> }) => void = () => { throw new Error('fetch handler missing'); };
  runInNewContext(read('public/sw.js').toString(), {
    self: { location: { origin }, addEventListener: (name: string, fn: typeof handler) => { if (name === 'fetch') handler = fn; } },
    URL, Response, fetch: network,
  });
  return (path: string, method = 'GET', mode = 'navigate') => {
    const respondWith = vi.fn();
    handler({ request: { url: origin + path, method, mode }, respondWith });
    return respondWith;
  };
}

it('API와 POST 및 정적 리소스는 서비스 워커에서 처리하지 않는다', () => {
  const fetcher = vi.fn<typeof fetch>();
  const dispatch = worker(fetcher);
  for (const request of [
    dispatch('/api/v1/dashboard'), dispatch('/api'), dispatch('/dashboard', 'POST'),
    dispatch('/assets/app.js', 'GET', 'cors'), dispatch('/preview/salary'),
  ]) expect(request).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it('연결 실패 시 고객 정보 없는 안내를 반환한다', async () => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
  const respond = worker(fetcher)('/dashboard');
  const response: Response = await respond.mock.calls[0][0];
  expect(response.status).toBe(503);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.text()).toContain('인터넷 연결을 확인해 주세요');
});

it('정상 급여 push만 개인정보 없는 시스템 알림으로 표시한다', async () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  runInNewContext(read('public/sw.js').toString(), {
    self: { registration: { showNotification }, addEventListener: (name: string, fn: (event: unknown) => void) => handlers.set(name, fn) },
  });
  const waitUntil = vi.fn();
  const dispatch = (data: unknown) => handlers.get('push')?.({ data: { json: () => data }, waitUntil });
  dispatch({ type: 'UNKNOWN', notificationId: 'n1' });
  expect(showNotification).not.toHaveBeenCalled();
  dispatch({ type: 'SALARY_DEPOSIT', notificationId: 'n1', amountKrw: 3000000, account: 'private' });
  expect(showNotification).toHaveBeenCalledWith('월급이 들어왔어요!', {
    body: '이번 달 월급을 나눠볼까요?', icon: '/icons/pwa-192.png',
    tag: 'payday-salary-n1', data: { type: 'SALARY_DEPOSIT' },
  });
  await waitUntil.mock.calls[0][0];
});

it('시스템 알림 클릭 시 임의의 payload 경로 대신 인증된 서비스 진입 경로를 연다', async () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const openWindow = vi.fn().mockResolvedValue(undefined);
  runInNewContext(read('public/sw.js').toString(), {
    self: { location: { origin }, clients: { matchAll: vi.fn().mockResolvedValue([]), openWindow },
      addEventListener: (name: string, fn: (event: unknown) => void) => handlers.set(name, fn) },
    URL,
  });
  const close = vi.fn();
  const waitUntil = vi.fn();
  handlers.get('notificationclick')?.({ notification: { close, data: { type: 'SALARY_DEPOSIT', url: 'https://example.test' } }, waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(close).toHaveBeenCalledOnce();
  expect(openWindow).toHaveBeenCalledWith('/payday/entry?fromPush=1');
});


it('기존 앱 창의 세션 복원 여부와 관계없이 알림 클릭 경로로 이동한다', async () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const focus = vi.fn().mockResolvedValue(undefined);
  const navigate = vi.fn().mockResolvedValue({ focus });
  const openWindow = vi.fn();
  runInNewContext(read('public/sw.js').toString(), {
    self: { location: { origin }, clients: { matchAll: vi.fn().mockResolvedValue([{ url: origin + '/', navigate }]), openWindow },
      addEventListener: (name: string, fn: (event: unknown) => void) => handlers.set(name, fn) }, URL,
  });
  const waitUntil = vi.fn();
  handlers.get('notificationclick')?.({ notification: { close: vi.fn(), data: { type: 'SALARY_DEPOSIT' } }, waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(navigate).toHaveBeenCalledWith('/payday/entry?fromPush=1');
  expect(focus).toHaveBeenCalledOnce();
  expect(openWindow).not.toHaveBeenCalled();
});


it.each(['demo', 'judge'])('별도 설치 manifest %s에는 초대 정보 없이 시작 경로만 지정한다', mode => {
  const manifest = JSON.parse(read('public/manifest-' + mode + '.webmanifest').toString());
  expect(manifest.id).toBe('/' + mode + '/');
  expect(manifest.scope).toBe('/' + mode + '/');
  expect(manifest.start_url).toBe(manifest.scope);
  expect(new URL(manifest.start_url, origin).pathname.startsWith(manifest.scope)).toBe(true);
});

it.each(['/demo/dashboard', '/judge'])('오프라인 안내 %s는 동일 모드로 돌아간다', async path => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
  const respond = worker(fetcher)(path);
  const response: Response = await respond.mock.calls[0][0];
  expect(await response.text()).toContain(path.startsWith('/demo') ? 'href="/demo/"' : 'href="/judge/"');
});

it('검증된 심사위원 쿠키의 푸시 진입은 PWA scope 안으로 이동한다', async () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { demoInvite: true } }), { status: 200 }));
  runInNewContext(read('public/sw.js').toString(), {
    self: { location: { origin }, clients: { matchAll: vi.fn().mockResolvedValue([]), openWindow },
      addEventListener: (name: string, fn: (event: unknown) => void) => handlers.set(name, fn) },
    URL, AbortSignal, fetch: fetcher,
  });
  const waitUntil = vi.fn();
  handlers.get('notificationclick')?.({ notification: { close: vi.fn(), data: { type: 'SALARY_DEPOSIT' } }, waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(fetcher.mock.calls[0][0].pathname).toBe('/api/v1/auth/session');
  expect(fetcher.mock.calls[0][1]).toMatchObject({ cache: 'no-store', credentials: 'same-origin' });
  expect(openWindow).toHaveBeenCalledWith('/judge/payday/entry?fromPush=1');
});
