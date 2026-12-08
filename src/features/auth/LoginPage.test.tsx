import { act, fireEvent, render, screen } from '@testing-library/react';
import { delay, http } from 'msw';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { SessionContext } from '../../app/SessionContext';
import { server } from '../../test/server';
import { LoginPage } from './LoginPage';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('시작 화면을 1.5초 동안 보여 준 뒤 로그인 화면으로 바꾼다', () => {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );

  expect(screen.getByRole('status', { name: '우리WON뱅킹 시작 화면' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '아이디 로그인' })).not.toBeInTheDocument();

  act(() => {
    vi.advanceTimersByTime(1499);
  });
  expect(screen.getByRole('status', { name: '우리WON뱅킹 시작 화면' })).toBeInTheDocument();

  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(screen.queryByRole('status', { name: '우리WON뱅킹 시작 화면' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '아이디 로그인' })).toBeInTheDocument();
});

function renderLoginForm() {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
  act(() => {
    vi.advanceTimersByTime(1500);
  });
  return screen.getByRole('textbox', { name: '아이디' });
}

it('아이디에는 영문 대문자와 숫자만 남기고 한글·기호는 입력하지 않는다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'pay-가1 day' } });

  expect(userId).toHaveValue('PAY1DAY');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('소문자를 대문자로 바꾸고 영문·숫자 10자까지만 받는다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: '가나다라마바사아자차payday123456XYZ' } });

  expect(userId).toHaveValue('PAYDAY1234');
  expect(userId).not.toHaveAttribute('maxLength');
  expect(userId).toHaveAttribute('autocapitalize', 'characters');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('아이디를 중간에 입력해도 정제 후 커서 위치를 유지한다', () => {
  const userId = renderLoginForm();
  userId.focus();
  fireEvent.change(userId, { target: { value: 'PAYDAY', selectionStart: 1, selectionEnd: 1 } });
  fireEvent.change(userId, { target: { value: 'PxAYDAY', selectionStart: 2, selectionEnd: 2 } });

  expect(userId).toHaveValue('PXAYDAY');
  expect(userId).toHaveFocus();
  expect((userId as HTMLInputElement).selectionStart).toBe(2);
});

it.each(['Abcd12! 가', '1234567890123456'])('조건에 맞지 않는 비밀번호 %s를 그대로 둔다', (value) => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value } });

  expect(password).toHaveValue(value);
  expect(screen.getByRole('alert')).toHaveTextContent('비밀번호는 영문·숫자·특수문자 8~15자로 입력해 주세요.');
  expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
});

it('비밀번호 글자 수를 표시하고 전체 삭제할 수 있다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: 'Abcd!' } });

  expect(screen.getByText('5자')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 전체 삭제' }));

  expect(password).toHaveValue('');
  expect(screen.queryByText('5자')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '비밀번호 전체 삭제' })).not.toBeInTheDocument();
});

it('로그인 실패 시 입력값과 포커스를 유지하고 입력칸 아래에 안내한다', () => {
  const userId = renderLoginForm();
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  fireEvent.change(password, { target: { value: 'wrong-password' } });
  password.focus();
  const form = password.closest('form');
  if (!form) throw new Error('로그인 폼을 찾을 수 없습니다.');
  fireEvent.submit(form);

  expect(userId).toHaveValue('PAYDAY');
  expect(password).toHaveValue('wrong-password');
  expect(password).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.');
  expect(password).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(password, { target: { value: 'retry-password' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

function SignupProbe() {
  const { pathname, search } = useLocation();
  return <p>회원가입 화면 {pathname}{search}</p>;
}

function renderWithSignupRoute(initialEntry: InitialEntry = '/login', liveAuth = false) {
  render(
    <SessionContext.Provider value={{ isAuthenticated: false, liveAuth, signIn: vi.fn(), signOut: vi.fn() }}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupProbe />} />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
}

it('회원가입 링크를 보여 주고 누르면 회원가입 화면으로 이동한다', () => {
  renderWithSignupRoute();
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  expect(screen.getByText('처음이신가요?')).toBeInTheDocument();
  const link = screen.getByRole('link', { name: '회원가입' });
  expect(link).toHaveAttribute('href', '/signup');
  fireEvent.click(link);

  expect(screen.getByText('회원가입 화면 /signup')).toBeInTheDocument();
});

it('주소에 ?mock= 값이 있으면 회원가입 화면 주소에도 유지한다', () => {
  renderWithSignupRoute('/login?mock=disabled');
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.click(screen.getByRole('link', { name: '회원가입' }));

  expect(screen.getByText('회원가입 화면 /signup?mock=disabled')).toBeInTheDocument();
});

it('회원가입 화면에서 돌아오면(skipSplash) 시작 화면 없이 바로 로그인 폼을 보여 준다', () => {
  renderWithSignupRoute({ pathname: '/login', state: { skipSplash: true } });

  expect(screen.queryByRole('status', { name: '우리WON뱅킹 시작 화면' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '아이디 로그인' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '아이디' })).toBeInTheDocument();
});

it('로그인 요청 중에는 회원가입 링크를 비활성으로 표시하고 이동하지 않는다', async () => {
  const base = 'http://localhost:8080/api/v1';
  const originalBaseURL = apiClient.defaults.baseURL;
  apiClient.defaults.baseURL = base;
  server.use(http.post(base + '/auth/login', async () => {
    await delay('infinite');
    return new Response(null);
  }));
  try {
    renderWithSignupRoute('/login', true);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'PAYDAY' } });
    const password = screen.getByLabelText('비밀번호');
    fireEvent.change(password, { target: { value: 'secret-pass' } });
    fireEvent.submit(password.closest('form') as HTMLFormElement);

    expect(password.closest('form')).toHaveAttribute('aria-busy', 'true');
    const status = screen.getByRole('status', { name: '로그인 진행 상태' });
    expect(status).toHaveTextContent('로그인 중…');
    expect(status.closest('[aria-busy="true"]')).toBeNull();
    expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
    const link = screen.getByRole('link', { name: '회원가입' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(link);

    expect(screen.getByRole('heading', { name: '아이디 로그인' })).toBeInTheDocument();
    expect(screen.queryByText(/회원가입 화면/)).not.toBeInTheDocument();
  } finally {
    apiClient.defaults.baseURL = originalBaseURL;
  }
});

it('다른 로그인 방법 안내는 다시 누르면 만료 시간이 초기화되고 뒤로가기 시 제거된다', () => {
  renderLoginForm();
  const message = '현재 다른 로그인 방법을 제공하지 않습니다.';
  const button = screen.getByRole('button', { name: '다른 방법으로 로그인' });
  fireEvent.click(button);
  expect(screen.getByText(message)).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(800); });
  fireEvent.click(button);
  act(() => { vi.advanceTimersByTime(200); });
  expect(screen.getByText(message)).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(800); });
  expect(screen.queryByText(message)).not.toBeInTheDocument();
  fireEvent.click(button);
  fireEvent.click(screen.getByRole('button', { name: '뒤로가기' }));
  act(() => { vi.advanceTimersByTime(1500); });
  expect(screen.queryByText(message)).not.toBeInTheDocument();
});

it('비밀번호 표시를 전환하고 입력 영역을 벗어나면 다시 숨긴다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: '1234abcd@' } });
  const toggle = screen.getByRole('button', { name: '비밀번호 표시' });
  fireEvent.click(toggle);
  expect(password).toHaveAttribute('type', 'text');
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  fireEvent.blur(toggle, { relatedTarget: userId });
  expect(password).toHaveAttribute('type', 'password');
  expect(password).toHaveValue('1234abcd@');
});

it('아이디 입력 후 Enter로 비밀번호 입력칸에 이동한다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  fireEvent.keyDown(userId, { key: 'Enter' });
  expect(screen.getByLabelText('비밀번호')).toHaveFocus();
});

it('로그인 비밀번호를 모두 지운 뒤 다시 입력하면 숨김 상태를 유지한다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: '1234abcd@' } });
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 표시' }));
  fireEvent.change(password, { target: { value: '' } });
  expect(password).toHaveAttribute('type', 'password');
  expect(password).toHaveAttribute('autocapitalize', 'none');
  fireEvent.change(password, { target: { value: '1234abcd@' } });
  expect(password).toHaveAttribute('type', 'password');
});


it('로그인 입력 정보를 하나의 그룹으로 제공하고 안내를 유지한다', () => {
  const userId = renderLoginForm();
  const group = screen.getByRole('group', { name: '로그인 정보' });
  expect(group).toContainElement(userId);
  expect(group).toContainElement(screen.getByLabelText('비밀번호'));
  expect(group).not.toContainElement(screen.getByRole('button', { name: '로그인' }));
  expect(screen.getByRole('heading', { name: '아이디 로그인' })).toBeInTheDocument();
});


it('로그인 화면에 우리WON뱅킹 브랜드를 표시한다', () => {
  renderLoginForm();
  expect(screen.getByText('우리WON뱅킹')).toBeInTheDocument();
  expect(screen.getByText('현재 아이디·비밀번호 찾기는 지원하지 않아요.')).toBeInTheDocument();
});
