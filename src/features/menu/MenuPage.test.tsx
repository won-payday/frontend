import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuPage } from './MenuPage';

function renderMenuPage() {
  return render(
    <MemoryRouter>
      <MenuPage />
    </MemoryRouter>,
  );
}

describe('MenuPage', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    sessionStorage.removeItem('payday-menu-history:preview');
  });

  it('X를 누르면 메뉴를 최근 이용 및 즐겨찾기 목록에서 제거한다', () => {
    const view = renderMenuPage();
    const recentAndFavorites = screen.getByRole('region', { name: '최근 및 즐겨찾기' });

    fireEvent.click(screen.getByRole('button', { name: '최근/즐겨찾기 우리WON 페이데이 삭제' }));

    expect(within(recentAndFavorites).queryByRole('link', { name: '우리WON 페이데이' })).not.toBeInTheDocument();
    expect(within(recentAndFavorites).getByText('등록된 서비스가 없어요.')).toBeInTheDocument();
    expect(within(recentAndFavorites).getByRole('heading', { name: '최근/즐겨찾기' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: '편의 서비스' })).getByRole('link', { name: '우리WON 페이데이' })).toBeInTheDocument();
    view.unmount();
    const reopened = renderMenuPage();
    const emptyRegion = screen.getByRole('region', { name: '최근 및 즐겨찾기' });
    expect(within(emptyRegion).getByText('등록된 서비스가 없어요.')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('region', { name: '편의 서비스' })).getByRole('link', { name: '우리WON 페이데이' }));
    reopened.unmount();
    renderMenuPage();
    const restored = screen.getByRole('region', { name: '최근 및 즐겨찾기' });
    expect(within(restored).getByRole('link', { name: '우리WON 페이데이' })).toBeInTheDocument();
    fireEvent.click(within(restored).getByRole('button', { name: '우리WON 페이데이 즐겨찾기 추가' }));
    expect(within(restored).getByRole('button', { name: '우리WON 페이데이 즐겨찾기 해제' })).toBeInTheDocument();
  });

  it('메뉴에 처음 들어오면 편의 서비스 섹션으로 즉시 이동한다', () => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    const scrollIntoView = vi.fn<(options: ScrollIntoViewOptions) => void>();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      renderMenuPage();

      const convenience = screen.getByRole('region', { name: '편의 서비스' });
      expect(convenience.id).toBe('convenience');
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'instant' });
      expect(scrollIntoView.mock.contexts[0]).toBe(convenience);
    } finally {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', original);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('스크롤 위치에 맞는 분류를 선택하고 펼친 분류에서 해당 섹션으로 이동한다', () => {
    let scrollOffset = 0;
    const sectionPositions: Record<string, number> = {
      transfer: 420, accounts: 790, foreign: 1320, bills: 1590,
      products: 1830, cards: 2250, benefits: 2510, convenience: 2790,
    };
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(3500);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = sectionPositions[this.id];
      return top === undefined ? new DOMRect(0, 58, 300, 50) : new DOMRect(0, top - scrollOffset, 300, 200);
    });

    renderMenuPage();
    expect(screen.queryByRole('button', { name: '메뉴 분류 펼치기' })).not.toBeInTheDocument();

    scrollOffset = 650;
    fireEvent.scroll(window);
    expect(screen.getByRole('button', { name: '계좌조회/관리' })).toHaveAttribute('aria-current', 'location');

    const products = screen.getByRole('region', { name: '상품' });
    const scrollIntoView = vi.fn();
    Object.defineProperty(products, 'scrollIntoView', { value: scrollIntoView });
    fireEvent.click(screen.getByRole('button', { name: '메뉴 분류 펼치기' }));
    fireEvent.click(screen.getByRole('button', { name: '상품' }));

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(screen.getByRole('button', { name: '메뉴 분류 펼치기' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('더보기 선택 시 이번 시연에서 제공하지 않는다고 안내한다', () => {
    renderMenuPage();

    fireEvent.click(screen.getByRole('button', { name: /더보기/ }));

    expect(screen.getByRole('status')).toHaveTextContent('최근/즐겨찾기 더보기는 이번 시연에서 제공하지 않아요.');
  });

  it('참고 화면의 메뉴 항목을 표시하면서 우리WON 페이데이를 즐겨찾기에 유지한다', () => {
    renderMenuPage();
    const recentAndFavorites = screen.getByRole('region', { name: '최근 및 즐겨찾기' });

    expect(within(recentAndFavorites).getByRole('link', { name: '우리WON 페이데이' })).toBeInTheDocument();
    expect(screen.getByText('즉시/예약이체')).toBeInTheDocument();
    expect(screen.getByText('전체계좌조회')).toBeInTheDocument();
    expect(screen.getByText('ISA')).toBeInTheDocument();
    expect(screen.getByText('우리카드 둘러보기')).toBeInTheDocument();
  });
});

it('연속 안내는 이전 타이머가 새 안내를 지우지 않는다', () => {
  vi.useFakeTimers();
  const view = renderMenuPage();
  fireEvent.click(screen.getByRole('button', { name: /더보기/ }));
  act(() => { vi.advanceTimersByTime(1500); });
  fireEvent.click(screen.getByRole('button', { name: '인증/보안' }));
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByRole('status')).toHaveTextContent('인증/보안 서비스는 준비 중이에요.');
  act(() => { vi.advanceTimersByTime(1400); });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  view.unmount();
  vi.useRealTimers();
});
