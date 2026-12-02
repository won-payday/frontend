import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PaydayTourPage } from './PaydayTourPage';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/payday/tour']}>
      <Routes>
        <Route path="/payday/tour" element={<PaydayTourPage />} />
        <Route path="/payday/consent" element={<h1>약관 동의</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

it('첫 장면에서 월급 입금 알림과 입금 카드를 보여준다', () => {
  renderPage();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('월급이 들어오면먼저 알려드려요');
  expect(screen.getByRole('img', { name: '월급 입금 알림 미리보기: 월급이 입금됐어요, 3,200,000원' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '1번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
});

it('점을 누르면 해당 장면으로 바뀌고, 실행 장면은 하나씩 완료된다', async () => {
  renderPage();
  act(() => { screen.getByRole('button', { name: '3번째 소개 보기' }).click(); });
  expect(screen.getByRole('button', { name: '3번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
  expect(screen.getByText('실행 완료', { exact: false })).toHaveTextContent('실행 완료 0 / 2건');

  await act(async () => { await vi.advanceTimersByTimeAsync(1450); });
  expect(screen.getByText('실행 완료', { exact: false })).toHaveTextContent('실행 완료 1 / 2건');
  await act(async () => { await vi.advanceTimersByTimeAsync(1450); });
  expect(screen.getByText('실행 완료', { exact: false })).toHaveTextContent('실행 완료 2 / 2건');
});

it('친구를 누르면 그 친구의 배분안을 보여준다', () => {
  renderPage();
  act(() => { screen.getByRole('button', { name: '2번째 소개 보기' }).click(); });
  expect(screen.getByText('푸딩의 월급 배분안')).toBeInTheDocument();

  act(() => { screen.getByRole('button', { name: '위비의 배분안 보기' }).click(); });
  expect(screen.getByText('위비의 월급 배분안')).toBeInTheDocument();
});

it('다음을 눌러 마지막 장면까지 가면 약관 동의하기로 바뀌고 동의 화면으로 이동한다', () => {
  renderPage();
  expect(screen.queryByRole('button', { name: '약관 동의하기' })).not.toBeInTheDocument();

  act(() => { screen.getByRole('button', { name: '다음' }).click(); });
  expect(screen.getByRole('button', { name: '2번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
  act(() => { screen.getByRole('button', { name: '다음' }).click(); });
  expect(screen.getByRole('button', { name: '3번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
  expect(screen.queryByRole('button', { name: '다음' })).not.toBeInTheDocument();

  act(() => { screen.getByRole('button', { name: '약관 동의하기' }).click(); });
  expect(screen.getByRole('heading', { name: '약관 동의' })).toBeInTheDocument();
});
