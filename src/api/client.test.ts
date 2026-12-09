import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../test/server';
import { apiClient, getApiData, setApiSession } from './client';
import { apiAnalysisService } from './analysis';
import { apiDashboardService } from './dashboard';
import { apiOnboardingService } from './onboarding';
import { apiSyncService } from './sync';
const base = 'http://localhost:8080/api/v1';
const original = apiClient.defaults.baseURL;
beforeEach(() => { apiClient.defaults.baseURL = base; });
afterEach(() => {
  apiClient.defaults.baseURL = original;
  setApiSession(null);
});
it('성공 응답의 data를 반환한다', async () => { server.use(http.get(base + '/__test__/sample', () => HttpResponse.json({ success: true, data: { amount: 1000 }, error: null }))); await expect(getApiData('/__test__/sample')).resolves.toEqual({ amount: 1000 }); });
it('실패 응답을 성공으로 처리하지 않는다', async () => { server.use(http.get(base + '/__test__/sample', () => HttpResponse.json({ success: false, data: null, error: { message: '조회 실패' } }))); await expect(getApiData('/__test__/sample')).rejects.toThrow('조회 실패'); });

it('보호 요청에 JWT를 붙이고 현재 세션의 401만 만료로 처리한다', async () => {
  const expire = vi.fn();
  setApiSession({ accessToken: 'current-token', onExpired: expire });
  server.use(
    http.post(base + '/auth/login', ({ request }) => {
      expect(request.headers.get('Authorization')).toBeNull();
      return new HttpResponse(null, { status: 401 });
    }),
    http.get(base + '/entry', ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer current-token');
      return new HttpResponse(null, { status: 401 });
    }),
  );

  await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
  expect(expire).not.toHaveBeenCalled();
  await expect(apiClient.get('/entry')).rejects.toMatchObject({ response: { status: 401 } });
  expect(expire).toHaveBeenCalledOnce();
});

it('이전 세션에 보낸 요청의 401이 새 세션을 만료시키지 않는다', async () => {
  const previousExpired = vi.fn();
  const currentExpired = vi.fn();
  setApiSession({ accessToken: 'previous-token', onExpired: previousExpired });
  server.use(http.get(base + '/entry', ({ request }) => {
    expect(request.headers.get('Authorization')).toBe('Bearer previous-token');
    setApiSession({ accessToken: 'current-token', onExpired: currentExpired });
    return new HttpResponse(null, { status: 401 });
  }));

  await expect(apiClient.get('/entry')).rejects.toMatchObject({ response: { status: 401 } });
  expect(previousExpired).not.toHaveBeenCalled();
  expect(currentExpired).not.toHaveBeenCalled();
});

it('Cookie 세션은 JWT 헤더 없이 요청하고 현재 세션의 401을 처리한다', async () => {
  const expire = vi.fn();
  setApiSession({ accessToken: '', onExpired: expire });
  server.use(http.get(base + '/entry', ({ request }) => {
    expect(request.headers.get('Authorization')).toBeNull();
    expect(request.headers.get('X-Payday-Browser')).toBe('1');
    return new HttpResponse(null, { status: 401 });
  }));
  await expect(apiClient.get('/entry')).rejects.toMatchObject({ response: { status: 401 } });
  expect(expire).toHaveBeenCalledOnce();
});

it('세션이 있어도 회원가입 요청에는 JWT를 붙이지 않고 401을 만료로 처리하지 않는다', async () => {
  const expire = vi.fn();
  setApiSession({ accessToken: 'current-token', onExpired: expire });
  server.use(http.post(base + '/auth/signup', ({ request }) => {
    expect(request.headers.get('Authorization')).toBeNull();
    return new HttpResponse(null, { status: 401 });
  }));

  await expect(apiClient.post('/auth/signup', {})).rejects.toMatchObject({ response: { status: 401 } });
  expect(expire).not.toHaveBeenCalled();
});


it.each([{ success: true }, { success: true, data: null }, { success: 'true', data: {} }])('비정상 성공 응답을 데이터로 사용하지 않는다 (%j)', async (body) => {
  server.use(http.get(base + '/*', () => HttpResponse.json(body)));
  const signal = new AbortController().signal;
  await expect(getApiData('/__test__/sample', signal)).rejects.toThrow();
  await expect(apiAnalysisService.get('run', signal)).rejects.toThrow();
  await expect(apiDashboardService.getDashboard(signal)).rejects.toThrow();
  await expect(apiOnboardingService.getAssets(signal)).rejects.toThrow();
  await expect(apiSyncService.get('sync', signal)).rejects.toThrow();
});

it('초대 교환 401은 기존 세션 만료 처리나 Bearer 전달 대상이 아니다', async () => {
  const expire = vi.fn();
  setApiSession({ accessToken: 'synthetic-bearer', onExpired: expire });
  server.use(http.post(base + '/auth/demo-invite/exchange', ({ request }) => {
    expect(request.headers.get('Authorization')).toBeNull();
    return new HttpResponse(null, { status: 401 });
  }));
  await expect(apiClient.post('/auth/demo-invite/exchange', {})).rejects.toMatchObject({ response: { status: 401 } });
  expect(expire).not.toHaveBeenCalled();
});
