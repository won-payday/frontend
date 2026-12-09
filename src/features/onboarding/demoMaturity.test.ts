import { describe, expect, it } from 'vitest';
import { confirmedPayout } from './demoMaturity';

describe('캘린더 만기 수입', () => {
  const maturity = { date: '2026-12-25', payoutDate: '2026-12-28', amount: 500000 };

  it('지급 예정일과 지급액을 표시한다', () => {
    expect(confirmedPayout(maturity)).toEqual({ date: '2026-12-28', amount: 500000 });
  });

  it.each([{ payoutDate: null }, { amount: null }, { amount: 0 }])('예정 수입을 확인할 수 없으면 제외한다', missing => {
    expect(confirmedPayout({ ...maturity, ...missing })).toBeNull();
  });
});
