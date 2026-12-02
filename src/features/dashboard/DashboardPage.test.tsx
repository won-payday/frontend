import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { apiClient } from '../../api/client';
import { server } from '../../test/server';
import { DashboardPage } from './DashboardPage';

// 백엔드 docs/api/examples(dashboardEmpty.json, calendar.json) 형식을 따른 화면 테스트용 데이터
const base = 'http://localhost:8080/api/v1';
const original = apiClient.defaults.baseURL;
beforeEach(() => { apiClient.defaults.baseURL = base; });
afterEach(() => { apiClient.defaults.baseURL = original; });

const ok = (data: unknown) => HttpResponse.json({ success: true, data, error: null });
const home = (currentSalaryId: string | null) => ({ hasPlan: false, reservedKrw: null, remainingLivingKrw: null, spentKrw: null, pending: [], currentSalaryId, asOf: '2026-11-25T12:00:00+09:00' });
const salary = { salaryId: 'P01-SAL-20261125', employerLabel: '우리기획', creditedAt: null, creditedDate: '2026-11-25', amountKrw: 3200000, selectableMaxKrw: null, currency: 'KRW', existingPlanId: null, eligibility: 'ELIGIBLE' };
const calendar = {
  month: '2026-11',
  entries: [],
  days: [
    { date: '2026-11-05', marker: 'OUT', entries: [{ entryId: 'A', date: '2026-11-05', direction: 'OUT', amountKrw: 561000, label: '카드 결제', state: 'POSTED', certainty: 'CONFIRMED' }] },
    { date: '2026-11-25', marker: 'IN', entries: [{ entryId: 'B', date: '2026-11-25', direction: 'IN', amountKrw: 3200000, label: '급여', state: 'POSTED', certainty: 'CONFIRMED' }] },
  ],
};

function renderPage(currentSalaryId: string | null) {
  server.use(
    http.get(`${base}/dashboard`, () => ok(home(currentSalaryId))),
    http.get(`${base}/salaries/:id`, () => ok(salary)),
    http.get(`${base}/calendar`, () => ok(calendar)),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/payday" element={<h1>월급 배분 시작</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('나누지 않은 월급이 있으면 입금 배너를 보여주고 배분 시작으로 이동한다', async () => {
  const user = userEvent.setup();
  renderPage('P01-SAL-20261125');

  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByText('오늘은 페이데이!')).toBeInTheDocument();
  expect(screen.getByText('우리기획에서 월급이 들어왔어요')).toBeInTheDocument();
  expect(screen.getByText('3,200,000')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '월급 나누러 가기' }));
  expect(screen.getByRole('heading', { name: '월급 배분 시작' })).toBeInTheDocument();
});

it('배너를 닫으면 작은 카드로 바뀐다', async () => {
  const user = userEvent.setup();
  renderPage('P01-SAL-20261125');

  await user.click(await screen.findByRole('button', { name: '배너 닫기' }));
  expect(screen.queryByRole('heading', { name: '이번 달도 수고했어요' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '월급 나누기' })).toBeInTheDocument();
});

it('입금 전에는 D-day 카드를 보여준다', async () => {
  renderPage(null);
  expect(await screen.findByText('다음 월급날까지')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '월급 나누러 가기' })).not.toBeInTheDocument();
});

it('캘린더에 서버 거래를 날짜별로 표시하고 날짜를 누르면 내역을 보여준다', async () => {
  const user = userEvent.setup();
  renderPage('P01-SAL-20261125');

  expect(await screen.findByText('2026년 11월')).toBeInTheDocument();
  const payday = await screen.findByRole('button', { name: /11월 25일 수요일, 수입 320만, 오늘, 월급일/ });
  expect(payday).toHaveAttribute('aria-pressed', 'true');

  await user.click(screen.getByRole('button', { name: /11월 5일 목요일, 지출 56.1만/ }));
  const list = screen.getByText('11월 5일 목요일').closest('.cal-list') as HTMLElement;
  expect(within(list).getByText('카드 결제')).toBeInTheDocument();
  expect(within(list).getByText('-56.1만')).toBeInTheDocument();
});

it('캘린더 조회에 실패하면 다시 시도 버튼을 보여준다', async () => {
  renderPage(null);
  server.use(http.get(`${base}/calendar`, () => HttpResponse.json({ success: false, data: null, error: { message: '실패' } })));
  expect(await screen.findByText('캘린더를 불러오지 못했어요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
});
