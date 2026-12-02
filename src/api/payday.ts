import { getApiData } from './client';

// 백엔드 OpenAPI v0.2.0-review(won-payday/backend docs/api/openapi.yaml) 기준 타입.
// 필드를 추가하거나 바꾸지 않는다. 차이가 있으면 백엔드 담당과 확인한다.

/** API-24 · GET /dashboard */
export interface Home {
  hasPlan: boolean;
  reservedKrw: number | null;
  remainingLivingKrw: number | null;
  spentKrw: number | null;
  pending: unknown[];
  currentSalaryId: string | null;
  asOf: string | null;
}

export type SalaryEligibility = 'ELIGIBLE' | 'UNCONFIRMED' | 'UNAVAILABLE' | 'ALREADY_PLANNED';

/** API-13 · GET /salaries/{salaryId} */
export interface Salary {
  salaryId: string;
  employerLabel: string;
  creditedAt: string | null;
  creditedDate: string;
  amountKrw: number;
  selectableMaxKrw: number | null;
  currency: 'KRW';
  existingPlanId: string | null;
  eligibility: SalaryEligibility;
}

export interface CalendarEntry {
  entryId: string;
  date: string;
  direction: 'IN' | 'OUT';
  amountKrw: number | null;
  label: string;
  state: 'SCHEDULED' | 'POSTED' | 'ESTIMATED';
  certainty: 'CONFIRMED' | 'ESTIMATED' | 'CONDITIONAL' | 'UNKNOWN';
}

export interface CalendarDay {
  date: string;
  marker: 'IN' | 'OUT' | 'NONE';
  entries: CalendarEntry[];
}

/** API-25 · GET /calendar?month=YYYY-MM */
export interface Calendar {
  month: string;
  entries: CalendarEntry[];
  days: CalendarDay[];
}

export function getDashboard(signal?: AbortSignal) {
  return getApiData<Home>('/dashboard', signal);
}

export function getSalary(salaryId: string, signal?: AbortSignal) {
  return getApiData<Salary>(`/salaries/${encodeURIComponent(salaryId)}`, signal);
}

export function getCalendar(month: string, signal?: AbortSignal) {
  return getApiData<Calendar>(`/calendar?month=${encodeURIComponent(month)}`, signal);
}
