/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url":"https://payday.example.test/judge/"}
 */
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../test/server';
import { enterJudge } from './auth';
import { apiClient } from './client';

const original = apiClient.defaults.baseURL;
const base = 'https://payday.example.test/api/v1';
beforeEach(() => {
  vi.stubGlobal('isSecureContext', true);
  apiClient.defaults.baseURL = base;
  sessionStorage.clear();
});
afterEach(() => {
  apiClient.defaults.baseURL = original;
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it('설치 앱에 유효 로그인 쿠키가 전달된 상황은 기존 세션을 복원하고 발급 API를 호출하지 않는다', async () => {
  const calls: string[] = [];
  server.use(
    http.get(base + '/auth/session', () => {
      calls.push('session');
      return HttpResponse.json({ success: true, data: { userId: 'judge_original', demoInvite: true }, error: null });
    }),
    http.post(base + '/auth/*', () => {
      calls.push('unexpected POST');
      return new HttpResponse(null, { status: 500 });
    }),
  );
  await expect(enterJudge(new AbortController().signal)).resolves.toMatchObject({
    tokenType: 'Cookie', demoInvite: true, user: { id: 'judge_original' },
  });
  expect(calls).toEqual(['session']);
});

it.each([
  ['복구 쿠키만 유효한 경우', 'judge_original'],
  ['쿠키가 모두 없는 새 저장소', 'judge_new'],
] as const)('%s의 서버 발급·복구 결과를 다시 확인한다', async (_, userId) => {
  // 실제 쿠키 복사/서버 발급을 모사한 독립 응답이다. iOS 시스템 및 DB 검증은 별도.
  let entered = false;
  const calls: string[] = [];
  server.use(
    http.get(base + '/auth/session', () => {
      calls.push('session');
      return entered ? HttpResponse.json({ success: true, data: { userId, demoInvite: true }, error: null })
        : new HttpResponse(null, { status: 401 });
    }),
    http.post(base + '/auth/logout', () => {
      calls.push('logout');
      return HttpResponse.json({ success: true, data: null, error: null });
    }),
    http.post(base + '/auth/judge/prepare', ({ request }) => {
      calls.push('prepare');
      expect(request.headers.get('Authorization')).toBeNull();
      return HttpResponse.json({ success: true, data: null, error: null });
    }),
    http.post(base + '/auth/judge/enter', ({ request }) => {
      calls.push('enter');
      expect(request.headers.get('X-Payday-Browser')).toBe('1');
      expect(request.headers.get('Authorization')).toBeNull();
      entered = true;
      return HttpResponse.json({ success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user: { id: userId, name: '심사위원' } }, error: null });
    }),
  );
  await expect(enterJudge(new AbortController().signal)).resolves.toMatchObject({
    tokenType: 'Cookie', demoInvite: true, user: { id: userId },
  });
  expect(calls).toEqual(['session', 'logout', 'prepare', 'enter', 'session']);
});

it('기존 일반 로그인은 신규 공통 QR 발급으로 자동 교체하지 않는다', async () => {
  server.use(
    http.get(base + '/auth/session', () => HttpResponse.json({ success: true, data: { userId: 'normal_user' }, error: null })),
    http.post(base + '/auth/*', () => new HttpResponse(null, { status: 500 })),
  );
  await expect(enterJudge(new AbortController().signal)).rejects.toThrow('Existing session conflict');
});
