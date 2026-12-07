import { render, screen, act } from '@testing-library/react';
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
