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
  expect(screen.queryByRole('button', { name: '로그인' })).not.toBeInTheDocument();
});

it('비밀번호 글자 수를 표시하고 전체 삭제할 수 있다', () => {
  const userId = renderLoginForm();
  fireEvent.change(userId, { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: 'Abcd!' } });

  expect(screen.getByText('5자')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '로그인' })).not.toBeInTheDocument();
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
