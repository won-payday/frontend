import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Calendar, CalendarEntry, DashboardService } from '../../api/dashboard';
import { FinancialCalendar } from './FinancialCalendar';

const today = '2026-12-07';
const asOf = '2026-12-07T12:00:00+09:00';

function calendar(entries: CalendarEntry[]): Calendar {
  const dates = [...new Set(entries.map(e => e.date))];
  return { month: '2026-12', entries, days: dates.map(date => {
    const items = entries.filter(e => e.date === date);
    return { date, marker: items.some(e => e.direction === 'IN') ? 'IN' : 'OUT', entries: items };
  }) };
}

function service(getCalendar: DashboardService['getCalendar']): DashboardService {
  const unused = async () => { throw new Error('unexpected call'); };
  return { getCalendar, getDashboard: unused, getSalary: unused, getHistory: unused, getPlan: unused, getNextPaydayDate: unused };
}

function mount(client: QueryClient, api: DashboardService) {
  return render(<QueryClientProvider client={client}><FinancialCalendar today={today} asOf={asOf} paydays={[]} service={api} /></QueryClientProvider>);
}

const entry = (patch: Partial<CalendarEntry>): CalendarEntry => ({
  entryId: 'salary', date: '2026-12-24', direction: 'IN', amountKrw: null,
  label: '급여 입금 예정', state: 'ESTIMATED', certainty: 'ESTIMATED', ...patch,
});

it('서버 급여 일정은 월급날로 표시하고 만기금은 급여로 표시하지 않는다', async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mount(client, service(async () => calendar([
    entry({}),
    entry({ entryId: 'actual', date: '2026-12-07', label: '급여 입금', state: 'POSTED', certainty: 'CONFIRMED', amountKrw: 3200000 }),
    entry({ entryId: 'maturity', date: '2026-12-25', label: '예적금 만기금 지급 예정', state: 'SCHEDULED', certainty: 'CONFIRMED', amountKrw: 1200000 }),
  ])));
  const payday = await screen.findByRole('button', { name: /12월 24일 목요일.*금액 확인 중.*월급일/ });
  expect(within(payday).getByText('월급날')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /12월 7일 월요일.*월급일/ })).toBeInTheDocument();
  expect(within(screen.getByRole('button', { name: /12월 25일 금요일/ })).queryByText('월급날')).not.toBeInTheDocument();
  await user.click(payday);
  expect(screen.getByText('급여 입금 예정')).toBeInTheDocument();
  expect(screen.getByText('금액 확인 중')).toBeInTheDocument();
  expect(within(screen.getByText('급여 입금 예정').closest('.cal-tx') as HTMLElement).getByText('추정')).toBeInTheDocument();
});

it('0원, 작은 양수, 미확인 및 실제 거래의 미확인 분류를 구분한다', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mount(client, service(async () => calendar([
    entry({ entryId: 'zero', date: today, label: '확인된 0원', amountKrw: 0, state: 'SCHEDULED', certainty: 'CONFIRMED' }),
    entry({ entryId: 'small', date: today, label: '소액 출금', direction: 'OUT', amountKrw: 100, state: 'POSTED', certainty: 'UNKNOWN' }),
    entry({ entryId: 'unknown', date: today, label: '미확인 예정', direction: 'OUT', state: 'ESTIMATED', certainty: 'UNKNOWN' }),
  ])));
  expect(await screen.findByText('확인된 0원')).toBeInTheDocument();
  expect(within(screen.getByText('확인된 0원').closest('.cal-tx') as HTMLElement).getByText('+0원')).toBeInTheDocument();
  expect(within(screen.getByText('소액 출금').closest('.cal-tx') as HTMLElement).getByText('-100원')).toBeInTheDocument();
  expect(within(screen.getByText('소액 출금').closest('.cal-tx') as HTMLElement).getByText('확인 필요')).toBeInTheDocument();
  expect(within(screen.getByText('미확인 예정').closest('.cal-tx') as HTMLElement).getByText('금액 확인 중')).toBeInTheDocument();
});

it('금융 기준시각이 같아도 재진입 시 최신 캘린더를 조회한다', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000 } } });
  const getCalendar = vi.fn<DashboardService['getCalendar']>()
    .mockResolvedValueOnce(calendar([entry({ date: today, label: '자동이체 예정', direction: 'OUT', amountKrw: 100000, state: 'SCHEDULED' })]))
    .mockResolvedValueOnce(calendar([entry({ date: today, label: '대출 상환', direction: 'OUT', amountKrw: 100000, state: 'POSTED', certainty: 'CONFIRMED' })]));
  const api = service(getCalendar);
  const first = mount(client, api);
  expect(await screen.findByText('자동이체 예정')).toBeInTheDocument();
  first.unmount();
  mount(client, api);
  expect(await screen.findByText('대출 상환')).toBeInTheDocument();
  expect(screen.queryByText('자동이체 예정')).not.toBeInTheDocument();
  expect(getCalendar).toHaveBeenCalledTimes(2);
});

it('조회 실패는 빈 거래 목록으로 대체하지 않고 재시도한다', async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const getCalendar = vi.fn<DashboardService['getCalendar']>().mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(calendar([]));
  mount(client, service(getCalendar));
  expect(await screen.findByText('캘린더를 불러오지 못했어요.')).toBeInTheDocument();
  expect(screen.queryByText('거래 내역이 없어요.')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  await waitFor(() => expect(screen.getByText('거래 내역이 없어요.')).toBeInTheDocument());
});


it('다른 날짜나 월을 선택한 후 오늘로 돌아갈 수 있다', async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const load = vi.fn(async (month: string): Promise<Calendar> => ({ month, entries: [], days: [] }));
  mount(client, service(load));
  await user.click(await screen.findByRole('button', { name: '다음 달' }));
  await waitFor(() => expect(load).toHaveBeenCalledWith('2027-01', expect.any(AbortSignal)));
  await user.click(screen.getByRole('button', { name: '오늘' }));
  expect(await screen.findByRole('button', { name: /12월 7일 월요일.*오늘/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: '오늘', exact: true })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('button', { name: '오늘', exact: true })).toHaveFocus();
});
