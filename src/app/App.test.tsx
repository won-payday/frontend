import { render, screen, act, fireEvent } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

it('로그인하지 않아도 /signup에서는 로그인 화면으로 보내지 않고 회원가입 화면을 보여 준다', async () => {
  window.history.replaceState(null, '', '/signup');
  server.use(http.get('*/api/v1/auth/session', () => new HttpResponse(null, { status: 401 })));
  render(<App />);

  expect(await screen.findByRole('heading', { name: '회원가입' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/signup');
  expect(screen.queryByRole('status', { name: '우리WON뱅킹 시작 화면' })).not.toBeInTheDocument();
});

it('다른 탭의 인증 변경 신호를 받으면 서버 세션을 다시 조회한다', async () => {
  window.history.replaceState(null, '', '/signup');
  let calls = 0;
  server.use(http.get('*/api/v1/auth/session', () => {
    calls++;
    return new HttpResponse(null, { status: 401 });
  }));
  render(<App />);
  await screen.findByRole('heading', { name: '회원가입' });
  expect(calls).toBe(1);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'payday-session-changed', newValue: 'change-signal' })));
  await screen.findByRole('heading', { name: '회원가입' });
  expect(calls).toBe(2);
});

it.each(['/login', '/dashboard', '/payday/entry', '/allocation?runId=old'])('인증된 최초 문서 접근 %s는 홈으로 이동한다', async (url) => {
  window.history.replaceState(null, '', url);
  server.use(http.get('*/api/v1/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_1' }, error: null,
  })));
  render(<App />);
  await screen.findByRole('link', { name: '전체 메뉴' });
  expect(window.location.pathname).toBe('/');
  expect(window.location.search).toBe('');
});


it('기존 실제 로그인 세션의 전체 메뉴에는 공개 체험 관리 UI가 표시되지 않는다', async () => {
  window.history.replaceState(null, '', '/');
  server.use(
    http.get('*/api/v1/auth/session', () => HttpResponse.json({
      success: true, data: { userId: 'user_1' }, error: null,
    })),
    http.get('*/api/v1/auth/profile', () => HttpResponse.json({
      success: true, data: { userId: 'user_1', name: '테스트' }, error: null,
    })),
  );
  render(<App />);
  fireEvent.click(await screen.findByRole('link', { name: '전체 메뉴' }));
  expect(await screen.findByRole('region', { name: '최근 및 즐겨찾기' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: '체험 안내' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '체험 초기화' })).not.toBeInTheDocument();
});
