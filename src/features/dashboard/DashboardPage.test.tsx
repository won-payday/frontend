import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it } from 'vitest';
import type { DashboardService, Home } from '../../api/dashboard';
import { DashboardPage } from './DashboardPage';
import { createMockDashboardService, type DashboardMockScenario } from './mockDashboardService';

function StateProbe({ title }: { title: string }) {
  const location = useLocation();
  return <h1 data-state={JSON.stringify(location.state)}>{title}</h1>;
}

function renderPage(service: DashboardService, salaryPollMs?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage service={service} salaryPollMs={salaryPollMs} />} />
          <Route path="/payday" element={<StateProbe title="월급 배분 시작" />} />
          <Route path="/execution" element={<StateProbe title="계획 실행" />} />
          <Route path="/payday/intro" element={<h1>페이데이 소개</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const mock = (scenario: DashboardMockScenario) => createMockDashboardService({ scenario, delayMs: 0 });
const section = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;

it('배분 전 첫 화면: D-1과 캘린더, 아직 없는 정보 안내를 보여준다', async () => {
  renderPage(mock('first'));
  expect(await screen.findByText('내일은 월급날이에요!')).toBeInTheDocument();
  expect(screen.getByText('D-1')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '금융 캘린더' })).toBeInTheDocument();
  expect(screen.getByText('월급을 나누면 이번 달 생활비 전망을 보여드려요.')).toBeInTheDocument();
  expect(screen.getByText('아직 실행할 항목이 없어요.')).toBeInTheDocument();
  expect(screen.getByText('첫 월급을 나누면 여기에 기록돼요.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '이번 달 생활비' })).not.toBeInTheDocument();
});

it('캘린더는 만 원 단위로 실제·예정을 나눠 보여주고, 날짜를 누르면 그날 내역을 보여준다', async () => {
  const user = userEvent.setup();
  renderPage(mock('first'));
  const payday = await screen.findByRole('button', { name: /11월 25일 수요일, 예정 수입 320만/ });
  expect(within(payday).getByText('월급날')).toBeInTheDocument();
  // 같은 날 지출이 여러 건이면 화면에서 더하지 않고 건수만 보여준다(금액은 날짜별 내역에서 확인).
  const day5 = screen.getByRole('button', { name: /11월 5일 목요일/ });
  expect(day5).toHaveAccessibleName(/지출 2건/);
  expect(within(day5).getByText('2건')).toBeInTheDocument();
  expect(screen.queryByText('-56.1만')).not.toBeInTheDocument();
  expect(screen.getByText('거래 내역이 없어요.')).toBeInTheDocument();
  await user.click(payday);
  const list = screen.getByText('우리기획 월급').closest('.cal-list') as HTMLElement;
  expect(within(list).getByText('+320만')).toBeInTheDocument();
  expect(within(list).getAllByText('예정')).toHaveLength(2);
});

it('D-1 화면에서 기다리면 월급 입금을 다시 확인해 배너로 바뀌고, 캘린더 오늘이 월급날로 바뀐다', async () => {
  renderPage(createMockDashboardService({ scenario: 'first', delayMs: 0, arrivalMs: 0 }), 50);
  expect(await screen.findByText('내일은 월급날이에요!')).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' }, { timeout: 2000 })).toBeInTheDocument();
  expect(screen.queryByText('D-1')).not.toBeInTheDocument();
  const payday = await screen.findByRole('button', { name: /11월 25일 수요일, 수입 320만/ });
  expect(payday).toHaveAccessibleName(/오늘/);
});

it('월급이 들어오면 배너를 보여주고, 닫으면 작은 카드로 바뀌며 월급 나누기로 이동한다', async () => {
  const user = userEvent.setup();
  renderPage(mock('payday'));
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByText('오늘은 페이데이!')).toBeInTheDocument();
  expect(screen.getByText('우리기획에서 월급이 들어왔어요')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '배너 닫기' }));
  expect(screen.getByText('우리기획 · 월급 입금')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '월급 나누기' }));
  const page = await screen.findByRole('heading', { name: '월급 배분 시작' });
  expect(JSON.parse(page.dataset.state ?? '{}')).toEqual({ salaryId: 'P01-SAL-20261125' });
});

it('배분 기록이 있어도 현재 급여에 배분안이 없고 배분 가능하면 월급 입금 배너를 보여준다', async () => {
  const base = mock('done');
  const service: DashboardService = {
    ...base,
    getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), currentSalaryId: 'P01-SAL-20261224' }),
    getSalary: async (salaryId) => ({ ...(await base.getSalary(salaryId)), creditedDate: '2026-12-24', existingPlanId: null, eligibility: 'ELIGIBLE' }),
  };
  renderPage(service);
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '월급 배분 기록' })).toBeInTheDocument();
});

it('현재 급여에 이미 배분안이 있으면 배너 대신 D-day 카드를 보여준다', async () => {
  renderPage(mock('done'));
  expect(await screen.findByText('다음 월급날까지')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '이번 달도 수고했어요' })).not.toBeInTheDocument();
});

it('캘린더는 추정 금액을 예정과 구분해 추정으로 보여준다', async () => {
  const user = userEvent.setup();
  renderPage(mock('planned'));
  await screen.findByRole('heading', { name: '금융 캘린더' });
  await user.click(screen.getByRole('button', { name: '다음 달' }));
  const estimated = await screen.findByRole('button', { name: /12월 24일 목요일, 추정 수입 320만/ });
  expect(screen.getByRole('button', { name: /12월 5일 토요일, 예정 지출 55만/ })).toBeInTheDocument();
  await user.click(estimated);
  const list = screen.getByText('우리기획 월급').closest('.cal-tx') as HTMLElement;
  expect(within(list).getByText('추정')).toBeInTheDocument();
  expect(within(list).queryByText('예정')).not.toBeInTheDocument();
});

it('배분 후: 생활비는 서버 금액 그대로, 미실행 항목은 카드별로 보여준다', async () => {
  renderPage(mock('planned'));
  const living = await screen.findByRole('heading', { name: '이번 달 생활비' }).then((h) => h.closest('section') as HTMLElement);
  expect(within(living).getAllByText('1,068,000원')).toHaveLength(2);
  expect(await within(living).findByText('이번 달 생활비 1,700,000원 중')).toBeInTheDocument();
  expect(within(living).getByText('632,000원')).toBeInTheDocument();
  const todo = section('미실행 항목');
  expect(within(todo).getByText('3건')).toBeInTheDocument();
  expect(within(todo).getAllByText('실행 전')).toHaveLength(3);
  expect(within(todo).getAllByRole('button', { name: '이어서 실행' })).toHaveLength(2);
  expect(within(todo).getByRole('button', { name: '일정 보기' })).toBeInTheDocument();
  expect(screen.getByText('다음 월급날까지')).toBeInTheDocument();
});

it('미확인(null) 생활비 금액은 0원이 아니라 확인 필요로 표시하고 막대를 그리지 않는다', async () => {
  const base = mock('planned');
  const service: DashboardService = { ...base, getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), spentKrw: null }) };
  renderPage(service);
  const living = await screen.findByRole('heading', { name: '이번 달 생활비' }).then((h) => h.closest('section') as HTMLElement);
  expect(within(living).getByText('확인 필요')).toBeInTheDocument();
  expect(within(living).queryByText('0원')).not.toBeInTheDocument();
  expect(within(living).getByText(/일부 금액을 확인하고 있어요/)).toBeInTheDocument();
});

it('생활비 세 금액이 모두 확인된 0원이면 확인 중 안내 없이 빈 막대로 보여준다', async () => {
  const base = mock('planned');
  const service: DashboardService = { ...base, getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), reservedKrw: 0, remainingLivingKrw: 0, spentKrw: 0 }) };
  renderPage(service);
  const living = await screen.findByRole('heading', { name: '이번 달 생활비' }).then((h) => h.closest('section') as HTMLElement);
  expect(within(living).queryByText(/일부 금액을 확인하고 있어요/)).not.toBeInTheDocument();
  expect(living.querySelector('.living-bar')).toBeInTheDocument();
});

it('일부 성공은 남은 금액을, 실패는 다시 실행을 보여주고 실행 화면으로 항목 정보를 넘긴다', async () => {
  const user = userEvent.setup();
  const { unmount } = renderPage(mock('partial'));
  const partial = await screen.findByRole('article', { name: '증권계좌에 넣기 일부 성공' });
  expect(within(partial).getByText('남은 금액 150,000원')).toBeInTheDocument();
  unmount();

  renderPage(mock('failed'));
  const failed = await screen.findByRole('article', { name: '적금에 넣기 실패' });
  await user.click(within(failed).getByRole('button', { name: '다시 실행' }));
  const page = await screen.findByRole('heading', { name: '계획 실행' });
  expect(JSON.parse(page.dataset.state ?? '{}')).toEqual({ planId: 'P01-PLAN-20261125', lineId: 'L-SAVING' });
});

it('모두 실행하면 미실행 0건을 보여준다', async () => {
  renderPage(mock('done'));
  expect(await screen.findByText('미실행 항목 0건')).toBeInTheDocument();
  expect(screen.getByText('모든 항목을 실행했어요.')).toBeInTheDocument();
});

it('배분 기록을 펼치면 항목별 결과를 보여주고, 통장에 유지는 완료로 표시하지 않으며 추가 여유금은 따로 보여준다', async () => {
  const user = userEvent.setup();
  renderPage(mock('partial'));
  const history = await screen.findByRole('heading', { name: '월급 배분 기록' }).then((h) => h.closest('section') as HTMLElement);
  await user.click(await within(history).findByText('11월 25일 월급'));
  expect(await within(history).findByText('일부 성공')).toBeInTheDocument();
  const row = (label: string) => within(history).getByText(label, { selector: 'b' }).closest('.history-row') as HTMLElement;
  expect(within(row('생활비')).getByText('통장에 유지')).toBeInTheDocument();
  expect(within(row('저축')).getByText('완료')).toBeInTheDocument();
  expect(within(row('대출 추가 상환')).getByText('미실행')).toBeInTheDocument();
  expect(row('추가 여유금').closest('.history-extra')).not.toBeNull();
  expect(within(history).getByText('실제 실행 금액 550,000원')).toBeInTheDocument();
});

it('시연 초기화는 한 번 더 확인한 뒤 소개 화면으로 돌아간다', async () => {
  const user = userEvent.setup();
  renderPage(mock('done'));
  await user.click(await screen.findByRole('button', { name: '시연 초기화' }));
  await user.click(screen.getByRole('button', { name: '취소' }));
  await user.click(screen.getByRole('button', { name: '시연 초기화' }));
  await user.click(screen.getByRole('button', { name: '초기화' }));
  expect(await screen.findByRole('heading', { name: '페이데이 소개' })).toBeInTheDocument();
});

it('대시보드 조회 실패 시 다시 시도 버튼을 보여준다', async () => {
  const service: DashboardService = { ...mock('first'), getDashboard: async () => { throw new Error('fail'); } };
  renderPage(service);
  expect(await screen.findByText('대시보드를 불러오지 못했어요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
});

it('최초 설정 직후 기존 급여가 있어도 자동 배너 없이 수동 배분 버튼으로 진입한다', async () => {
  const base = mock('first');
  const service: DashboardService = {
    ...base,
    getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), currentSalaryId: null, availableSalaryId: 'OLD-SALARY' }),
  };
  const user = userEvent.setup();
  renderPage(service);
  expect(await screen.findByText('내일은 월급날이에요!')).toBeInTheDocument();
  const button = await screen.findByRole('button', { name: '기존 월급 배분하기' });
  expect(screen.queryByText('우리기획에서 월급이 들어왔어요')).not.toBeInTheDocument();
  await user.click(button);
  const page = await screen.findByRole('heading', { name: '월급 배분 시작' });
  expect(JSON.parse(page.dataset.state ?? '{}')).toEqual({ salaryId: 'OLD-SALARY' });
});

it('가용액 미확인 기존 급여는 수동 배분 진입을 허용하지 않는다', async () => {
  const base = mock('first');
  renderPage({
    ...base,
    getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), currentSalaryId: null, availableSalaryId: 'OLD-SALARY' }),
    getSalary: async (id) => ({ ...(await base.getSalary(id)), eligibility: 'UNCONFIRMED', selectableMaxKrw: null }),
  });
  expect(await screen.findByText('현재 기존 월급의 배분 가능액을 확인할 수 없어요.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '기존 월급 배분하기' })).not.toBeInTheDocument();
});

it('기존 급여 수동 배분 대기 중 신규 급여가 확인되면 자동 배너로 전환한다', async () => {
  const base = mock('first');
  let arrived = false;
  renderPage({
    ...base,
    getDashboard: async (): Promise<Home> => ({ ...(await base.getDashboard()), currentSalaryId: arrived ? 'NEW-SALARY' : null, availableSalaryId: arrived ? 'NEW-SALARY' : 'OLD-SALARY' }),
  }, 30);
  expect(await screen.findByRole('button', { name: '기존 월급 배분하기' })).toBeInTheDocument();
  arrived = true;
  expect(await screen.findByText('우리기획에서 월급이 들어왔어요')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '기존 월급 배분하기' })).not.toBeInTheDocument();
});
