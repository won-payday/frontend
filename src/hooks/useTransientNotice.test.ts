import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useTransientNotice } from './useTransientNotice';

it('새 안내가 기존 만료 시간을 초기화하고 종료 시 타이머를 정리한다', () => {
  vi.useFakeTimers();
  try {
    const { result, unmount } = renderHook(() => useTransientNotice(2400));
    act(() => result.current.show('첫 안내'));
    act(() => vi.advanceTimersByTime(2000));
    act(() => result.current.show('새 안내'));
    act(() => vi.advanceTimersByTime(400));
    expect(result.current.notice).toBe('새 안내');
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current.notice).toBe('');
    act(() => result.current.show('종료 전 안내'));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});
