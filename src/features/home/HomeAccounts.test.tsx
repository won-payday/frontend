import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { SessionContext } from '../../app/SessionContext';
import { getHomeAccounts } from '../../api/home';
import { BankHomePage } from './BankHomePage';

vi.mock('../../api/home', () => ({ getHomeAccounts: vi.fn() }));
const read = vi.mocked(getHomeAccounts);
const account = { productName: '급여통장', maskedNumber: '****4821', balanceKrw: 123456, asOf: '2026-12-08T00:00:00+09:00' };
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><SessionContext.Provider value={{ isAuthenticated: true, liveAuth: true, userId: 'test-user', signIn: vi.fn(), signOut: vi.fn() }}><MemoryRouter><BankHomePage /></MemoryRouter></SessionContext.Provider></QueryClientProvider>);
}
function dispatchBannerPointer(target: HTMLElement, type: 'pointerover' | 'pointerout', pointerType: 'mouse' | 'touch') {
  const event = new MouseEvent(type, { bubbles: true, relatedTarget: null });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  fireEvent(target, event);
}

beforeEach(() => read.mockReset());
it('조회한 계좌 이름, 마스킹 번호 및 잔액을 표시하고 숨길 수 있다', async () => {
  read.mockResolvedValue({ accounts: [account] });
  mount();
  expect(await screen.findByText('123,456원')).toBeInTheDocument();
  expect(screen.getByText('급여통장')).toBeInTheDocument();
  expect(screen.getByText('우리 ****4821')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '잔액숨김' }));
  expect(screen.getByRole('button', { name: '잔액보기' })).not.toHaveAttribute('aria-pressed');
  expect(screen.getByText('•••••••원')).toBeInTheDocument();
  expect(screen.queryByText('123,456원')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '잔액보기' }));
  expect(screen.getByText('123,456원')).toBeInTheDocument();
});
it('실패 후 재시도하고 빈 계좌를 명확히 표시한다', async () => {
  read.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ accounts: [] });
  mount();
  expect(await screen.findByText('계좌 정보를 불러오지 못했어요.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('보유한 입출금 계좌가 없어요.')).toBeInTheDocument();
});
it('미확인 잔액을 0원으로 바꾸지 않는다', async () => {
  read.mockResolvedValue({ accounts: [{ ...account, balanceKrw: null }] });
  mount();
  expect(await screen.findByText('잔액 미확인')).toBeInTheDocument();
});
it('실제 0원과 조회 중 상태를 구분한다', async () => {
  let resolve!: (value: Awaited<ReturnType<typeof getHomeAccounts>>) => void;
  read.mockReturnValue(new Promise(r => { resolve = r; }));
  mount();
  expect(screen.getByText('계좌 정보를 불러오는 중이에요.')).toBeInTheDocument();
  resolve({ accounts: [{ ...account, balanceKrw: 0 }] });
  expect(await screen.findByText('0원')).toBeInTheDocument();
});
it('일시정지 후 재생 아이콘 내부가 채워진다', () => {
  read.mockResolvedValue({ accounts: [] });
  mount();
  fireEvent.click(screen.getByRole('button', { name: '이벤트 자동 넘김 정지' }));
  const play = screen.getByRole('button', { name: '이벤트 자동 넘김 재생' });
  expect(play.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
  expect(within(play).queryByText('재생')).not.toBeInTheDocument();
});

it('배너 이미지 오류가 다음 이벤트에 전파되지 않는다', () => {
  read.mockResolvedValue({ accounts: [] });
  mount();
  fireEvent.error(screen.getByRole('img', { name: '이번 월급, 어떻게 나눌까?' }));
  expect(screen.getByRole('img', { name: '이번 월급, 어떻게 나눌까? 이미지 위치' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '다음 이벤트' }));
  expect(screen.getByRole('img', { name: '아이유 탁상용 캘린더 증정' })).toHaveAttribute('src', '/payday/iu-calender.png');
});

it('새 안내가 표시되면 이전 안내 타이머를 교체한다', () => {
  vi.useFakeTimers();
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    fireEvent.click(screen.getByRole('button', { name: '홈계좌설정' }));
    act(() => { vi.advanceTimersByTime(1800); });
    fireEvent.click(screen.getByRole('button', { name: '전체계좌보기' }));
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByText('전체 계좌 보기 기능은 이 화면에서 제공하지 않아요.')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1800); });
    expect(screen.queryByText('전체 계좌 보기 기능은 이 화면에서 제공하지 않아요.')).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it('백그라운드에서는 이벤트를 넘기지 않고 복귀 후 8초부터 다시 시작한다', () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    const banner = screen.getByRole('region', { name: '이벤트 및 추천 서비스' });
    act(() => { vi.advanceTimersByTime(4000); });
    hidden.mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    act(() => { vi.advanceTimersByTime(16000); });
    expect(banner).toHaveAttribute('data-event', 'payday');
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    act(() => { vi.advanceTimersByTime(7999); });
    expect(banner).toHaveAttribute('data-event', 'payday');
    act(() => { vi.advanceTimersByTime(1); });
    expect(banner).toHaveAttribute('data-event', 'calendar');
  } finally {
    hidden.mockRestore();
    vi.useRealTimers();
  }
});

it('수동 이벤트 이동 후 자동 전환 시간을 다시 시작한다', () => {
  vi.useFakeTimers();
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    const banner = screen.getByRole('region', { name: '이벤트 및 추천 서비스' });
    act(() => { vi.advanceTimersByTime(7000); });
    fireEvent.click(screen.getByRole('button', { name: '다음 이벤트' }));
    act(() => { vi.advanceTimersByTime(7999); });
    expect(banner).toHaveAttribute('data-event', 'calendar');
    act(() => { vi.advanceTimersByTime(1); });
    expect(banner).toHaveAttribute('data-event', 'payday');
  } finally { vi.useRealTimers(); }
});

it('마우스 탐색 중에는 자동 전환을 일시정지한다', () => {
  vi.useFakeTimers();
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    const banner = screen.getByRole('region', { name: '이벤트 및 추천 서비스' });
    dispatchBannerPointer(banner, 'pointerover', 'mouse');
    act(() => { vi.advanceTimersByTime(16000); });
    expect(banner).toHaveAttribute('data-event', 'payday');
    dispatchBannerPointer(banner, 'pointerout', 'mouse');
    act(() => { vi.advanceTimersByTime(8000); });
    expect(banner).toHaveAttribute('data-event', 'calendar');
  } finally { vi.useRealTimers(); }
});

it('모션 감소 설정에서는 자동 전환을 기본 정지한다', () => {
  vi.useFakeTimers();
  const match = vi.fn((query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)', media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  vi.stubGlobal('matchMedia', match);
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    const banner = screen.getByRole('region', { name: '이벤트 및 추천 서비스' });
    expect(screen.getByRole('button', { name: '이벤트 자동 넘김 재생' })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(16000); });
    expect(banner).toHaveAttribute('data-event', 'payday');
    const play = screen.getByRole('button', { name: '이벤트 자동 넘김 재생' });
    const matches = vi.spyOn(play, 'matches').mockReturnValue(true);
    try {
      act(() => play.focus());
      fireEvent.click(play);
      expect(play).toHaveFocus();
      act(() => { vi.advanceTimersByTime(8000); });
      expect(banner).toHaveAttribute('data-event', 'calendar');
    } finally { matches.mockRestore(); }
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it('터치로 배너를 수동 이동해도 자동 전환을 유지한다', () => {
  vi.useFakeTimers();
  try {
    read.mockResolvedValue({ accounts: [] });
    mount();
    const banner = screen.getByRole('region', { name: '이벤트 및 추천 서비스' });
    dispatchBannerPointer(banner, 'pointerover', 'touch');
    fireEvent.click(screen.getByRole('button', { name: '다음 이벤트' }));
    act(() => { vi.advanceTimersByTime(8000); });
    expect(banner).toHaveAttribute('data-event', 'payday');
  } finally { vi.useRealTimers(); }
});
