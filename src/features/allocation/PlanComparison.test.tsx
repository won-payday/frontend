import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Candidate } from '../../api/analysis';
import { PlanComparison } from './PlanComparison';
const candidate = (role: string): Candidate => ({ candidateId: role, role, selectable: true, lines: [], advantages: [], drawbacks: [], issues: [] });
it('비교 영역에서 상세 확인 대상을 전환하고 다른 안의 상세를 반복 표시하지 않는다', () => {
  render(<PlanComparison candidates={['PUDDING','WIBEE','DOOJI'].map(candidate)} renderDetail={c => <p>{c.role} 상세</p>} />);
  expect(screen.getByText('PUDDING 상세')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '두지' }));
  expect(screen.getByText('DOOJI 상세')).toBeInTheDocument();
  expect(screen.queryByText('PUDDING 상세')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '두지' })).toHaveAttribute('aria-pressed','true');
});
