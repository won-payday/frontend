import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Money } from './Money';

it('0원과 미확인 금액을 구분한다', () => {
  const { rerender } = render(<Money amount={0} />);
  expect(screen.getByText('0원')).toHaveClass('money');
  rerender(<Money amount={undefined} />);
  expect(screen.getByText('확인 필요')).toBeInTheDocument();
  rerender(<Money amount={1200000} className="" />);
  expect(screen.getByText('1,200,000원')).not.toHaveClass('money');
});
