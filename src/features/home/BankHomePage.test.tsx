import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { BankHomePage } from './BankHomePage';

const renderBankHomePage = () =>
  render(
    <MemoryRouter>
      <BankHomePage />
    </MemoryRouter>,
  );

describe('BankHomePage', () => {
  it('이벤트 안내를 닫을 수 있다', () => {
    renderBankHomePage();

    expect(
      screen.getByText('겨울 이벤트와 새로운 혜택을 확인해 보세요.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '이벤트 안내 닫기' }));
    expect(
      screen.queryByText('겨울 이벤트와 새로운 혜택을 확인해 보세요.'),
    ).not.toBeInTheDocument();
  });

  it('추천, 생활, 그룹 서비스를 표시한다', () => {
    renderBankHomePage();

    const recommendations = screen.getByLabelText('추천 서비스 모음');
    const dailyServices = screen.getByLabelText('생활 서비스 모음');

    expect(
      screen.getByRole('heading', { name: '추천서비스' }),
    ).toBeInTheDocument();
    expect(
      within(recommendations).getByRole('link', { name: /우리WON 페이데이/ }),
    ).toHaveAttribute('href', '/payday/intro');
    expect(within(dailyServices).getByText('우리WON지갑')).toBeInTheDocument();
    expect(within(dailyServices).getByText('쿠폰함')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '우리금융그룹 서비스' }),
    ).toBeInTheDocument();
    expect(screen.getByText('저축은행')).toBeInTheDocument();
    expect(screen.getByText('꿀머니')).toBeInTheDocument();
  });

  it('겨울 프로모션과 계좌 잔액 숨김을 제공한다', () => {
    renderBankHomePage();

    const hero = screen.getByRole('region', { name: '겨울 프로모션' });
    const account = screen.getByRole('region', { name: '대표 계좌' });

    expect(
      within(hero).getByRole('img', { name: '겨울 프로모션 배너 이미지 위치' }),
    ).toBeInTheDocument();
    expect(
      within(hero).getByRole('heading', { name: /따뜻한 겨울/ }),
    ).toBeInTheDocument();
    expect(within(account).getByText('3,450,000원')).toBeInTheDocument();

    fireEvent.click(within(account).getByRole('button', { name: '잔액숨김' }));
    expect(within(account).getByText('•••••••원')).toBeInTheDocument();
    expect(
      within(account).getByRole('button', { name: '잔액보기' }),
    ).toBeInTheDocument();

    fireEvent.click(within(account).getByRole('button', { name: '잔액보기' }));
    expect(within(account).getByText('3,450,000원')).toBeInTheDocument();
    expect(
      within(account).getByRole('button', { name: '잔액숨김' }),
    ).toBeInTheDocument();
  });

  it('이벤트 캐러셀은 이전·다음 이벤트를 순환한다', () => {
    renderBankHomePage();

    fireEvent.click(screen.getByRole('button', { name: '이전 이벤트' }));
    expect(
      screen.getByRole('heading', { name: '아이유 탁상용 캘린더 증정' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음 이벤트' }));
    expect(
      screen.getByRole('heading', { name: '이번 월급, 어떻게 나눌까?' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('이벤트 자동 넘김을 정지하고 다시 재생한다', () => {
    vi.useFakeTimers();
    const { unmount } = renderBankHomePage();

    try {
      fireEvent.click(
        screen.getByRole('button', { name: '이벤트 자동 넘김 정지' }),
      );
      act(() => vi.advanceTimersByTime(8000));
      expect(
        screen.getByRole('heading', { name: '이번 월급, 어떻게 나눌까?' }),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: '이벤트 자동 넘김 재생' }),
      );
      act(() => vi.advanceTimersByTime(8000));
      expect(
        screen.getByRole('heading', { name: '아이유 탁상용 캘린더 증정' }),
      ).toBeInTheDocument();
    } finally {
      unmount();
      vi.useRealTimers();
    }
  });

  it('배너 이미지 로드에 실패하면 대체 이미지를 표시한다', () => {
    renderBankHomePage();

    fireEvent.error(
      screen.getByRole('img', { name: '이번 월급, 어떻게 나눌까?' }),
    );

    expect(
      screen.getByRole('img', {
        name: '이번 월급, 어떻게 나눌까? 이미지 위치',
      }),
    ).toBeInTheDocument();
  });

  it('지원하지 않는 홈 기능을 누르면 안내하고 잠시 뒤 닫는다', () => {
    vi.useFakeTimers();
    const { unmount } = renderBankHomePage();
    const status = screen.getByRole('status');
    const unavailableFeatures = [
      ['홈계좌설정', '홈 계좌 설정'],
      ['계좌 설정', '계좌 설정'],
      ['전체계좌보기', '전체 계좌 보기'],
      ['추천 서비스 더 보기', '추천 서비스'],
      ['우리금융그룹 서비스 더 보기', '그룹 서비스'],
    ];

    try {
      for (const [buttonName, feature] of unavailableFeatures) {
        fireEvent.click(screen.getByRole('button', { name: buttonName }));
        expect(status.textContent).toBe(
          `${feature} 기능은 이 화면에서 제공하지 않아요.`,
        );
      }

      act(() => vi.advanceTimersByTime(2200));
      expect(status.textContent).toBe('');
    } finally {
      unmount();
      vi.useRealTimers();
    }
  });
});
