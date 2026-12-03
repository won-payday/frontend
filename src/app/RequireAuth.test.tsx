import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireAuth } from './RequireAuth';
import { SessionContext } from './SessionContext';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function TestApp({ initialEntry }: { initialEntry: string }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  return (
    <SessionContext.Provider value={{ isAuthenticated, signIn: () => setIsAuthenticated(true), signOut: () => setIsAuthenticated(false) }}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<h1>홈 화면</h1>} />
            <Route path="/payday/consent" element={<h1>동의 화면</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>
  );
}

it('로그인하지 않고 들어온 주소로 로그인 후 돌아간다', () => {
  render(<TestApp initialEntry="/payday/consent" />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'payday' } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: '1234abcd@' } });
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(screen.getByRole('heading', { name: '동의 화면' })).toBeInTheDocument();
});
