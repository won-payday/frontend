import { describe, expect, it } from 'vitest';
import { defaultFixedLiving, demoApplied, demoCandidates, demoPlan, minimumPrincipal, variableLiving } from './demo';
import { scheduledPayday } from '../onboarding/demoSchedule';

describe('첫 월급 배분', () => {
  it.each([minimumPrincipal(defaultFixedLiving), 2854321, 3100000, 3200000])('선택 원금 %i 안에서 필수액을 한 번 배정한다', principal => {
    const plans = demoCandidates(principal, null);
    expect(plans).toHaveLength(3);
    for (const plan of plans) {
      const amounts = plan.rows.map(row => row.amount);
      expect(amounts.reduce((a, b) => a + b, 0)).toBe(principal);
      expect(amounts[0]).toBeGreaterThanOrEqual(defaultFixedLiving + variableLiving);
      const applied = demoApplied(demoPlan(plan, principal));
      for (const [id, index, automatic] of [['saving', 2, 200000], ['invest', 3, 100000]] as const) {
        expect((applied.items.find(item => item.id === id)?.amount ?? 0) + automatic).toBe(amounts[index]);
      }
    }
  });
  it('필수액보다 1원 적으면 배분안을 만들지 않는다', () => {
    expect(demoCandidates(minimumPrincipal(defaultFixedLiving) - 1, null)).toEqual([]);
  });
  it('31일이 없으면 말일을 잡은 뒤 휴일 규칙을 적용한다', () => {
    expect(scheduledPayday(2028, 2, 31)).toBe('2028-02-29');
    expect(scheduledPayday(2026, 2, 31)).toBe('2026-02-28');
    expect(scheduledPayday(2026, 2, 31, 'PREVIOUS_BUSINESS_DAY')).toBe('2026-02-27');
  });
});
