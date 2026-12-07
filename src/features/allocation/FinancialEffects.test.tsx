import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { FinancialEffects, ScoreComparison } from './FinancialEffects';

const interest = { metric: 'GENERAL_INTEREST', label: '기본이자', amountKrw: 12345, score: null, certainty: 'ESTIMATED', comparisonEndDate: '2027-01-01', taxBasis: 'PRE_TAX', evidenceSummary: '만기 유지 조건' };
it('서버의 세전·세후 기준을 구분하고 확인된 효과도 표시한다', () => {
  render(<FinancialEffects effects={[interest, { ...interest, metric: 'OTHER', label: '세후 이자', amountKrw: 10000, taxBasis: 'AFTER_TAX', certainty: 'CONFIRMED' }]} />);
  expect(screen.getByText(/추정 · 세전/)).toBeInTheDocument();
  expect(screen.getByText(/확인 · 세후/)).toBeInTheDocument();
});
it('미확인 비교일과 세금 기준을 임의 확정하지 않는다', () => {
  render(<FinancialEffects effects={[{ ...interest, comparisonEndDate: null, taxBasis: 'UNKNOWN', evidenceSummary: null }]} />);
  expect(screen.getByText(/세금 기준 미확인 · 비교일 미확인/)).toBeInTheDocument();
});
it('구성 점수는 숫자가 아닌 위치와 이동 방향으로 표시한다', () => {
  render(<ScoreComparison original={2.34} edited={4.56} />);
  const meters = screen.getAllByRole('meter');
  expect(meters).toHaveLength(2);
  expect(meters[0]).toHaveAttribute('aria-valuenow', '2.34');
  expect(meters[1]).toHaveAttribute('aria-valuenow', '4.56');
  expect(screen.getByText('공격적인 구성 방향으로 이동')).toBeInTheDocument();
  expect(screen.queryByText(/2\.34|4\.56/)).not.toBeInTheDocument();
});
