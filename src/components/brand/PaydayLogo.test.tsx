import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PaydayLogo } from './PaydayLogo';

it('단독 심볼은 서비스 이름을 제공한다', () => {
  render(<PaydayLogo variant="symbol" />);
  expect(screen.getByRole('img', { name: '우리WON 페이데이' })).toHaveAttribute('src', '/brand/symbol.svg');
});

it.each(['horizontal', 'stacked'] as const)('%s 조합 로고는 한 번만 낭독한다', variant => {
  render(<PaydayLogo variant={variant} />);
  const logo = screen.getByRole('img', { name: '우리WON 페이데이' });
  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(logo.querySelector('img[src="/brand/symbol.svg"]')).toBeInTheDocument();
  expect(logo.querySelector('img[src="/brand/wordmark-' + variant + '.svg"]')).toBeInTheDocument();
});

it('인접한 한글 이름이 있으면 로고를 장식으로 처리한다', () => {
  render(<><PaydayLogo variant="symbol" decorative /><span>우리WON 페이데이</span></>);
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(screen.getByText('우리WON 페이데이')).toBeInTheDocument();
});
