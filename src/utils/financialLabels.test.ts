import { expect, it } from 'vitest';
import { certaintyLabel, taxBasisLabel } from './financialLabels';

it('서버 확실성 및 세금 기준을 구분한다', () => {
  expect(['CONFIRMED', 'CONDITIONAL', 'ESTIMATED', 'UNKNOWN'].map(certaintyLabel)).toEqual(['확인', '조건부', '추정', '미확인']);
  expect(taxBasisLabel('PRE_TAX')).toBe('세전');
  expect(taxBasisLabel('AFTER_TAX')).toBe('세후');
});

it('누락 또는 알 수 없는 상태를 확인된 값으로 표시하지 않는다', () => {
  for (const value of [null, undefined, 'INVALID', 'constructor', 'UNKNOWN']) {
    expect(certaintyLabel(value)).toBe('미확인');
    expect(taxBasisLabel(value)).toBe('세금 기준 미확인');
  }
});
