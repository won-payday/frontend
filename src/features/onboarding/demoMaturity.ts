import type { Account } from '../../api/onboarding';

// P01의 계약 만기일만 확인됐다. 지급 예정액과 지급 예정일은 미확인이다.
export const demoMaturity = {
  accountRef: 'P01-S001',
  label: '우리 자유적금 만기 예정',
  details: { date: '2027-01-05', amount: null, payoutDate: null } as NonNullable<Account['maturity']>,
};

export function confirmedPayout(maturity: Account['maturity']) {
  if (!maturity?.payoutDate || maturity.amount == null || maturity.amount <= 0) return null;
  return { date: maturity.payoutDate, amount: maturity.amount };
}
