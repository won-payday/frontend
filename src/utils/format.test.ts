import { describe, expect, it } from 'vitest';
import { formatWon } from './format';
describe('금액 표시', () => {
  it('원화와 천 단위 구분 기호를 표시한다', () => expect(formatWon(3200000)).toBe('3,200,000원'));
  it('0원과 미확인 금액을 구분한다', () => { expect(formatWon(0)).toBe('0원'); expect(formatWon(null)).toBe('확인 필요'); });
});
