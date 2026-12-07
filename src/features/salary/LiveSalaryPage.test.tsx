import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { apiDashboardService, type Salary } from '../../api/dashboard';
import { LiveSalaryPage } from './LiveSalaryPage';

afterEach(() => vi.restoreAllMocks());

function renderSalary(detail: Partial<Salary>) {
  vi.spyOn(apiDashboardService, 'getSalary').mockResolvedValue({
    salaryId: 'salary', employerLabel: '우리기획', creditedAt: null, creditedDate: '2026-12-07',
    amountKrw: 1000000, selectableMaxKrw: 1000000, currency: 'KRW', existingPlanId: null,
    eligibility: 'ELIGIBLE', ...detail,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/payday?salaryId=salary']}><LiveSalaryPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each<[Partial<Salary>, string]>([
  [{ eligibility: 'UNCONFIRMED', selectableMaxKrw: null }, '배분할 수 있는 금액을 확인하지 못했어요.'],
  [{ eligibility: 'UNAVAILABLE', selectableMaxKrw: 0 }, '이번에 배분할 수 있는 금액은 0원이에요.'],
])('API-13 한도 상태를 구분한다 (%j)', async (detail, message) => {
  renderSalary(detail);
  expect(await screen.findByText(message)).toBeInTheDocument();
});

it('기적용 급여를 기존 계획 확인 경로에 연결한다', async () => {
  renderSalary({ eligibility: 'ALREADY_PLANNED', selectableMaxKrw: null, existingPlanId: 'plan/1' });
  expect(await screen.findByRole('link', { name: '기존 배분 계획 확인하기' })).toHaveAttribute('href', '/execution?planId=plan%2F1');
});
