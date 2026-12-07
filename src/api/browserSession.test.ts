import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { server } from '../test/server';
import { apiClient } from './client';
import { login, logoutBrowserSession, restoreBrowserSession } from './auth';

const base = 'http://localhost:8080/api/v1';
const original = apiClient.defaults.baseURL;
beforeEach(() => { apiClient.defaults.baseURL = base; });
afterEach(() => { apiClient.defaults.baseURL = original; });

it('Cookie 로그인은 JWT를 메모리에 보관하지 않는다', async () => {
  server.use(http.post(base + '/auth/login', ({ request }) => {
    expect(request.headers.get('X-Payday-Browser')).toBe('1');
    return HttpResponse.json({ success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user: { id: 'user_1', name: 'test' } }, error: null });
  }));
  await expect(login('TEST', 'test-password', new AbortController().signal)).resolves.toMatchObject({ tokenType: 'Cookie', accessToken: '' });
});

it('새로고침 시 서버 인증을 확인하고 만료와 통신 실패를 구별한다', async () => {
  const signal = new AbortController().signal;
  server.use(http.get(base + '/auth/session', () => HttpResponse.json({ success: true, data: { userId: 'user_1' }, error: null })));
  await expect(restoreBrowserSession(signal)).resolves.toMatchObject({ tokenType: 'Cookie', user: { id: 'user_1' } });
  server.use(http.get(base + '/auth/session', () => new HttpResponse(null, { status: 401 })));
  await expect(restoreBrowserSession(signal)).resolves.toBeNull();
  server.use(http.get(base + '/auth/session', () => new HttpResponse(null, { status: 503 })));
  await expect(restoreBrowserSession(signal)).rejects.toMatchObject({ response: { status: 503 } });
});

it('서버가 로그아웃을 확인하지 못하면 성공 처리하지 않는다', async () => {
  server.use(http.post(base + '/auth/logout', () => HttpResponse.json({ success: true, data: null, error: null })));
  await expect(logoutBrowserSession()).resolves.toBeUndefined();
  server.use(http.post(base + '/auth/logout', () => new HttpResponse(null, { status: 503 })));
  await expect(logoutBrowserSession()).rejects.toMatchObject({ response: { status: 503 } });
});
