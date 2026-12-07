import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

it('로그인하지 않아도 /signup에서는 로그인 화면으로 보내지 않고 회원가입 화면을 보여 준다', () => {
  window.history.replaceState(null, '', '/signup');
  render(<App />);

  expect(screen.getByRole('heading', { name: '회원가입' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/signup');
  expect(screen.queryByRole('status', { name: '우리WON뱅킹 시작 화면' })).not.toBeInTheDocument();
});
