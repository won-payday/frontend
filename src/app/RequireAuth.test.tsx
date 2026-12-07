import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LoginRoute, RequireAuth } from './RequireAuth';
import { SessionContext } from './SessionContext';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function ConsentDestination() {
  const { search, hash } = useLocation();
  return <h1>동의 화면 {search}{hash}</h1>;
}

function TestApp({ initialEntry }: { initialEntry: string }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  return (
    <SessionContext.Provider value={{ isAuthenticated, signIn: () => setIsAuthenticated(true), signOut: () => setIsAuthenticated(false) }}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<h1>홈 화면</h1>} />
            <Route path="/payday/consent" element={<ConsentDestination />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>
  );
}

it('보호된 메뉴에서 로그인해도 홈 화면으로 이동한다', () => {
  render(<TestApp initialEntry="/payday/consent?source=menu#terms" />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: '1234abcd@' } });
  fireEvent.keyDown(password, { key: 'Enter', code: 'Enter' });

  expect(screen.getByRole('heading', { name: '홈 화면' })).toBeInTheDocument();
});

it('저장된 주소 없이 로그인하면 홈으로 이동한다', () => {
  render(<TestApp initialEntry="/login" />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'PAYDAY' } });
  const password = screen.getByLabelText('비밀번호');
  fireEvent.change(password, { target: { value: '1234abcd@' } });
  fireEvent.keyDown(password, { key: 'Enter', code: 'Enter' });

  expect(screen.getByRole('heading', { name: '홈 화면' })).toBeInTheDocument();
});
