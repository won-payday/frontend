import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LoadingState } from './LoadingState';
import { StatusPanel } from './StatusPanel';

it('빠른 요청 중에는 로딩 애니메이션을 노출하지 않고 지연 시 표시한다', () => {
  vi.useFakeTimers();
  try {
    const { container } = render(<LoadingState label="상태 확인" />);
    expect(screen.getByRole('status')).toHaveAccessibleName('상태 확인');
    expect(container.querySelector('.app-loading-dots')).not.toHaveClass('is-visible');
    act(() => { vi.advanceTimersByTime(180); });
    expect(container.querySelector('.app-loading-dots')).toHaveClass('is-visible');
  } finally { vi.useRealTimers(); }
});
it('오류 안내와 재시도는 유지한다', () => {
  const retry = vi.fn();
  render(<StatusPanel state="error" message="조회 실패" onRetry={retry} />);
  expect(screen.getByRole('alert')).toHaveTextContent('조회 실패');
  screen.getByRole('button', { name: '다시 시도' }).click();
  expect(retry).toHaveBeenCalledOnce();
});

it('재조회 중에는 상태 패널의 재시도 버튼을 비활성화한다', () => {
  const retry = vi.fn();
  render(<StatusPanel state="error" message="조회 실패" onRetry={retry} retryPending />);
  const button = screen.getByRole('button', { name: '다시 불러오는 중…' });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  button.click();
  expect(retry).not.toHaveBeenCalled();
});
