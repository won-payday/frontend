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

it('로그인하지 않고 들어온 주소로 로그인 후 돌아간다', () => {
  render(<TestApp initialEntry="/payday/consent?source=menu#terms" />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'payday' } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: '1234abcd@' } });
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(screen.getByRole('heading', { name: '동의 화면 ?source=menu#terms' })).toBeInTheDocument();
});

it('저장된 주소 없이 로그인하면 홈으로 이동한다', () => {
  render(<TestApp initialEntry="/login" />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });

  fireEvent.change(screen.getByRole('textbox', { name: '아이디' }), { target: { value: 'payday' } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: '1234abcd@' } });
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(screen.getByRole('heading', { name: '홈 화면' })).toBeInTheDocument();
});
