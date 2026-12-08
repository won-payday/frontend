import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
beforeEach(() => read.mockReset());
it('조회한 계좌 이름, 마스킹 번호 및 잔액을 표시하고 숨길 수 있다', async () => {
  read.mockResolvedValue({ accounts: [account] });
  mount();
  expect(await screen.findByText('123,456원')).toBeInTheDocument();
  expect(screen.getByText('급여통장')).toBeInTheDocument();
  expect(screen.getByText('우리 ****4821')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '잔액숨김' }));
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
