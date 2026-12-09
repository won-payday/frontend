/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url":"https://payday.example.test/student/"}
 */
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../test/server';
import { enterStudent } from './auth';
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

it('유효한 학생 세션은 재발급하지 않고 복원한다', async () => {
  const calls: string[] = [];
  server.use(
    http.get(base + '/auth/session', () => {
      calls.push('session');
      return HttpResponse.json({ success: true, data: { userId: 'student_original', student: true, demoInvite: false }, error: null });
    }),
    http.post(base + '/auth/*', () => {
      calls.push('unexpected POST');
      return new HttpResponse(null, { status: 500 });
    }),
  );
  await expect(enterStudent(new AbortController().signal)).resolves.toMatchObject({
    tokenType: 'Cookie', student: true, user: { id: 'student_original' },
  });
  expect(calls).toEqual(['session']);
});

it.each([true, false])('자동 발급 이후 학생 서버 세션 확인 결과가 %s인 경우', async student => {
  let entered = false;
  const calls: string[] = [];
  const userId = 'student_new';
  server.use(
    http.get(base + '/auth/session', () => {
      calls.push('session');
      return entered ? HttpResponse.json({ success: true, data: { userId, student, demoInvite: !student }, error: null })
        : new HttpResponse(null, { status: 401 });
    }),
    http.post(base + '/auth/logout', () => {
      calls.push('logout');
      return HttpResponse.json({ success: true, data: null, error: null });
    }),
    http.post(base + '/auth/student/prepare', ({ request }) => {
      calls.push('prepare');
      expect(request.headers.get('X-Payday-Student')).toBe('1');
      expect(request.headers.get('Authorization')).toBeNull();
      return HttpResponse.json({ success: true, data: null, error: null });
    }),
    http.post(base + '/auth/student/enter', async ({ request }) => {
      calls.push('enter');
      expect(request.headers.get('X-Payday-Browser')).toBe('1');
      expect(request.headers.get('X-Payday-Student')).toBe('1');
      expect(request.headers.get('Authorization')).toBeNull();
      expect(await request.json()).toEqual({});
      entered = true;
      return HttpResponse.json({ success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user: { id: userId, name: '학생' } }, error: null });
    }),
  );
  const entry = enterStudent(new AbortController().signal);
  if (student) await expect(entry).resolves.toMatchObject({ tokenType: 'Cookie', student: true, user: { id: userId } });
  else await expect(entry).rejects.toThrow('Student session not confirmed');
  expect(calls).toEqual(['session', 'logout', 'prepare', 'enter', 'session']);
});

it.each([false, true])('기존 다른 세션은 자동 종료하지 않는다 (심사위원=%s)', async demoInvite => {
  const calls: string[] = [];
  server.use(
    http.get(base + '/auth/session', () => HttpResponse.json({ success: true, data: { userId: 'other_user', demoInvite }, error: null })),
    http.post(base + '/auth/*', () => {
      calls.push('unexpected POST');
      return new HttpResponse(null, { status: 500 });
    }),
  );
  await expect(enterStudent(new AbortController().signal)).rejects.toThrow('Existing session conflict');
  expect(calls).toEqual([]);
});

it('학생 준비가 꺼져 있으면 일반 가입이나 심사위원 API로 우회하지 않는다', async () => {
  const calls: string[] = [];
  server.use(
    http.get(base + '/auth/session', () => new HttpResponse(null, { status: 401 })),
    http.post(base + '/auth/logout', () => HttpResponse.json({ success: true, data: null, error: null }),
    ),
    http.post(base + '/auth/student/prepare', () => new HttpResponse(null, { status: 503 })),
    http.post(base + '/auth/*', () => {
      calls.push('unexpected POST');
      return new HttpResponse(null, { status: 500 });
    }),
  );
  await expect(enterStudent(new AbortController().signal)).rejects.toBeDefined();
  expect(calls).toEqual([]);
});
