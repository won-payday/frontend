import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DesktopPresentation } from './DesktopPresentation';

it('PC 소개의 우리금융그룹 CI와 신규 페이데이 로고, 기존 프레임을 함께 유지한다', () => {
  render(<DesktopPresentation source="/demo/" scale={1} />);
  const intro = screen.getByRole('region', { name: '페이데이 서비스 소개', hidden: true });
  expect(within(intro).getByAltText('우리금융그룹')).toBeInTheDocument();
  expect(intro.querySelector('.desktop-presentation__payday-logo img[src="/brand/symbol.svg"]')).toBeInTheDocument();
  expect(intro.querySelector('.desktop-presentation__payday-logo img[src="/brand/wordmark-horizontal.svg"]')).toBeInTheDocument();
  expect(screen.getByTitle('페이데이 휴대폰 화면')).toHaveAttribute('src', '/demo/');
});
