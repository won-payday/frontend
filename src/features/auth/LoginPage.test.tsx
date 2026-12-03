import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

it('아이디를 대문자 영문 10자까지만 받는다', () => {
  const userId = renderLoginForm();

  fireEvent.change(userId, { target: { value: 'u1가-abcdefghijk' } });

  expect(userId).toHaveValue('UABCDEFGHI');
  expect(userId).toHaveAttribute('maxlength', '10');
});

it('비밀번호 글자 수를 표시하고 전체 삭제할 수 있다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'payday' } });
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
  fireEvent.change(userId, { target: { value: 'payday' } });
  fireEvent.change(password, { target: { value: 'wrong-password' } });
  password.focus();
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(userId).toHaveValue('PAYDAY');
  expect(password).toHaveValue('wrong-password');
  expect(password).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.');
  expect(password).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(password, { target: { value: 'another-password' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
