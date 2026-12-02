import { act, render, screen } from '@testing-library/react';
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
