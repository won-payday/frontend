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

it('기존 학생 QR은 개인정보 입력 없는 자동 접속 안내로 진입한다', async () => {
  window.history.replaceState(null, '', '/student/signup');
  server.use(http.get('*/api/v1/auth/session', () => new HttpResponse(null, { status: 401 })));
  render(<App />);

  expect(await screen.findByRole('heading', { name: '학생 전용 접속' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '가입하기' })).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/student/signup');
});

it('기존 로그인으로 학생 QR을 열면 홈 자동 이동 대신 계정 전환 방지 안내를 표시한다', async () => {
  window.history.replaceState(null, '', '/student/signup/');
  server.use(http.get('*/api/v1/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_1' }, error: null,
  })));
  render(<App />);

  expect(await screen.findByRole('heading', { name: '학생 전용 접속' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '기존 로그인 종료 후 계속' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/student/signup/');
  expect(screen.queryByRole('button', { name: '가입하기' })).not.toBeInTheDocument();
});

it('공개 Mock 하위의 학생 가입 주소는 실제 가입 없이 Mock 홈으로 돌아간다', async () => {
  window.history.replaceState(null, '', '/demo/student/signup');
  let sessionRequests = 0;
  server.use(http.get('*/api/v1/auth/session', () => {
    sessionRequests += 1;
    return new HttpResponse(null, { status: 401 });
  }));
  render(<App />);

  expect(await screen.findByRole('link', { name: '전체 메뉴' })).toBeInTheDocument();
  expect(window.location.pathname).toMatch(/^\/demo\/?$/);
  expect(screen.queryByRole('heading', { name: '학생 체험 회원가입' })).not.toBeInTheDocument();
  expect(sessionRequests).toBe(0);
});

it('인증된 심사위원 문서의 학생 가입 주소는 심사위원 홈으로 돌아간다', async () => {
  window.history.replaceState(null, '', '/judge/student/signup');
  server.use(http.get('*/api/v1/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_1', demoInvite: true }, error: null,
  })));
  render(<App />);

  expect(await screen.findByRole('link', { name: '전체 메뉴' })).toBeInTheDocument();
  expect(window.location.pathname).toMatch(/^\/judge\/?$/);
  expect(screen.queryByRole('heading', { name: '학생 체험 회원가입' })).not.toBeInTheDocument();
});

it('이미 인증된 학생 쿠키는 학생 모드 홈에서 같은 계정을 복원한다', async () => {
  window.history.replaceState(null, '', '/student/');
  server.use(http.get('*/api/v1/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_2', student: true, demoInvite: false }, error: null,
  })));
  render(<App />);
  expect(await screen.findByRole('link', { name: '전체 메뉴' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/student/');
});

it('심사위원 세션으로 학생 QR을 열어도 자동 전환하지 않는다', async () => {
  window.history.replaceState(null, '', '/student/');
  server.use(http.get('*/api/v1/auth/session', () => HttpResponse.json({
    success: true, data: { userId: 'user_1', demoInvite: true }, error: null,
  })));
  render(<App />);
  expect(await screen.findByRole('button', { name: '기존 로그인 종료 후 계속' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: '전체 메뉴' })).not.toBeInTheDocument();
});
