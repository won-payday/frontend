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

it('친구 버튼에 포커스가 들어오면 자동 넘김을 멈추고, 누른 뒤에도 포커스를 남은 친구 버튼에 둔다', async () => {
  renderPage();
  act(() => { screen.getByRole('button', { name: '2번째 소개 보기' }).click(); });

  act(() => { screen.getByRole('button', { name: '위비의 배분안 보기' }).focus(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(screen.getByText('푸딩의 월급 배분안')).toBeInTheDocument();

  act(() => { screen.getByRole('button', { name: '위비의 배분안 보기' }).click(); });
  expect(screen.getByText('위비의 월급 배분안')).toBeInTheDocument();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '푸딩의 배분안 보기' }));
});

it('보이지 않는 장면은 키보드로 들어갈 수 없다', () => {
  const { container } = renderPage();
  const slides = container.querySelectorAll('.tour-slide');
  expect(slides[0]).not.toHaveAttribute('inert');
  expect(slides[1]).toHaveAttribute('inert');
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

it('마지막 장면으로 이동 중 발생한 이전 위치 스크롤로 버튼 문구가 돌아가지 않는다', () => {
  const { container } = renderPage();
  const rail = container.querySelector('.tour-rail') as HTMLDivElement;
  Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 390 });
  rail.scrollTo = vi.fn();
  act(() => { screen.getByRole('button', { name: '2번째 소개 보기' }).click(); });
  act(() => { rail.scrollLeft = 390; rail.dispatchEvent(new Event('scroll')); });
  act(() => { screen.getByRole('button', { name: '다음' }).click(); });
  act(() => { rail.scrollLeft = 430; rail.dispatchEvent(new Event('scroll')); });
  expect(screen.getByRole('button', { name: '약관 동의하기' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '다음' })).not.toBeInTheDocument();
  act(() => { rail.scrollLeft = 780; rail.dispatchEvent(new Event('scroll')); });
  expect(screen.getByRole('button', { name: '약관 동의하기' })).toBeInTheDocument();
});


it('버튼으로 마지막 장면 이동 중 중간 스크롤 이벤트가 하단 버튼을 되돌리지 않는다', () => {
  const { container } = renderPage();
  const rail = container.querySelector('.tour-rail') as HTMLDivElement;
  Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 390 });
  rail.scrollTo = vi.fn();
  const button = screen.getByRole('button', { name: '다음' });
  act(() => { screen.getByRole('button', { name: '3번째 소개 보기' }).click(); });
  act(() => { rail.scrollLeft = 390; rail.dispatchEvent(new Event('scroll')); });
  expect(screen.getByRole('button', { name: '약관 동의하기' })).toBe(button);
  act(() => { rail.scrollLeft = 780; rail.dispatchEvent(new Event('scroll')); });
  expect(screen.getByRole('button', { name: '3번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
});


it('이전 이동의 scrollend가 늦게 발생해도 새 목표 장면을 유지한다', () => {
  const { container } = renderPage();
  const rail = container.querySelector('.tour-rail') as HTMLDivElement;
  Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 390 });
  rail.scrollTo = vi.fn();
  act(() => { screen.getByRole('button', { name: '2번째 소개 보기' }).click(); });
  act(() => { rail.scrollLeft = 390; rail.dispatchEvent(new Event('scroll')); });
  act(() => { screen.getByRole('button', { name: '다음' }).click(); });
  act(() => { rail.dispatchEvent(new Event('scrollend')); });
  expect(screen.getByRole('button', { name: '약관 동의하기' })).toBeInTheDocument();
  act(() => { rail.scrollLeft = 430; rail.dispatchEvent(new Event('scroll')); });
  expect(screen.getByRole('button', { name: '약관 동의하기' })).toBeInTheDocument();
  act(() => { rail.scrollLeft = 780; rail.dispatchEvent(new Event('scrollend')); });
  expect(screen.getByRole('button', { name: '3번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
});
