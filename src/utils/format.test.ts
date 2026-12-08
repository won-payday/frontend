import { describe, expect, it } from 'vitest';
import { formatWon } from './format';
describe('금액 표시', () => {
  it('원화와 천 단위 구분 기호를 표시한다', () => expect(formatWon(3200000)).toBe('3,200,000원'));
  it('0원과 미확인 금액을 구분한다', () => { expect(formatWon(0)).toBe('0원'); expect(formatWon(null)).toBe('확인 필요'); expect(formatWon(undefined)).toBe('확인 필요'); });
  it('유효하지 않은 숫자를 금융 금액으로 표시하지 않는다', () => { expect(formatWon(NaN)).toBe('확인 필요'); expect(formatWon(Infinity)).toBe('확인 필요'); expect(formatWon(-Infinity)).toBe('확인 필요'); });
});
