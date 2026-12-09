import { nextDemoPayday, scheduledPayday } from '../onboarding/demoSchedule';
import type { PayrollSuggestion } from '../../api/onboarding';
import { confirmedPayout, demoMaturity } from '../onboarding/demoMaturity';
import type { Calendar, CalendarEntry, DashboardService, ExecutionReceipt, History, Home, PendingAction, PlanDetail, PlanLine, Salary } from '../../api/dashboard';

/**
 * API-13, 24~27 Mock (12/3 화면 시연용). 형식은 OpenAPI와 같고 금액은 시연 HTML(목업) 흐름에 맞춘 예시다.
 * 실제 API가 준비되면 DashboardPage의 기본 서비스를 apiDashboardService로 바꾼다.
 * 주소 뒤에 ?mock=시나리오 를 붙여 상태를 바꿔볼 수 있다.
 * - first(기본): 첫 설정 직후, 배분 계획 없음 · 내일 월급날(D-1).
 *   다음 담당 화면(월급 알림·배분 시작)으로 이 상태 그대로 넘기기로 해서, 시연에서는 D-1에 머문다.
 *   월급 입금 배너는 ?mock=payday 로 확인한다. (arrivalMs를 주면 그 시간 뒤 월급이 들어온 상태로 바뀐다. 테스트용)
 * - existing: 최초 설정 이전 입금된 미배분 급여
 * - payday: 월급이 들어왔고 아직 나누지 않음(월급 입금 배너)
 * - planned: 배분 계획 적용 후 아직 실행 전
 * - partial: 일부 실행(증권계좌 일부 성공)
 * - failed: 적금 이체 실패
 * - done: 모든 항목 실행 완료
 */
export type DashboardMockScenario = 'first' | 'existing' | 'payday' | 'planned' | 'partial' | 'failed' | 'done';

const SCENARIOS: DashboardMockScenario[] = ['first', 'existing', 'payday', 'planned', 'partial', 'failed', 'done'];

export function readDashboardScenario(search: string, fallback: DashboardMockScenario = 'first'): DashboardMockScenario {
  const value = new URLSearchParams(search).get('mock');
  return SCENARIOS.find((item) => item === value) ?? fallback;
}

const SALARY_ID = 'P01-SAL-20261125';
const PLAN_ID = 'P01-PLAN-20261125';
const pad = (n: number) => String(n).padStart(2, '0');

// 11월 1~23일 생활비 지출(만 원 단위로 목업 캘린더와 같은 값)
const NOVEMBER_SPENDING: [number, string, number][] = [
  [1, '편의점', 7000], [2, '카페', 13000], [3, '식비', 21000], [4, '교통비', 23000], [5, '월세 · 김민서', 550000], [5, '편의점', 11000],
  [6, '편의점', 7000], [7, '카페', 13000], [8, '식비', 21000], [9, '교통비', 23000], [10, '식비', 11000], [11, '편의점', 7000],
  [12, '카페', 13000], [13, '식비', 21000], [14, '교통비', 23000], [15, '식비', 11000], [16, '편의점', 7000], [17, '카페', 13000],
  [18, '식비', 21000], [19, '교통비', 23000], [20, '도시가스', 42000], [20, '식비', 11000], [21, '편의점', 7000], [22, '카페', 13000], [23, '식비', 21000],
];

function entry(date: string, label: string, amountKrw: number, direction: 'IN' | 'OUT', state: CalendarEntry['state']): CalendarEntry {
  return { entryId: `${date}-${label}-${direction}-${amountKrw}`, date, direction, amountKrw, label, state, certainty: state === 'POSTED' ? 'CONFIRMED' : 'ESTIMATED' };
}

function calendarFor(month: string, scenario: DashboardMockScenario, arrived: boolean, payroll?: PayrollSuggestion): Calendar {
  const entries: CalendarEntry[] = [];
  const paid = scenario !== 'first' || arrived;
  if (month === '2026-11') {
    NOVEMBER_SPENDING.forEach(([day, label, amount]) => entries.push(entry(`2026-11-${pad(day)}`, label, amount, 'OUT', 'POSTED')));

    entries.push(entry('2026-11-25', '우리카드 미납금', 40000, 'OUT', 'SCHEDULED'));
    if (scenario === 'partial' || scenario === 'done') entries.push(entry('2026-11-25', '우리 자유적금 이체', 300000, 'OUT', 'POSTED'));
  } else if (month === '2026-10') {
    [[5, '월세 · 김민서', 550000], [12, '식비', 21000], [20, '도시가스', 42000], [23, '우리카드 카드대금', 500000]].forEach(([day, label, amount]) =>
      entries.push(entry(`2026-10-${pad(day as number)}`, label as string, amount as number, 'OUT', 'POSTED')));
    entries.push(entry('2026-10-24', '우리기획 월급', 3200000, 'IN', 'POSTED'));
  } else if (month === '2026-12') {
    entries.push(entry('2026-12-05', '월세 · 김민서', 550000, 'OUT', 'SCHEDULED'));
    entries.push(entry('2026-12-07', '우리 신용대출 상환', 600000, 'OUT', 'SCHEDULED'));
    entries.push(entry('2026-12-23', '우리카드 카드대금', 600000, 'OUT', 'SCHEDULED'));

  }
  const employer = payroll?.employer ?? '우리기획';
  for (const nominalMonth of [11, 12]) {
    const date = scheduledPayday(2026, nominalMonth, payroll?.payday ?? 25);
    if (date.startsWith(month + '-')) {
      entries.push(entry(date, employer + ' 월급', 3200000, 'IN', nominalMonth === 12 ? 'ESTIMATED' : paid ? 'POSTED' : 'SCHEDULED'));
    }
  }
  const payout = confirmedPayout(demoMaturity.details);
  if (payout && payout.date.startsWith(month + '-')) {
    entries.push(entry(payout.date, demoMaturity.label, payout.amount, 'IN', 'SCHEDULED'));
  }
  const dates = [...new Set(entries.map((item) => item.date))].sort();
  const days = dates.map((date) => {
    const items = entries.filter((item) => item.date === date);
    return { date, marker: items.some((item) => item.direction === 'IN') ? 'IN' as const : 'OUT' as const, entries: items };
  });
  return { month, entries, days };
}

const LINES: PlanLine[] = [
  line('L-LIVING', 'LIVING', 'LIVING_RESERVE', '우리 급여통장 · 4821', 1700000, 'KEEP', null),
  line('L-EXTRA', 'EXTRA_CASH', 'EXTRA_CASH_RESERVE', '우리 급여통장 · 4821', 200000, 'KEEP', null),
  line('L-SAVING', 'SAVING', 'SAVING_DEPOSIT', '우리 자유적금 · 2094', 300000, 'NOW', '2026-11-25'),
  line('L-INVEST', 'INVESTMENT', 'SECURITIES_DEPOSIT', '우리투자증권 종합계좌 · 6582', 400000, 'NOW', '2026-11-25'),
  line('L-DEBT', 'EXTRA_DEBT', 'EXTRA_REPAYMENT', '우리 신용대출 · 7316', 600000, 'WAIT', '2026-12-07'),
];

function line(lineId: string, category: PlanLine['category'], purpose: PlanLine['purpose'], targetLabel: string, amountKrw: number, timing: PlanLine['timing'], executionDate: string | null): PlanLine {
  return {
    lineId, category, purpose, targetAccountRef: null, targetLabel, targetRef: null, amountKrw, existingFundingKrw: null,
    executionTotalKrw: timing === 'KEEP' ? null : amountKrw, executionDate, deadline: null, timing, quoteRef: null, conditions: [], effects: [], certainty: 'CONFIRMED',
  };
}

function receipt(lineId: string, status: ExecutionReceipt['status'], requestedKrw: number, executedKrw: number | null, reason: string | null = null): ExecutionReceipt {
  return {
    executionId: `EXE-${lineId}`, lineId, status, requestedKrw, executedKrw, remainingKrw: executedKrw == null ? null : requestedKrw - executedKrw,
    asOf: '2026-11-25T10:30:00+09:00', reason, investmentFollowupAvailable: false,
  };
}

const EXECUTIONS: Record<DashboardMockScenario, ExecutionReceipt[]> = {
  first: [],
  existing: [],
  payday: [],
  planned: [],
  partial: [receipt('L-SAVING', 'SUCCEEDED', 300000, 300000), receipt('L-INVEST', 'PARTIALLY_SUCCEEDED', 400000, 250000, '증권사 입금 한도로 일부만 처리됐어요.')],
  failed: [receipt('L-SAVING', 'FAILED', 300000, 0, '출금 계좌 잔액이 부족해요.')],
  done: [receipt('L-SAVING', 'SUCCEEDED', 300000, 300000), receipt('L-INVEST', 'SUCCEEDED', 400000, 400000), receipt('L-DEBT', 'SUCCEEDED', 600000, 600000)],
};

function pendingFor(scenario: DashboardMockScenario): PendingAction[] {
  const action = (lineId: string, label: string, dueDate: string, amountKrw: number, remainingKrw: number, status: PendingAction['status']): PendingAction => ({ lineId, planId: PLAN_ID, label, dueDate, amountKrw, remainingKrw, status });
  const debt = action('L-DEBT', '대출 추가 상환', '2026-12-07', 600000, 600000, 'PENDING');
  if (scenario === 'planned') return [action('L-SAVING', '적금에 넣기', '2026-11-25', 300000, 300000, 'PENDING'), action('L-INVEST', '증권계좌에 넣기', '2026-11-25', 400000, 400000, 'PENDING'), debt];
  if (scenario === 'partial') return [action('L-INVEST', '증권계좌에 넣기', '2026-11-25', 400000, 150000, 'PARTIALLY_EXECUTED'), debt];
  if (scenario === 'failed') return [action('L-SAVING', '적금에 넣기', '2026-11-25', 300000, 300000, 'FAILED'), action('L-INVEST', '증권계좌에 넣기', '2026-11-25', 400000, 400000, 'PENDING'), debt];
  return [];
}

const PLAN_STATUS: Record<DashboardMockScenario, PlanDetail['plan']['status']> = { first: 'APPROVED', existing: 'APPROVED', payday: 'APPROVED', planned: 'APPROVED', partial: 'PARTIALLY_EXECUTED', failed: 'APPROVED', done: 'COMPLETED' };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 시연용 월급 입금 시점: first 상태에서는 자동으로 월급이 들어오지 않는다(D-1 상태로 다음 화면에 넘김). */
export const MOCK_PAYDAY_ARRIVAL_MS = Number.POSITIVE_INFINITY;

export function createMockDashboardService({ scenario = 'first', delayMs = 300, arrivalMs = MOCK_PAYDAY_ARRIVAL_MS, payroll }: { payroll?: PayrollSuggestion; scenario?: DashboardMockScenario; delayMs?: number; arrivalMs?: number } = {}): DashboardService {
  const hasPlan = !['first', 'existing', 'payday'].includes(scenario);
  let firstSeenAt: number | null = null;
  // first 상태에서만: 처음 조회한 시각부터 arrivalMs가 지나면 월급이 들어온 상태로 바뀐다. 한 번 들어오면 되돌아가지 않는다.
  const arrived = () => {
    if (scenario !== 'first') return scenario === 'payday';
    if (firstSeenAt === null) { firstSeenAt = Date.now(); return false; }
    return Date.now() - firstSeenAt >= arrivalMs;
  };
  const paid = () => scenario !== 'first' || (firstSeenAt !== null && Date.now() - firstSeenAt >= arrivalMs);
  const executed = EXECUTIONS[scenario].reduce((total, item) => total + (item.executedKrw ?? 0), 0);

  return {
    async getDashboard(): Promise<Home> {
      await wait(delayMs);
      const salaryIn = arrived() || hasPlan;
      return {
        hasPlan,
        reservedKrw: hasPlan ? 632000 : null,
        remainingLivingKrw: hasPlan ? 1068000 : null,
        spentKrw: hasPlan ? 0 : null,
        pending: pendingFor(scenario),
        currentSalaryId: salaryIn && !hasPlan ? SALARY_ID : null,
        availableSalaryId: (salaryIn || scenario === 'existing') && !hasPlan ? SALARY_ID : null,
        asOf: scenario === 'existing' ? '2026-12-07T10:00:00+09:00' : salaryIn ? '2026-11-25T10:00:00+09:00' : '2026-11-24T10:00:00+09:00',
      };
    },
    async getSalary(salaryId, _signal, includeRecommendation): Promise<Salary> {
      await wait(delayMs);
      return {
        salaryId, employerLabel: '우리기획', creditedAt: '2026-11-25T09:00:00+09:00', creditedDate: '2026-11-25', amountKrw: 3200000,
        selectableMaxKrw: hasPlan ? null : scenario === 'existing' ? 3100000 : 3200000, currency: 'KRW', existingPlanId: hasPlan ? PLAN_ID : null, eligibility: hasPlan ? 'ALREADY_PLANNED' : 'ELIGIBLE',
        allocationRecommended: Boolean(includeRecommendation && !hasPlan),
        allocationRecommendationStatus: !includeRecommendation ? 'NOT_REQUESTED' : hasPlan ? 'INELIGIBLE' : 'RECOMMENDED',
        requiredReserveKrw: includeRecommendation && !hasPlan ? 2050000 : null,
        allocatableSurplusKrw: includeRecommendation && !hasPlan ? (scenario === 'existing' ? 1050000 : 1150000) : null,
      };
    },
    async getCalendar(month) {
      await wait(delayMs);
      return calendarFor(month, scenario, paid(), payroll);
    },
    async getHistory(): Promise<History> {
      await wait(delayMs);
      if (!hasPlan) return { items: [], nextCursor: null };
      return { items: [{ planId: PLAN_ID, salaryId: SALARY_ID, selectedRole: 'WIBEE', principalKrw: 3200000, actualExecutedKrw: executed, status: PLAN_STATUS[scenario], salaryDate: '2026-11-25' }], nextCursor: null };
    },
    async getPlan(planId): Promise<PlanDetail> {
      await wait(delayMs);
      return {
        plan: { planId, salaryId: SALARY_ID, principalKrw: 3200000, unallocatedKrw: 0, version: 1, status: PLAN_STATUS[scenario], approvalId: 'APR-1' },
        latest: LINES, selectedRole: 'WIBEE', executions: EXECUTIONS[scenario], approvalQuotes: [],
      };
    },
    async getNextPaydayDate() {
      return nextDemoPayday(hasPlan || scenario === 'existing' ? '2026-11-25' : '2026-11-24', payroll?.payday ?? 25);
    },
  };
}

let shared: { scenario: DashboardMockScenario; service: DashboardService } | null = null;

export function getDefaultDashboardService(search: string): DashboardService {
  const scenario = readDashboardScenario(search);
  if (!shared || shared.scenario !== scenario) shared = { scenario, service: createMockDashboardService({ scenario }) };
  return shared.service;
}
