import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiDashboardService, type DashboardService, type Home, type Salary, type Calendar } from '../../api/dashboard';
import { DashboardPage, DASHBOARD_KEY } from './DashboardPage';
import { createMockDashboardService, type DashboardMockScenario } from './mockDashboardService';

function StateProbe({ title }: { title: string }) {
  const location = useLocation();
  return <><h1 data-state={JSON.stringify(location.state)} data-search={location.search}>{title}</h1><Link to="/dashboard">대시보드로 돌아가기</Link></>;
}

function renderPage(service: DashboardService, notifications = true, preview = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000 } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage service={service} notifications={notifications} preview={preview} />} />
          <Route path="/payday" element={<StateProbe title="월급 배분 시작" />} />
          <Route path="/execution" element={<StateProbe title="계획 실행" />} />
          <Route path="/payday/intro" element={<h1>페이데이 소개</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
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
  expect(within(list).getByText('+3,200,000원')).toBeInTheDocument();
  expect(within(list).getAllByText('예정')).toHaveLength(2);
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
    getSalary: async (salaryId) => ({ ...(await base.getSalary(salaryId, undefined, true)), creditedDate: '2026-12-24', existingPlanId: null, eligibility: 'ELIGIBLE', selectableMaxKrw: 3200000 }),
  };
  renderPage(service);
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '월급 배분 기록' })).toBeInTheDocument();
});

it('대기 카드에서 기존 급여를 직접 선택하면 해당 급여 원금 화면으로 이동한다', async () => {
  const user = userEvent.setup();
  const base = mock('first');
  renderPage({ ...base, getDashboard: async () => ({ ...(await base.getDashboard()), availableSalaryId: 'previous-salary' }), getSalary: async (id) => ({ ...(await base.getSalary(id, undefined, true)), selectableMaxKrw: 400000 }) });

  const manualEntry = await screen.findByRole('button', { name: '남은 돈 나누기' });
  expect(screen.getByText('다음 월급날까지')).toBeInTheDocument();
  const card = section('다음 월급일까지 남은 돈을 나눠볼까요?');
  expect(within(card).getByText('배분 가능한 금액')).toBeInTheDocument();
  expect(within(card).getByText('400,000원')).toBeInTheDocument();
  expect(within(card).queryByText('3,200,000원')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '이번 달도 수고했어요' })).not.toBeInTheDocument();
  await user.click(manualEntry);

  const page = await screen.findByRole('heading', { name: '월급 배분 시작' });
  expect(page).toHaveAttribute('data-search', '?salaryId=previous-salary&mode=remaining');
});

it('대기 중 자동 금융 조회 없이 알림 이벤트의 캐시 무효화로 신규 급여를 표시한다', async () => {
  const base = mock('first');
  const initial = await base.getDashboard();
  vi.useFakeTimers();
  try {
    let arrived = false;
    const getDashboard = vi.fn(async () => ({ ...initial, currentSalaryId: arrived ? 'new-salary' : null, availableSalaryId: arrived ? 'new-salary' : 'previous-salary' }));
    const { client } = renderPage({ ...base, getDashboard });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.getByText('다음 월급날까지')).toBeInTheDocument();
    arrived = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(12000); });
    expect(getDashboard).toHaveBeenCalledTimes(1);
    await act(async () => {
      void client.invalidateQueries({ queryKey: DASHBOARD_KEY });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
    expect(getDashboard).toHaveBeenCalledTimes(2);
  } finally { vi.useRealTimers(); }
});

it('알림 설정이 꺼져 있어도 신규 급여는 큰 배너를 표시한다', async () => {
  renderPage(mock('payday'), false);
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
});

it.each(['new-salary', 'previous-salary'])('재진입 시 신규 급여를 확인하고 수동 급여 %s의 중복 여부를 반영한다', async (availableSalaryId) => {
  const user = userEvent.setup();
  const base = mock('done');
  let arrived = false;
  const service: DashboardService = {
    ...base,
    getDashboard: vi.fn(async () => ({ ...(await base.getDashboard()), currentSalaryId: arrived ? 'new-salary' : null, availableSalaryId: arrived ? availableSalaryId : 'previous-salary' })),
    getSalary: async (id) => ({ ...(await base.getSalary(id, undefined, true)), eligibility: 'ELIGIBLE', existingPlanId: null, selectableMaxKrw: 3200000, allocationRecommended: true, allocationRecommendationStatus: 'RECOMMENDED' }),
  };
  renderPage(service);

  const manualEntry = await screen.findByRole('button', { name: '남은 돈 나누기' });
  expect(screen.getByRole('heading', { name: '월급 배분 기록' })).toBeInTheDocument();
  await user.click(manualEntry);
  expect(service.getDashboard).toHaveBeenCalledTimes(1);
  arrived = true;
  await user.click(screen.getByRole('link', { name: '대시보드로 돌아가기' }));
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(service.getDashboard).toHaveBeenCalledTimes(2);
  expect(Boolean(screen.queryByRole('button', { name: '남은 돈 나누기' }))).toBe(availableSalaryId !== 'new-salary');
  await user.click(screen.getByRole('button', { name: '월급 나누러 가기' }));
  expect(await screen.findByRole('heading', { name: '월급 배분 시작' })).toHaveAttribute('data-search', '?salaryId=new-salary');
});

it.each([true, false])('구 응답 여부 %s에 따라 같은 currentSalaryId의 진입을 구분한다', async (legacy) => {
  const base = mock('payday');
  renderPage({
    ...base,
    getDashboard: async () => {
      const home = await base.getDashboard();
      if (legacy) delete home.availableSalaryId;
      else home.availableSalaryId = null;
      return home;
    },
  });

  if (legacy) {
    expect(await screen.findByRole('button', { name: '남은 돈 나누기' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '이번 달도 수고했어요' })).not.toBeInTheDocument();
  } else {
    expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
  }
});

const unavailableSalaries: [string, Partial<Salary>, string][] = [
  ['한도 미확인', { selectableMaxKrw: null }, '배분 한도를 아직 확인하지 못했어요.'],
  ['미확인 0원', { eligibility: 'UNCONFIRMED', selectableMaxKrw: 0 }, '배분 가능 여부를 아직 확인하지 못했어요.'],
  ['한도 0원', { selectableMaxKrw: 0 }, '이번에 배분할 수 있는 금액은 0원이에요.'],
  ['배분 가능 여부 미확인', { eligibility: 'UNCONFIRMED', selectableMaxKrw: null }, '배분 가능 여부를 아직 확인하지 못했어요.'],
];

it.each(unavailableSalaries)('%s인 기존 급여는 상태를 안내하고 배분 버튼을 표시하지 않는다', async (_, detail, message) => {
  const base = mock('first');
  const { client } = renderPage({
    ...base,
    getDashboard: async () => ({ ...(await base.getDashboard()), availableSalaryId: 'previous-salary' }),
    getSalary: async (id) => ({ ...(await base.getSalary(id, undefined, true)), ...detail }),
  });

  await waitFor(() => expect(client.getQueryState([...DASHBOARD_KEY, 'salary-recommendation', 'previous-salary'])?.status).toBe('success'));
  if (detail.selectableMaxKrw === 0 && detail.eligibility !== 'UNCONFIRMED') {
    expect(screen.queryByRole('heading', { name: '다음 월급일까지 남은 돈을 나눠볼까요?' })).not.toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  } else {
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 확인' })).toBeEnabled();
    expect(screen.queryByRole('heading', { name: '배분 가능한 금액을 확인해 주세요' })).not.toBeInTheDocument();
  }
  expect(screen.getByText('다음 월급날까지')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
});

it.each(unavailableSalaries)('%s인 신규 급여는 입금 배너와 상태를 유지하고 배분 버튼을 비활성화한다', async (_, detail, message) => {
  const user = userEvent.setup();
  const base = mock('payday');
  renderPage({ ...base, getSalary: async (id) => ({ ...(await base.getSalary(id, undefined, true)), ...detail }) });

  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '월급 나누러 가기' })).toBeDisabled();
  expect(screen.queryByText('다음 월급날까지')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '배너 닫기' }));
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '월급 나누기' })).toBeDisabled();
});

it('현재 급여에 이미 배분안이 있으면 배너 대신 D-day 카드를 보여준다', async () => {
  renderPage(mock('done'));
  // 예정일 조회 후 확정된 D-day 카드에서 검사한다(로딩 카드가 교체될 수 있다).
  await waitFor(() => {
    const card = screen.getByText('다음 월급날까지').closest('.dday-card') as HTMLElement;
    expect(within(card).getByText(/월 \d+일 예정$/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '이번 달도 수고했어요' })).not.toBeInTheDocument();
  });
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
  expect(within(living).getByText('1,068,000원')).toBeInTheDocument();
  const legendRows = Array.from(living.querySelectorAll('.living-legend .living-row'));
  expect(legendRows).toHaveLength(3);
  expect(legendRows[0]).toHaveTextContent('남은 생활비');
  expect(legendRows[0]).toHaveTextContent('1,068,000원');
  expect(legendRows.every(row => Boolean(row.querySelector('b')?.textContent))).toBe(true);
  expect(within(living).queryByText('이번 달 생활비 1,700,000원 중')).not.toBeInTheDocument();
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
  expect(screen.getByText('실행할 항목이 없어요.')).toBeInTheDocument();
});

it('배분 기록을 펼치면 항목별 결과를 보여주고, 통장에 유지는 완료로 표시하지 않으며 추가 여유금은 따로 보여준다', async () => {
  const user = userEvent.setup();
  renderPage(mock('partial'));
  const history = await screen.findByRole('heading', { name: '월급 배분 기록' }).then((h) => h.closest('section') as HTMLElement);
  await user.click(await within(history).findByText('11월 25일 월급'));
  expect(await within(history).findByText('일부 성공', { selector: '.status-chip' })).toBeInTheDocument();
  const row = (label: string) => within(history).getByText(label, { selector: 'b' }).closest('.history-row') as HTMLElement;
  expect(within(row('생활비')).getByText('통장에 유지')).toBeInTheDocument();
  expect(within(row('저축')).getByText('완료', { selector: '.status-chip' })).toBeInTheDocument();
  expect(within(row('저축')).getByText('완료', { selector: 'small' })).toBeInTheDocument();
  expect(within(row('투자')).getByText('일부 성공', { selector: 'small' })).toBeInTheDocument();
  expect(within(row('투자')).getByText('조회 기준 · 2026년 11월 25일 10:30:00')).toBeInTheDocument();
  expect(within(row('대출 추가 상환')).getByText('미실행')).toBeInTheDocument();
  expect(row('추가 여유금').closest('.history-extra')).not.toBeNull();
  expect(within(history).getByText('실제 실행 금액').parentElement!).toHaveTextContent('550,000원');
  expect(within(history).getByText('실제 실행 250,000원')).toBeInTheDocument();
  expect(within(history).getByText('미실행 잔여 150,000원')).toBeInTheDocument();
});

it('대시보드에서 시연 초기화를 제공하지 않는다', async () => {
  renderPage(mock('done'));
  await screen.findByRole('heading', { name: '금융 캘린더' });
  expect(screen.queryByRole('button', { name: '시연 초기화' })).not.toBeInTheDocument();
});

it('대시보드 조회 실패 시 다시 시도 버튼을 보여준다', async () => {
  const service: DashboardService = { ...mock('first'), getDashboard: async () => { throw new Error('fail'); } };
  renderPage(service);
  expect(await screen.findByText('대시보드를 불러오지 못했어요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
});

it.each([true, false])('이미 적용한 급여는 신규 여부 %s와 관계없이 기존 계획으로 이동한다', async (isNew) => {
  const user = userEvent.setup();
  const base = mock('payday');
  renderPage({
    ...base,
    getDashboard: async () => ({ ...(await base.getDashboard()), currentSalaryId: isNew ? 'applied-salary' : null, availableSalaryId: 'applied-salary' }),
    getSalary: async (id) => ({ ...(await base.getSalary(id, undefined, true)), existingPlanId: 'applied-plan', eligibility: 'ALREADY_PLANNED' }),
  });
  await user.click(await screen.findByRole('button', { name: '기존 배분 계획 확인하기' }));
  expect(await screen.findByRole('heading', { name: '계획 실행' })).toHaveAttribute('data-search', '?planId=applied-plan');
});

it('기존 급여 안내를 접었다가 다시 펼칠 수 있다', async () => {
  const user = userEvent.setup();
  renderPage(mock('existing'));
  const toggle = await screen.findByRole('button', { name: '기존 급여 안내 접기' });
  await user.click(toggle);
  expect(screen.getByRole('button', { name: '기존 급여 안내 펼치기' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '기존 급여 안내 펼치기' }));
  expect(screen.getByRole('button', { name: '남은 돈 나누기' })).toBeEnabled();
  expect(screen.getByText('3,100,000원')).toBeVisible();
});

it('배분 가능액 미확인 상태에서 다시 확인하면 최신 급여 한도를 표시한다', async () => {
  const user = userEvent.setup();
  const base = mock('existing');
  let confirmed = false;
  const getSalary = vi.fn(async (id: string): Promise<Salary> => ({ ...(await base.getSalary(id, undefined, true)), selectableMaxKrw: confirmed ? 400000 : null, eligibility: confirmed ? 'ELIGIBLE' : 'UNCONFIRMED' }));
  renderPage({ ...base, getSalary });
  const retry = await screen.findByRole('button', { name: '다시 확인' });
  confirmed = true;
  await user.click(retry);
  expect(await screen.findByRole('button', { name: '남은 돈 나누기' })).toBeEnabled();
  expect(screen.getByText('400,000원')).toBeInTheDocument();
  expect(getSalary).toHaveBeenCalledTimes(2);
});

it.each(['INSUFFICIENT', 'BELOW_THRESHOLD', 'INELIGIBLE'] as const)('기존 급여 미권장 %s는 D-day만 표시한다', async (status) => {
  const base = mock('existing');
  const getSalary = vi.fn(async (id: string, _signal?: AbortSignal, includeRecommendation?: boolean): Promise<Salary> => ({ ...(await base.getSalary(id, undefined, includeRecommendation)), allocationRecommended: false, allocationRecommendationStatus: status }));
  const { client } = renderPage({ ...base, getSalary });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(getSalary).toHaveBeenCalledWith(expect.any(String), expect.any(AbortSignal), true);
  expect(screen.getByText('다음 월급날까지')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '다시 확인' })).not.toBeInTheDocument();
});

it('원금 한도가 양수여도 권장 응답이 누락되면 배분 유도하지 않는다', async () => {
  const base = mock('existing');
  renderPage({ ...base, getSalary: async id => ({ ...(await base.getSalary(id)), allocationRecommended: undefined, allocationRecommendationStatus: undefined }) });
  expect(await screen.findByText('배분 권장 여부를 아직 확인하지 못했어요.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '남은 돈 나누기' })).not.toBeInTheDocument();
});

it('신규 급여는 권장 조회를 사용하면서 입금 축하 배너를 유지한다', async () => {
  const base = mock('payday');
  const getSalary = vi.fn(base.getSalary);
  renderPage({ ...base, getSalary });
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(getSalary).toHaveBeenCalledWith(expect.any(String), expect.any(AbortSignal), true);
});


it.each([false, true])('실제 API의 월별 조회를 공유하고 신규 급여 배너 여부 %s에 따라 다음 달 조회를 생략한다', async (newSalary) => {
  const base = mock('payday');
  const empty = (month: string): Calendar => ({ month, entries: [], days: [] });
  const home = await base.getDashboard();
  const getHome = vi.spyOn(apiDashboardService, 'getDashboard').mockResolvedValue({ ...home, hasPlan: false, currentSalaryId: newSalary ? home.currentSalaryId : null, availableSalaryId: newSalary ? home.availableSalaryId : null, asOf: '2026-12-25T12:00:00+09:00' });
  const getSalary = vi.spyOn(apiDashboardService, 'getSalary').mockImplementation(base.getSalary);
  const getCalendar = vi.spyOn(apiDashboardService, 'getCalendar').mockImplementation(async month => month === '2026-12' ? empty(month) : ({ ...empty(month), entries: [{ entryId: 'next', date: '2027-01-25', direction: 'IN', label: '급여 입금 예정', state: 'ESTIMATED', amountKrw: null, certainty: 'ESTIMATED' }] }));
  const getNext = vi.spyOn(apiDashboardService, 'getNextPaydayDate');
  try {
    const { client } = renderPage(apiDashboardService);
    if (newSalary) await screen.findByRole('heading', { name: '이번 달도 수고했어요' });
    else await screen.findByText('월급날까지 31일 남았어요');
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(getCalendar.mock.calls.map(([month]) => month)).toEqual(newSalary ? ['2026-12'] : ['2026-12', '2027-01']);
    expect(getNext).not.toHaveBeenCalled();
  } finally { getHome.mockRestore(); getSalary.mockRestore(); getCalendar.mockRestore(); getNext.mockRestore(); }
});


it('배분 기록 재조회 중 펼친 상세를 유지한다', async () => {
  const user = userEvent.setup();
  const base = mock('partial');
  const { client } = renderPage(base);
  const history = await screen.findByRole('heading', { name: '월급 배분 기록' }).then(h => h.closest('section') as HTMLElement);
  await user.click(await within(history).findByText('11월 25일 월급'));
  await waitFor(() => expect(within(history).getByText('실제 실행 금액').parentElement!).toHaveTextContent('550,000원'));
  const opened = within(history).getByText('11월 25일 월급').closest('details');
  expect(opened).toHaveAttribute('open');
  await act(async () => { await client.invalidateQueries({ queryKey: DASHBOARD_KEY }); });
  expect(opened).toHaveAttribute('open');
  expect(within(history).getByText('실제 실행 금액').parentElement!).toHaveTextContent('550,000원');
});


it('목업 계획을 접은 뒤 계획 확인을 다시 누르면 상세를 다시 펼친다', async () => {
  const user = userEvent.setup();
  const { container } = renderPage(mock('partial'), true, true);
  const buttons = await screen.findAllByRole('button', { name: '계획 확인' });
  await user.click(buttons[0]);
  await waitFor(() => expect(container.querySelector('.history-item')).toHaveAttribute('open'));
  const summary = container.querySelector('.history-item summary') as HTMLElement;
  await user.click(summary);
  await waitFor(() => expect(container.querySelector('.history-item')).not.toHaveAttribute('open'));
  await user.click(buttons[0]);
  await waitFor(() => expect(container.querySelector('.history-item')).toHaveAttribute('open'));
});

it('배분 기록 금융효과의 세전 세후 및 비교일을 서버 값대로 구분한다', async () => {
  const user = userEvent.setup();
  const base = mock('partial');
  renderPage({ ...base, getPlan: async (id, signal) => {
    const plan = await base.getPlan(id, signal);
    return { ...plan, latest: plan.latest.map((line, index) => index === 0 ? { ...line, effects: [
      { metric: 'GENERAL_INTEREST', label: '계약 기본이자', amountKrw: 12345, certainty: 'ESTIMATED', taxBasis: 'PRE_TAX', comparisonEndDate: '2027-01-01' },
      { metric: 'OTHER', label: '세후 예상액', amountKrw: 10000, certainty: 'CONFIRMED', taxBasis: 'AFTER_TAX', comparisonEndDate: null },
    ] } : line) };
  } });
  const history = await screen.findByRole('heading', { name: '월급 배분 기록' }).then(h => h.closest('section') as HTMLElement);
  await user.click(await within(history).findByText('11월 25일 월급'));
  await user.click(await within(history).findByText('금융 효과 확인'));
  const first = (await within(history).findByText('계약 기본이자')).closest('.history-effect-item') as HTMLElement;
  expect(within(first).getByText('12,345원')).toBeInTheDocument();
  expect(within(first).getByText('추정 · 세전')).toBeInTheDocument();
  expect(within(first).getByText('비교 기준일 2027-01-01')).toBeInTheDocument();
  const second = within(history).getByText('세후 예상액').closest('.history-effect-item') as HTMLElement;
  expect(within(second).getByText('10,000원')).toBeInTheDocument();
  expect(within(second).getByText('확인 · 세후')).toBeInTheDocument();
  expect(within(second).getByText('비교일 미확인')).toBeInTheDocument();
});


it.each([0, 1, 199_999])('신규·기존 급여의 추가 여유금 %i원은 배분 진입을 제한하지 않는다', async (surplus) => {
  const base = mock('payday');
  for (const isNew of [true, false]) {
    const view = renderPage({
      ...base,
      getDashboard: async () => ({ ...(await base.getDashboard()), currentSalaryId: isNew ? 'salary' : null, availableSalaryId: 'salary' }),
      getSalary: async id => ({ ...(await base.getSalary(id, undefined, true)), selectableMaxKrw: 250_000 + surplus,
        requiredReserveKrw: 250_000, allocatableSurplusKrw: surplus }),
    });
    expect(await screen.findByRole('button', { name: isNew ? '월급 나누러 가기' : '남은 돈 나누기' })).toBeEnabled();
    view.unmount();
  }
});

it.each([
  [{ selectableMaxKrw: 199_999, allocationRecommendationStatus: 'BELOW_THRESHOLD' }, '최소 20만원부터 배분할 수 있어요.'],
  [{ selectableMaxKrw: 250_000, requiredReserveKrw: 250_001, allocationRecommendationStatus: 'INSUFFICIENT' }, '필수 생활비와 금융 배정액을 확보하기에 월급이 부족해요.'],
  [{ allocationRecommendationStatus: 'UNCONFIRMED' }, '배분 권장 여부를 아직 확인하지 못했어요.'],
] as const)('신규 급여 미권장 상태에서도 축하 배너를 유지하고 진입을 막는다', async (detail, message) => {
  const base = mock('payday');
  renderPage({ ...base, getSalary: async id => ({ ...(await base.getSalary(id, undefined, true)), allocationRecommended: false, ...detail }) });
  expect(await screen.findByRole('heading', { name: '이번 달도 수고했어요' })).toBeInTheDocument();
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '월급 나누러 가기' })).toBeDisabled();
});

it('신규 급여의 미확인 결과를 다시 확인해 배분 진입을 복구한다', async () => {
  const user = userEvent.setup();
  const base = mock('payday');
  let confirmed = false;
  const getSalary = vi.fn(async (id: string): Promise<Salary> => ({
    ...(await base.getSalary(id, undefined, true)), allocationRecommended: confirmed,
    allocationRecommendationStatus: confirmed ? 'RECOMMENDED' : 'UNCONFIRMED',
  }));
  renderPage({ ...base, getSalary });
  const retry = await screen.findByRole('button', { name: '다시 확인' });
  confirmed = true;
  await user.click(retry);
  await waitFor(() => expect(screen.getByRole('button', { name: '월급 나누러 가기' })).toBeEnabled());
  expect(getSalary).toHaveBeenCalledTimes(2);
});
