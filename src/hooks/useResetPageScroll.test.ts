import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useResetPageScroll } from './useResetPageScroll';

it('화면 진입 시만 스크롤을 초기화하고 재렌더링 중에는 유지한다', () => {
  const element = document.createElement('div');
  const original = Object.getOwnPropertyDescriptor(document, 'scrollingElement');
  Object.defineProperty(document, 'scrollingElement', { configurable: true, value: element });
  try {
    element.scrollTop = 180;
    const { rerender, unmount } = renderHook(() => useResetPageScroll());
    expect(element.scrollTop).toBe(0);
    element.scrollTop = 120;
    rerender();
    expect(element.scrollTop).toBe(120);
    unmount();
  } finally {
    if (original) Object.defineProperty(document, 'scrollingElement', original);
    else Reflect.deleteProperty(document, 'scrollingElement');
  }
});

it('스크롤 요소가 없어도 오류를 발생시키지 않는다', () => {
  const original = Object.getOwnPropertyDescriptor(document, 'scrollingElement');
  Object.defineProperty(document, 'scrollingElement', { configurable: true, value: null });
  try {
    const mount = vi.fn(() => renderHook(() => useResetPageScroll()));
    expect(mount).not.toThrow();
  } finally {
    if (original) Object.defineProperty(document, 'scrollingElement', original);
    else Reflect.deleteProperty(document, 'scrollingElement');
  }
});
