import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Expense } from '../../api/onboarding';
import { ExpenseSheet } from './SetupSheets';

const unknownAmount: Expense = {
  scheduleId: 'EXP-UNKNOWN',
  itemType: 'MAINTENANCE_FEE', itemName: '관리비', counterpartyLabel: null,
  amountKrw: null,
  dueDay: 20,
  paymentMethod: 'BANK',
  paymentAccountRef: 'ACC-1',
  purpose: 'LIVING',
  active: true,
  certainty: 'ESTIMATED',
  expectedProcessingDate: null,
  sourceType: 'MOCK_SOURCE',
  sourceAmountKrw: null,
  sourceExpectedProcessingDate: null,
};

it('금액이 미확인인 정기지출은 0원으로 바꿔 빼지 않도록 목록에서 빼기를 막는다', () => {
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[]} defaultAccountRef="ACC-1" error={null} expense={unknownAmount} onClose={vi.fn()} onSave={onSave} saving={false} />);

  const remove = screen.getByRole('button', { name: '목록에서 빼기' });
  expect(remove).toBeDisabled();
  remove.click();
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText(/금액을 확인 중인 항목이라/)).toBeInTheDocument();
});
