import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { server } from '../test/server';
import { login, signup, signupFailure } from './auth';
import { apiClient } from './client';

const base = 'http://localhost:8080/api/v1';
const original = apiClient.defaults.baseURL;
beforeEach(() => { apiClient.defaults.baseURL = base; });
afterEach(() => { apiClient.defaults.baseURL = original; });

const loginData = { accessToken: 'test-token', tokenType: 'Bearer', expiresIn: 3600, user: { id: 'user-1', name: '체험사용자' } };
const input = { loginId: 'USER01', password: 'test-pass-1', name: '  체험사용자 ' };

async function failureOf(response: () => Response | Promise<Response>) {
  server.use(http.post(base + '/auth/signup', response));
  const error = await signup(input, new AbortController().signal).catch((reason: unknown) => reason);
  return signupFailure(error);
}

it('회원가입 성공 시 LoginData를 돌려주고 비밀번호 확인 값은 보내지 않는다', async () => {
  let body: unknown;
  server.use(http.post(base + '/auth/signup', async ({ request }) => {
    body = await request.json();
    return HttpResponse.json({ success: true, data: loginData, error: null });
  }));

  await expect(signup(input, new AbortController().signal)).resolves.toEqual(loginData);
  expect(body).toEqual({ loginId: 'USER01', password: 'test-pass-1', name: '체험사용자' });
  expect(Object.keys(body as object).sort()).toEqual(['loginId', 'name', 'password']);
});

it('회원가입 응답 형식이 틀리면 성공으로 처리하지 않는다', async () => {
  server.use(http.post(base + '/auth/signup', () => HttpResponse.json({ success: true, data: { ...loginData, tokenType: 'Basic' }, error: null })));
  await expect(signup(input, new AbortController().signal)).rejects.toThrow('Invalid signup response');

  server.use(http.post(base + '/auth/signup', () => HttpResponse.json({ success: false, data: null, error: null })));
  await expect(signup(input, new AbortController().signal)).rejects.toThrow('Invalid signup response');
});

it('회원가입 실패를 상태와 오류 코드로 분류한다', async () => {
  const fail = (status: number, code?: string) => () => HttpResponse.json({ success: false, data: null, error: code ? { code } : null }, { status });

  await expect(failureOf(fail(400, 'COMMON_400'))).resolves.toBe('invalid');
  await expect(failureOf(fail(409, 'LOGIN_ID_UNAVAILABLE'))).resolves.toBe('loginIdUnavailable');
  await expect(failureOf(fail(429, 'SIGNUP_LIMIT_REACHED'))).resolves.toBe('limitReached');
  await expect(failureOf(fail(429, 'SIGNUP_RATE_LIMIT'))).resolves.toBe('rateLimited');
  await expect(failureOf(() => new HttpResponse('Too Many Requests', { status: 429 }))).resolves.toBe('rateLimited');
  await expect(failureOf(fail(503, 'PAYDAY_TEMPORARILY_UNAVAILABLE'))).resolves.toBe('disabled');
  await expect(failureOf(fail(500))).resolves.toBe('server');
  await expect(failureOf(fail(502))).resolves.toBe('server');
  await expect(failureOf(() => HttpResponse.error())).resolves.toBe('unavailable');
  await expect(failureOf(fail(401))).resolves.toBe('unexpected');
  expect(signupFailure(new Error('boom'))).toBe('unexpected');
});

it('기존 로그인 동작은 그대로다', async () => {
  let body: unknown;
  server.use(http.post(base + '/auth/login', async ({ request }) => {
    body = await request.json();
    return HttpResponse.json({ success: true, data: loginData, error: null });
  }));
  await expect(login('USER01', 'test-pass-1', new AbortController().signal)).resolves.toEqual(loginData);
  expect(body).toEqual({ loginId: 'USER01', password: 'test-pass-1' });

  server.use(http.post(base + '/auth/login', () => HttpResponse.json({ success: true, data: { ...loginData, accessToken: '' }, error: null })));
  await expect(login('USER01', 'test-pass-1', new AbortController().signal)).rejects.toThrow('Invalid login response');
});

it('Cookie 회원가입 응답은 브라우저에 토큰을 보관하지 않는다', async () => {
  server.use(http.post(base + '/auth/signup', ({ request }) => {
    expect(request.headers.get('X-Payday-Browser')).toBe('1');
    return HttpResponse.json({ success: true, data: { ...loginData, tokenType: 'Cookie', accessToken: null }, error: null });
  }));
  await expect(signup(input, new AbortController().signal)).resolves.toEqual({ ...loginData, tokenType: 'Cookie', accessToken: '' });
});

it('API-39 초대 세션 여부를 서버 응답에서 복원한다', async () => {
  const { restoreBrowserSession } = await import('./auth');
  server.use(http.get(base + '/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_test', demoInvite: true }, error: null,
  })));
  await expect(restoreBrowserSession(new AbortController().signal, true)).resolves.toMatchObject({ demoInvite: true, tokenType: 'Cookie', user: { id: 'user_test' } });
});
