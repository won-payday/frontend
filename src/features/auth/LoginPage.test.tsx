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

it('아이디에 한글을 입력하면 바로 지운다', () => {
  const userId = renderLoginForm();

  fireEvent.change(userId, { target: { value: 'pay데이' } });
  expect(userId).toHaveValue('pay');
});

it('영문과 숫자는 10자리까지만 입력한다', () => {
  const userId = renderLoginForm();

  fireEvent.change(userId, { target: { value: '페이데이payday1234' } });
  expect(userId).toHaveValue('payday1234');
});
