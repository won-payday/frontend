import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PlanBar } from './PlanBar';

const lines = [
  { id: 'living', label: '생활비', amount: 300000 },
  { id: 'saving', label: '저축', amount: 100000 },
  { id: 'extra', label: '추가 상환', amount: 0 },
];

it('표시하는 양수 배분액의 비중과 금액을 선택 시 안내한다', () => {
  render(<PlanBar lines={lines} />);
  const living = screen.getByRole('button', { name: '생활비 300,000원 75.0%' });
  expect(screen.queryByRole('button', { name: /추가 상환/ })).not.toBeInTheDocument();
  fireEvent.click(living);
  expect(living).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('tooltip')).toHaveTextContent('생활비 · 300,000원 · 75.0%');
  fireEvent.pointerLeave(living.parentElement!.parentElement!);
  expect(screen.getByRole('tooltip')).toBeInTheDocument();
  fireEvent.click(living);
  expect(living).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('Escape로 선택한 배분 항목을 해제한다', () => {
  render(<PlanBar lines={lines} />);
  const saving = screen.getByRole('button', { name: '저축 100,000원 25.0%' });
  fireEvent.click(saving);
  fireEvent.keyDown(saving, { key: 'Escape' });
  expect(saving).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('키보드 포커스에서 포인터 선택으로 전환해도 이전 항목의 안내가 남지 않는다', () => {
  render(<PlanBar lines={lines} />);
  const living = screen.getByRole('button', { name: '생활비 300,000원 75.0%' });
  const saving = screen.getByRole('button', { name: '저축 100,000원 25.0%' });
  const livingMatches = vi.spyOn(living, 'matches').mockReturnValue(true);
  const savingMatches = vi.spyOn(saving, 'matches').mockReturnValue(false);
  try {
    fireEvent.focus(living);
    expect(screen.getByRole('tooltip')).toHaveTextContent('생활비 · 300,000원 · 75.0%');
    fireEvent.blur(living, { relatedTarget: saving });
    fireEvent.focus(saving);
    fireEvent.click(saving);
    fireEvent.pointerLeave(saving.parentElement!.parentElement!);
    expect(saving).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tooltip')).toHaveTextContent('저축 · 100,000원 · 25.0%');
    expect(living).toHaveAttribute('data-active', 'false');
  } finally {
    livingMatches.mockRestore();
    savingMatches.mockRestore();
  }
});
