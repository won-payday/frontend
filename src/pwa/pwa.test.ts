import { Buffer } from 'node:buffer';
import { inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path));
const origin = 'https://payday.example.test';

function checkBrandPng(path: string, size: number) {
  const bytes = read('public' + path);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(bytes.readUInt32BE(16)).toBe(size);
  expect(bytes.readUInt32BE(20)).toBe(size);
  // Verify the 8-bit RGB raster, not only the PNG header.
  expect(bytes[24]).toBe(8);
  expect(bytes[25]).toBe(2);
  const data: Buffer[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const kind = bytes.toString('ascii', offset + 4, offset + 8);
    expect(offset + 12 + length).toBeLessThanOrEqual(bytes.length);
    if (kind === 'IDAT') data.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
    if (kind === 'IEND') break;
  }
  expect(data.length).toBeGreaterThan(0);
  const raster = inflateSync(Buffer.concat(data));
  expect(raster.length).toBe((size * 3 + 1) * size);
  return raster;
}

it.each([
  ['manifest.webmanifest', '/'],
  ['manifest-demo.webmanifest', '/demo/'],
  ['manifest-judge.webmanifest', '/judge/'],
  ['manifest-student.webmanifest', '/student/'],
])('설치 manifest %s의 모드와 신규 브랜드 아이콘을 검증한다', (name, route) => {
  const manifest = JSON.parse(read('public/' + name).toString());
  expect(manifest.id).toBe(route);
  expect(manifest.start_url).toBe(route);
  expect(manifest.scope).toBe(route);
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons).toEqual([
    { src: '/brand/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/brand/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/brand/app-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ]);
});

it.each([
  ['/brand/app-icon-192.png', 192],
  ['/brand/app-icon-512.png', 512],
  ['/brand/app-icon-maskable-512.png', 512],
  ['/brand/apple-touch-icon.png', 180],
  ['/brand/favicon.png', 48],
] as const)('브랜드 PNG %s는 정상적으로 디코딩된다', (path, size) => {
  checkBrandPng(path, size);
});

it('벡터 원본 후보는 래스터 이미지를 내장하지 않고 확대 가능한 경로를 사용한다', () => {
  for (const name of ['symbol.svg', 'app-icon-source.svg', 'app-icon-maskable-source.svg']) {
    const svg = read('public/brand/' + name).toString();
    expect(svg).toContain('<path');
    expect(svg).toContain('<linearGradient');
    expect(svg).not.toMatch(/<image\b|data:image\//i);
  }
});

it('maskable 로고는 중앙 지름 80%의 안전 원 안에 들어간다', () => {
  const size = 512;
  const raw = checkBrandPng('/brand/app-icon-maskable-512.png', size);
  const stride = size * 3 + 1;
  // The current vector-generated PNG uses RGB rows without predictive filters.
  // If the encoder changes, decode its filters before comparing pixel colors.
  let foreground = 0;
  let outside = 0;
  for (let y = 0; y < size; y++) {
    expect(raw[y * stride]).toBe(0);
    for (let x = 0; x < size; x++) {
      const offset = y * stride + 1 + x * 3;
      const isBackground = raw[offset] === 0 && raw[offset + 1] === 103 && raw[offset + 2] === 172;
      if (isBackground) continue;
      foreground++;
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size * 0.4) outside++;
    }
  }
  expect(foreground).toBeGreaterThan(1000);
  expect(outside).toBe(0);
});

it('브라우저 탭과 Apple 홈 화면 아이콘을 지정한다', () => {
  const html = read('index.html').toString();
  expect(html).toContain('rel="icon" type="image/png" href="/brand/favicon.png"');
  expect(html).toContain('rel="apple-touch-icon" href="/brand/apple-touch-icon.png"');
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
    body: '이번 달 월급을 나눠볼까요?', icon: '/brand/app-icon-192.png',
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


it.each(['demo', 'judge', 'student'])('별도 설치 manifest %s에는 초대 정보 없이 시작 경로만 지정한다', mode => {
  const manifest = JSON.parse(read('public/manifest-' + mode + '.webmanifest').toString());
  expect(manifest.id).toBe('/' + mode + '/');
  expect(manifest.scope).toBe('/' + mode + '/');
  expect(manifest.start_url).toBe(manifest.scope);
  expect(new URL(manifest.start_url, origin).pathname.startsWith(manifest.scope)).toBe(true);
});

it.each(['/demo/dashboard', '/judge', '/student/signup'])('오프라인 안내 %s는 동일 모드로 돌아간다', async path => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
  const respond = worker(fetcher)(path);
  const response: Response = await respond.mock.calls[0][0];
  expect(await response.text()).toContain(path.startsWith('/demo') ? 'href="/demo/"' : path.startsWith('/student') ? 'href="/student/"' : 'href="/judge/"');
});
