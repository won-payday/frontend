import { describe, expect, it } from 'vitest';
import { formatWon, formatManWon, toKstDate, formatDirectedWon } from './format';
describe('금액 표시', () => {
  it('원화와 천 단위 구분 기호를 표시한다', () => expect(formatWon(3200000)).toBe('3,200,000원'));
  it('0원과 미확인 금액을 구분한다', () => { expect(formatWon(0)).toBe('0원'); expect(formatWon(null)).toBe('확인 필요'); expect(formatWon(undefined)).toBe('확인 필요'); });
  it('유효하지 않은 숫자를 금융 금액으로 표시하지 않는다', () => { expect(formatWon(NaN)).toBe('확인 필요'); expect(formatWon(Infinity)).toBe('확인 필요'); expect(formatWon(-Infinity)).toBe('확인 필요'); });
});

describe('금융 캘린더 표시', () => {
  it('만 원 단위에서도 0과 미확인 금액을 구분한다', () => {
    expect(formatManWon(0)).toBe('0만');
    expect(formatManWon(7000)).toBe('0.7만');
    expect(formatManWon(320000)).toBe('32만');
    for (const amount of [null, undefined, NaN, Infinity, -Infinity]) expect(formatManWon(amount)).toBe('확인 필요');
  });
  it('UTC 날짜 경계에서 한국 날짜를 YYYY-MM-DD 형식으로 반환한다', () => {
    expect(toKstDate('2026-12-08T14:59:59Z')).toBe('2026-12-08');
    expect(toKstDate('2026-12-08T15:00:00Z')).toBe('2026-12-09');
    expect(toKstDate(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
  });
});

it('방향별 금액은 미확인 값에 부호를 붙이지 않고 0원은 유지한다', () => {
  expect(formatDirectedWon(0, 'IN')).toBe('+0원');
  expect(formatDirectedWon(100, 'OUT', true)).toBe('-100원');
  expect(formatDirectedWon(120000, 'IN', true)).toBe('+12만');
  expect(formatDirectedWon(120000, 'OUT')).toBe('-120,000원');
  for (const amount of [null, undefined, NaN, Infinity]) {
    expect(formatDirectedWon(amount, 'OUT')).toBe('금액 확인 중');
  }
});
