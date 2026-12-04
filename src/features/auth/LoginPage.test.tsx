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

it.each(['payday', 'PAY-가1', 'ABCDEFGHIJK'])('조건에 맞지 않는 아이디 %s를 유지하고 로그인을 막는다', (value) => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: '1234abcd@' } });

  expect(userId).toHaveValue(value);
  expect(screen.getByRole('alert')).toHaveTextContent('아이디는 대문자 영문으로 최대 10자까지 입력해 주세요.');
  expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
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
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(userId).toHaveValue('PAYDAY');
  expect(password).toHaveValue('wrong-password');
  expect(password).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.');
  expect(password).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(password, { target: { value: 'retry-password' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
