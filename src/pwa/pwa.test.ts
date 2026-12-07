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
