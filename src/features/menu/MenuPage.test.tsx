import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuPage } from './MenuPage';

describe('MenuPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('X를 누르면 메뉴를 최근 이용 및 즐겨찾기 목록에서 제거한다', () => {
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      disconnect() {}
    });

    render(
      <MemoryRouter>
        <MenuPage />
      </MemoryRouter>,
    );
    const recentAndFavorites = screen.getByRole('region', { name: '최근 및 즐겨찾기' });

    fireEvent.click(screen.getByRole('button', { name: '최근/즐겨찾기 우리WON 페이데이 삭제' }));

    expect(within(recentAndFavorites).queryByRole('link', { name: '우리WON 페이데이' })).not.toBeInTheDocument();
    expect(within(recentAndFavorites).getByText('등록된 서비스가 없어요.')).toBeInTheDocument();
  });
});
