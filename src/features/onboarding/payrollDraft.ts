import type { Account, Assets } from '../../api/onboarding';
import type { PayrollDraft } from './SetupSheets';

// 화면 내부 모델. GET 계약의 DTO가 아니며 API 확정 후 변환한다.
// 기존 고객의 원문 회사명/알림 등 미확인 값은 null로 보존한다.
export type SavedPayroll = { [K in Exclude<keyof PayrollDraft, 'notifications'>]: PayrollDraft[K] | null } & { notifications: boolean | null };
// 알림 미확인은 직접 선택하기 전까지 보존한다.
export type PayrollLookup = { loadSavedPayroll: (signal?: AbortSignal) => Promise<SavedPayroll | null> };
export type PayrollLookupState =
  | { status: 'pending' | 'error' | 'unavailable' }
  | { status: 'ready'; saved: SavedPayroll | null };

export function validPayrollAccount(ref: string, accounts: Account[]) {
  return ref !== '' && accounts.some(a => a.accountRef === ref && a.kind === 'BANK' && a.institution === 'BANK');
}

export function initialPayrollDraft(accounts: Account[], recommendation: Assets['payrollRecommendation'], lookup: PayrollLookupState): PayrollDraft | null {
  if (lookup.status !== 'ready') return null;
  const saved = lookup.saved;
  const salary = accounts.find(a => a.isSalaryAccount)
    ?? accounts.find(a => a.accountRef === recommendation?.salaryAccountRef);
  const living = accounts.find(a => a.isLivingAccount) ?? salary;
  // 기존 계좌가 사라졌다면 추천 계좌로 대체하지 않는다.
  const salaryRef = saved ? saved.salaryAccountRef ?? '' : salary?.accountRef ?? '';
  const livingRef = saved ? saved.livingAccountRef ?? '' : living?.accountRef ?? '';
  return {
    employer: saved ? saved.employer ?? '' : recommendation?.employer ?? '',
    payday: saved ? saved.payday ?? null : recommendation?.payday ?? null,
    salaryAccountRef: validPayrollAccount(salaryRef, accounts) ? salaryRef : '',
    livingAccountRef: validPayrollAccount(livingRef, accounts) ? livingRef : '',
    paydayShiftRule: saved ? saved.paydayShiftRule : 'PREVIOUS_BUSINESS_DAY',
    notifications: saved ? saved.notifications : true,
  };
}

export function canSavePayrollDraft(draft: PayrollDraft | null, accounts: Account[], lookup: PayrollLookupState) {
  if (lookup.status !== 'ready' || !draft) return false;
  return draft.employer.trim().length > 0 && draft.payday !== null && Number.isInteger(draft.payday)
    && draft.payday >= 1 && draft.payday <= 31
    && typeof draft.notifications === 'boolean'
    && draft.paydayShiftRule === 'PREVIOUS_BUSINESS_DAY'
    && validPayrollAccount(draft.salaryAccountRef, accounts)
    && validPayrollAccount(draft.livingAccountRef, accounts);
}
