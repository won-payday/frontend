import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { InstitutionCode, ScopeResult } from './sync';

// 최초 설정(#43) API 타입. 백엔드 OpenAPI(API-05, 07~11)와 같은 이름·형식만 사용하고 필드를 임의로 추가하지 않는다.
// 금액·비중·점수는 서버가 계산한 값을 그대로 표시한다. null은 '미확인'이며 0원과 다르다.

export type Certainty = 'CONFIRMED' | 'ESTIMATED' | 'CONDITIONAL' | 'UNKNOWN';

export const assetsKey = (syncId?: string) => ['onboarding', 'assets', syncId ?? null] as const;

export type Account = {
  riskGrade?: number | null;
  gradeSource?: string | null;
  maturity?: { date: string; amount: number | null; payoutDate: string | null } | null;
  accountRef: string;
  label: string;
  maskedNumber: string | null;
  institution: InstitutionCode;
  kind: 'BANK' | 'SAVING' | 'SECURITIES';
  balanceKrw: number | null;
  withdrawableKrw: number | null;
  asOf: string | null;
  isSalaryAccount: boolean;
  isLivingAccount: boolean;
  certainty: Certainty;
};

export type Holding = {
  riskGrade?: number | null;
  holdingRef: string;
  accountRef: string | null;
  label: string;
  currency: string;
  valuationKrw: number | null;
  internalScore: number | null;
  officialRiskGrade: number | null;
  gradeSource: string | null;
  classification: 'CLASSIFIED' | 'UNCLASSIFIED' | 'EXCLUDED';
  pastReturn: number | null;
  asOf: string | null;
};

export type AssetGroupKind = 'CASH' | 'SAVING' | 'INVESTMENT' | 'DEBT';
export type AssetGroup = { kind: AssetGroupKind; amountKrw: number | null; ratio: number | null };

export type PayrollRecommendation = {
  salaryAccountRef: string | null;
  employer: string | null;
  payday: number | null;
  sampleCount: number;
};

export type Assets = {
  payrollRecommendation?: PayrollRecommendation | null;
  accounts: Account[];
  holdings: Holding[];
  groups: AssetGroup[];
  financialAssetsKrw: number | null;
  debtKrw: number | null;
  netAssetsKrw: number | null;
  /** 1~6. 화면에서는 숫자로 보여주지 않고 위치 막대에만 쓴다. */
  currentScore: number | null;
  classifiedKrw: number | null;
  unclassifiedKrw: number | null;
  excludedKrw: number | null;
  scoreDistribution: { score: number; amountKrw: number }[];
  scorePolicyVersion: string | null;
  scopes: ScopeResult[];
  asOf: string | null;
};

export type PaydayShiftRule = 'PREVIOUS_BUSINESS_DAY' | 'NEXT_BUSINESS_DAY' | 'CALENDAR_DAY' | 'UNKNOWN';

export type PayrollSettings = {
  salaryAccountRef: string;
  livingAccountRef: string;
  employer: string;
  payday: number;
  notifications: boolean;
  paydayShiftRule: PaydayShiftRule;
};

/** API-38: configured는 저장 행 존재 여부이며 최초 설정 완료 여부가 아니다. */
export type SavedPayrollSettings = {
  configured: boolean;
  salaryAccountRef: string | null;
  livingAccountRef: string | null;
  employer: string | null;
  payday: number | null;
  notifications: boolean | null;
  paydayShiftRule: PaydayShiftRule | null;
};

export type ExpensePurpose = 'LIVING' | 'SAVING_INVESTMENT' | 'DEBT' | 'CARD' | 'OTHER';

export type ExpenseItemType = 'RENT' | 'MAINTENANCE_FEE' | 'GAS' | 'ELECTRICITY' | 'WATER' | 'TELECOM' | 'INSURANCE' | 'LIVING_TRANSFER' | 'LIVING_OTHER' | 'CARD_BILL' | 'SAVINGS_AUTO_DEPOSIT' | 'SECURITIES_TRANSFER' | 'SAVING_INVESTMENT_OTHER' | 'LOAN_INSTALLMENT' | 'DEBT_OTHER' | 'OTHER';

export type Expense = {
  scheduleId: string;
  itemType: ExpenseItemType | null;
  itemName: string;
  counterpartyLabel: string | null;
  amountKrw: number | null;
  dueDay: number;
  paymentMethod: string;
  paymentAccountRef: string | null;
  purpose: ExpensePurpose;
  active: boolean;
  certainty: Certainty;
  expectedProcessingDate: string | null;
  sourceType: 'MOCK_SOURCE' | 'CUSTOMER_INPUT' | 'CUSTOMER_OVERRIDE';
  sourceAmountKrw: number | null;
  sourceExpectedProcessingDate: string | null;
};

/** API-08이 돌려주는 '용도 확인이 필요한 거래'. */
export type UnclearTransaction = {
  transactionId: string;
  date: string;
  label: string;
  amountKrw: number;
  accountRef?: string | null;
  recurringDay?: number | null;
  candidateCategories?: ClassificationCategory[];
  /** 서버가 미리 추정한 분류. 없으면 null이고 화면은 추정 없이 묻는다. */
  suggested?: ClassificationCategory | null;
};

export type Expenses = { schedules: Expense[]; institutionSchedules: Expense[]; needsClassification: UnclearTransaction[] };

export type ExpenseEdit = {
  scheduleId?: string;
  itemType: ExpenseItemType | null;
  itemName: string;
  counterpartyLabel: string | null;
  amountKrw: number;
  dueDay: number;
  paymentMethod: 'BANK' | 'CARD';
  paymentAccountRef: string;
  purpose: ExpensePurpose;
  active: boolean;
};

export type ClassificationCategory =
  | 'FIXED_LIVING'
  | 'FIXED_SAVING_INVESTMENT'
  | 'FIXED_DEBT'
  | 'VARIABLE_INCLUDED'
  | 'VARIABLE_EXCLUDED'
  | 'TRANSFER_DUPLICATE'
  | 'SALARY'
  | 'OTHER_INCOME'
  | 'UNKNOWN';

export type Entry = { next: 'INTRO' | 'CONNECT' | 'SETTINGS' | 'DASHBOARD'; completed: boolean };

/** 급여 정보 첫 화면에 미리 채울 값. 조회 API가 없어 실제 연동 시에는 빈 값에서 시작한다. */
export type PayrollSuggestion = { employer: string; payday: number | null; paydayShiftRule: PaydayShiftRule; notifications: boolean };

export class OnboardingApiError extends Error {
  readonly code?: string;
  constructor(message: string, code?: string, readonly status?: number) {
    super(message);
    this.name = 'OnboardingApiError';
    this.code = code;
  }
}

export interface OnboardingService {
  getAssets(signal?: AbortSignal): Promise<Assets>;
  getExpenses(signal?: AbortSignal): Promise<Expenses>;
  saveExpenses(changes: ExpenseEdit[], idempotencyKey: string, signal?: AbortSignal): Promise<Expenses>;
  classifyTransaction(transactionId: string, category: ClassificationCategory, signal?: AbortSignal): Promise<{ transactionId: string; category: ClassificationCategory }>;
  savePayroll(input: PayrollSettings, signal?: AbortSignal): Promise<PayrollSettings>;
  complete(idempotencyKey: string, signal?: AbortSignal): Promise<Entry>;
}

function unwrap<T>(body: ApiResponse<T>): T {
  if (body?.success !== true || body.data == null) throw new OnboardingApiError(body?.error?.message || '정보를 불러오지 못했어요.', body?.error?.code);
  return body.data;
}

async function call<T>(request: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    const { data } = await request();
    return unwrap(data);
  } catch (error) {
    if (error instanceof OnboardingApiError) throw error;
    if (isAxiosError<ApiResponse<unknown>>(error)) {
      const apiError = error.response?.data?.error;
      throw new OnboardingApiError(apiError?.message || '서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', apiError?.code, error.response?.status);
    }
    throw error;
  }
}

export const apiOnboardingService: OnboardingService & {
  loadSavedPayroll(signal?: AbortSignal): Promise<Omit<SavedPayrollSettings, 'configured'> | null>;
} = {
  loadSavedPayroll: async (signal) => {
    const saved = await call(() => apiClient.get<ApiResponse<SavedPayrollSettings>>('/settings/payroll', { signal }));
    if (saved.configured === false) return null;
    if (saved.configured !== true) throw new OnboardingApiError('급여 설정 응답을 확인할 수 없어요.');
    return saved;
  },
  getAssets: (signal) => call(() => apiClient.get<ApiResponse<Assets>>('/assets', { signal })),
  getExpenses: (signal) => call(() => apiClient.get<ApiResponse<Expenses>>('/expenses', { signal })),
  saveExpenses: (changes, idempotencyKey, signal) =>
    call(() => apiClient.patch<ApiResponse<Expenses>>('/expenses', { changes },
      { headers: { 'Idempotency-Key': idempotencyKey }, signal })),
  classifyTransaction: (transactionId, category, signal) =>
    call(() => apiClient.put<ApiResponse<{ transactionId: string; category: ClassificationCategory }>>(`/transactions/${encodeURIComponent(transactionId)}/classification`, { category }, { signal })),
  savePayroll: (input, signal) => call(() => apiClient.put<ApiResponse<PayrollSettings>>('/settings/payroll', input, { signal })),
  complete: (idempotencyKey, signal) =>
    call(() => apiClient.post<ApiResponse<Entry>>('/onboarding/complete', undefined, { headers: { 'Idempotency-Key': idempotencyKey }, signal })),

};

export function newIdempotencyKey() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `key-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
