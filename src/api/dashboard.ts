import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { Certainty } from './onboarding';
import { toKstDate } from '../utils/format';

// 대시보드(#9) API 타입. 백엔드 OpenAPI(API-13, 24~27)와 같은 이름·형식만 쓰고 필드를 임의로 추가하지 않는다.
// 금액·상태는 서버 값을 그대로 보여준다. null은 '미확인'이며 0원과 다르다.

/** API-24 미실행 항목 */
export type PendingAction = {
  lineId: string;
  planId: string;
  label: string;
  dueDate: string | null;
  amountKrw: number;
  remainingKrw: number;
  status: 'PENDING' | 'PARTIALLY_EXECUTED' | 'DEFERRED' | 'FAILED';
};

/** API-24 · GET /dashboard */
export type Home = {
  hasPlan: boolean;
  reservedKrw: number | null;
  remainingLivingKrw: number | null;
  spentKrw: number | null;
  pending: PendingAction[];
  currentSalaryId: string | null;
  availableSalaryId?: string | null;
  asOf: string | null;
};

export type SalaryEligibility = 'ELIGIBLE' | 'UNCONFIRMED' | 'UNAVAILABLE' | 'ALREADY_PLANNED';

/** API-13 · GET /salaries/{salaryId} */
export type Salary = {
  salaryId: string;
  employerLabel: string;
  creditedAt: string | null;
  creditedDate: string;
  amountKrw: number;
  selectableMaxKrw: number | null;
  currency: 'KRW';
  existingPlanId: string | null;
  eligibility: SalaryEligibility;
  // BE #193: 신규·기존 급여 공통 사전 진단. 누락된 응답도 미확인으로 처리한다.
  requiredReserveKrw?: number | null;
  allocatableSurplusKrw?: number | null;
  allocationRecommended?: boolean;
  allocationRecommendationStatus?: 'NOT_REQUESTED' | 'INELIGIBLE' | 'UNCONFIRMED' | 'INSUFFICIENT' | 'BELOW_THRESHOLD' | 'RECOMMENDED';
};

export const MIN_ALLOCATION_KRW = 200_000;

export function isValidAllocationAmount(amount: number, max: number) {
  return Number.isSafeInteger(amount) && Number.isSafeInteger(max) && amount >= MIN_ALLOCATION_KRW && amount <= max;
}

export function canAllocateSalary(salary: Salary): salary is Salary & { selectableMaxKrw: number } {
  const max = salary.selectableMaxKrw;
  return salary.eligibility === 'ELIGIBLE' && !salary.existingPlanId && typeof max === 'number' && Number.isSafeInteger(max) && max > 0;
}

export function canRecommendSalary(salary: Salary): boolean {
  return canAllocateSalary(salary) && salary.selectableMaxKrw >= MIN_ALLOCATION_KRW && salary.allocationRecommended === true && salary.allocationRecommendationStatus === 'RECOMMENDED';
}

export type CalendarEntry = {
  entryId: string;
  date: string;
  direction: 'IN' | 'OUT';
  amountKrw: number | null;
  label: string;
  state: 'SCHEDULED' | 'POSTED' | 'ESTIMATED';
  certainty: Certainty;
};

export type CalendarDay = { date: string; marker: 'IN' | 'OUT' | 'NONE'; entries: CalendarEntry[] };

/** API-25 · GET /calendar?month=YYYY-MM */
export type Calendar = { month: string; entries: CalendarEntry[]; days: CalendarDay[] };

export type PlanStatus = 'READY_FOR_CONFIRMATION' | 'APPROVED' | 'PARTIALLY_EXECUTED' | 'COMPLETED' | 'BLOCKED' | 'CANCELLED';

/** API-26 월급 배분 이력 한 줄 (최종 적용 계획만) */
export type HistoryRow = {
  planId: string;
  salaryId: string;
  selectedRole: string | null;
  principalKrw: number;
  actualExecutedKrw: number;
  status: PlanStatus;
  salaryDate: string;
};

export type History = { items: HistoryRow[]; nextCursor: string | null };

export type PlanLine = {
  lineId: string;
  category: 'LIVING' | 'EXTRA_CASH' | 'REQUIRED_DEBT' | 'EXTRA_DEBT' | 'SAVING' | 'INVESTMENT';
  purpose: 'LIVING_RESERVE' | 'EXTRA_CASH_RESERVE' | 'REQUIRED_PAYMENT' | 'EXTRA_REPAYMENT' | 'SAVING_DEPOSIT' | 'SECURITIES_DEPOSIT';
  targetAccountRef: string | null;
  targetLabel: string | null;
  targetRef: string | null;
  amountKrw: number;
  existingFundingKrw: number | null;
  executionTotalKrw: number | null;
  executionDate: string | null;
  deadline: string | null;
  /** KEEP은 통장에 남겨 두는 항목이라 이체 성공으로 보여주지 않는다. */
  timing: 'KEEP' | 'NOW' | 'WAIT';
  quoteRef: string | null;
  conditions: string[];
  effects: unknown[];
  certainty: Certainty;
};

export type ExecutionReceipt = {
  executionId: string;
  lineId: string;
  status: 'PENDING' | 'SUCCEEDED' | 'PARTIALLY_SUCCEEDED' | 'FAILED' | 'DEFERRED' | 'UNKNOWN';
  requestedKrw: number;
  executedKrw: number | null;
  remainingKrw: number | null;
  asOf: string;
  reason: string | null;
  investmentFollowupAvailable: boolean;
};

/** API-27 · GET /plans/{planId} */
export type PlanDetail = {
  plan: { planId: string; salaryId: string; principalKrw: number; unallocatedKrw: number; version: number; status: PlanStatus; approvalId: string | null };
  latest: PlanLine[];
  selectedRole: string | null;
  executions: ExecutionReceipt[];
  approvalQuotes: {lineId: string; quote: import('./analysis').Quote}[];
};

export interface DashboardService {
  getDashboard(signal?: AbortSignal): Promise<Home>;
  getSalary(salaryId: string, signal?: AbortSignal, includeRecommendation?: boolean): Promise<Salary>;
  getCalendar(month: string, signal?: AbortSignal): Promise<Calendar>;
  getHistory(signal?: AbortSignal, cursor?: string|null): Promise<History>;
  getPlan(planId: string, signal?: AbortSignal): Promise<PlanDetail>;
  /** API-25의 서버 급여 예정일만 사용한다. */
  getNextPaydayDate(today?: string, signal?: AbortSignal): Promise<string | null>;
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  try {
    const { data } = await apiClient.get<ApiResponse<T>>(path, { signal });
    if (data?.success !== true || data.data == null) throw new Error(data?.error?.message || '정보를 불러오지 못했어요.');
    return data.data;
  } catch (error) {
    if (isAxiosError<ApiResponse<unknown>>(error)) throw new Error(error.response?.data?.error?.message || '서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', { cause: error });
    throw error;
  }
}

export const apiDashboardService: DashboardService = {
  getDashboard: (signal) => get('/dashboard', signal),
  getSalary: (salaryId, signal, includeRecommendation = false) => get(`/salaries/${encodeURIComponent(salaryId)}${includeRecommendation ? '?includeRecommendation=true' : ''}`, signal),
  getCalendar: (month, signal) => get(`/calendar?month=${encodeURIComponent(month)}`, signal),
  getHistory: (signal, cursor) => get(cursor ? '/plans?cursor='+encodeURIComponent(cursor) : '/plans', signal),
  getPlan: (planId, signal) => get(`/plans/${encodeURIComponent(planId)}`, signal),
  getNextPaydayDate: (today = toKstDate(new Date()), signal) => findNextPayday(apiDashboardService.getCalendar, today, signal),
};

/** 서버가 계산한 실제 달력 날짜만 선택한다. 휴일 보정은 FE에서 재계산하지 않는다. */
export async function findNextPayday(load: DashboardService['getCalendar'], today: string, signal?: AbortSignal): Promise<string | null> {
  const month = today.slice(0, 7);
  const [year, number] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  for (const target of [month, next]) {
    const calendar = await load(target, signal);
    if (calendar.month !== target) throw new Error('급여 예정일 조회 월이 일치하지 않아요.');
    const dates = calendar.entries.filter(e => e.direction === 'IN' && e.state === 'ESTIMATED' && e.label === '급여 입금 예정' && e.date >= today && e.date.startsWith(target + '-')).map(e => e.date).sort();
    if (dates.length) return dates[0];
  }
  return null;
}
