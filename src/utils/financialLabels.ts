import type { Certainty } from '../api/onboarding';

const certaintyLabels: Record<Certainty, string> = {
  CONFIRMED: '확인',
  CONDITIONAL: '조건부',
  ESTIMATED: '추정',
  UNKNOWN: '미확인',
};

export function certaintyLabel(value: unknown): string {
  switch (value) {
    case 'CONFIRMED':
    case 'CONDITIONAL':
    case 'ESTIMATED':
    case 'UNKNOWN':
      return certaintyLabels[value];
    default:
      return certaintyLabels.UNKNOWN;
  }
}

export function taxBasisLabel(value: unknown): string {
  switch (value) {
    case 'PRE_TAX': return '세전';
    case 'AFTER_TAX': return '세후';
    default: return '세금 기준 미확인';
  }
}
