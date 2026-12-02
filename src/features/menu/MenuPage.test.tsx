import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuPage } from './MenuPage';

function renderMenuPage() {
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  });

  return render(
    <MemoryRouter>
      <MenuPage />
    </MemoryRouter>,
  );
}

describe('MenuPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('X를 누르면 메뉴를 최근 이용 및 즐겨찾기 목록에서 제거한다', () => {
    renderMenuPage();
    const recentAndFavorites = screen.getByRole('region', { name: '최근 및 즐겨찾기' });

    fireEvent.click(screen.getByRole('button', { name: '최근/즐겨찾기 우리WON 페이데이 삭제' }));

    expect(within(recentAndFavorites).queryByRole('link', { name: '우리WON 페이데이' })).not.toBeInTheDocument();
    expect(within(recentAndFavorites).getByText('등록된 서비스가 없어요.')).toBeInTheDocument();
  });

  it('더보기 선택 시 이번 시연에서 제공하지 않는다고 안내한다', () => {
    renderMenuPage();

    fireEvent.click(screen.getByRole('button', { name: /더보기/ }));

    expect(screen.getByRole('status')).toHaveTextContent('최근/즐겨찾기 더보기는 이번 시연에서 제공하지 않아요.');
  });
});
