import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearDevBearerSession, rememberDevBearerSession, restoreBrowserSession, shouldUseDevBearerAuth, type LoginData } from './auth';
import { apiClient } from './client';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';

const base = apiClient.defaults.baseURL;
const session: LoginData = { accessToken: 'demo-token', tokenType: 'Bearer', expiresIn: 3600, user: { id: 'user_1', name: '체험' } };
beforeEach(() => {
  vi.stubEnv('VITE_ALLOW_HTTP_DEV_AUTH', 'true');
  vi.stubGlobal('isSecureContext', false);
  apiClient.defaults.baseURL = new URL('/api/v1', window.location.href).href;
  sessionStorage.clear();
});
afterEach(() => {
  sessionStorage.clear();
  apiClient.defaults.baseURL = base;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('명시적으로 활성화한 동일 출처 비보안 HTTP DEV만 Bearer 인증을 사용한다', () => {
  expect(shouldUseDevBearerAuth(true, 'http:', false, true)).toBe(true);
  expect(shouldUseDevBearerAuth(false, 'http:', false, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'https:', true, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'http:', true, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'http:', false, false)).toBe(false);
});

it('DEV 새로고침 시 저장한 토큰을 서버에서 검증하고 인증 상태를 복원한다', async () => {
  rememberDevBearerSession(session);
  server.use(http.get('*/api/v1/auth/session', ({ request }) => {
    expect(request.headers.get('Authorization')).toBe('Bearer demo-token');
    return HttpResponse.json({ success: true, data: { userId: 'user_1' }, error: null });
  }));
  await expect(restoreBrowserSession(new AbortController().signal)).resolves.toMatchObject({ accessToken: 'demo-token', tokenType: 'Bearer', user: { id: 'user_1' } });
});

it('만료 또는 거절된 토큰은 제거하고 미인증 상태로 복원한다', async () => {
  rememberDevBearerSession(session);
  server.use(http.get('*/api/v1/auth/session', () => new HttpResponse(null, { status: 401 })));
  await expect(restoreBrowserSession(new AbortController().signal)).resolves.toBeNull();
  expect(sessionStorage.length).toBe(0);
});

it('로그아웃 후에는 토큰이 남지 않으며 플래그가 꺼진 환경에서도 복원하지 않는다', async () => {
  rememberDevBearerSession(session);
  clearDevBearerSession();
  expect(sessionStorage.length).toBe(0);
  rememberDevBearerSession(session);
  vi.stubEnv('VITE_ALLOW_HTTP_DEV_AUTH', 'false');
  server.use(http.get('*/api/v1/auth/session', ({ request }) => {
    expect(request.headers.get('Authorization')).toBeNull();
    return new HttpResponse(null, { status: 401 });
  }));
  await expect(restoreBrowserSession(new AbortController().signal)).resolves.toBeNull();
  expect(sessionStorage.length).toBe(0);
});
