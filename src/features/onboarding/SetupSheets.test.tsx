import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Account, Expense } from '../../api/onboarding';
import { createMockOnboardingService } from './mockOnboardingService';
import { ExpenseSheet } from './SetupSheets';

const account: Account = { accountRef: 'ACC-1', label: '급여통장', maskedNumber: null, institution: 'BANK', kind: 'BANK', balanceKrw: 100000, withdrawableKrw: 100000, asOf: null, isSalaryAccount: true, isLivingAccount: true, certainty: 'CONFIRMED' };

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
  render(<ExpenseSheet accounts={[account]} defaultAccountRef="ACC-1" error={null} expense={unknownAmount} onClose={vi.fn()} onSave={onSave} saving={false} />);

  const remove = screen.getByRole('button', { name: '목록에서 빼기' });
  expect(remove).toBeDisabled();
  remove.click();
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText(/금액을 확인 중인 항목이라/)).toBeInTheDocument();
});

it('기타 목적 및 카드 결제 일정의 금액만 수정하면 기존 분류와 결제수단을 보존한다', () => {
  const expense: Expense = { ...unknownAmount, itemType: 'OTHER', itemName: '기타 정기지출', purpose: 'OTHER', paymentMethod: 'CARD', amountKrw: 100000 };
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[account]} defaultAccountRef="ACC-1" error={null} expense={expense} onClose={vi.fn()} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: '금액' }), { target: { value: '150000' } });
  fireEvent.click(screen.getByRole('button', { name: '저장하기' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    itemType: 'OTHER', purpose: 'OTHER', itemName: expense.itemName,
    paymentMethod: 'CARD', paymentAccountRef: 'ACC-1', amountKrw: 150000, active: true,
  }));
});

it('목록에서 빼기는 아직 저장하지 않은 입력값 대신 원본의 모든 속성을 보낸다', () => {
  const expense: Expense = { ...unknownAmount, itemType: null, itemName: '기존 기타 일정', purpose: 'OTHER', paymentMethod: 'CARD', amountKrw: 100000, counterpartyLabel: '거래처' };
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[account]} defaultAccountRef="OTHER-ACCOUNT" error={null} expense={expense} onClose={vi.fn()} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: '금액' }), { target: { value: '150000' } });
  fireEvent.click(screen.getByRole('button', { name: '목록에서 빼기' }));
  expect(onSave).toHaveBeenCalledWith({
    scheduleId: expense.scheduleId, itemType: null, itemName: expense.itemName,
    counterpartyLabel: expense.counterpartyLabel, amountKrw: 100000, dueDay: 20,
    paymentMethod: 'CARD', paymentAccountRef: 'ACC-1', purpose: 'OTHER', active: false,
  });
});

it('기존 금융 목적 일정은 활성 수정하지 않고 원래 분류로 비활성화한다', () => {
  const expense: Expense = { ...unknownAmount, itemType: 'LOAN_INSTALLMENT', itemName: '기존 원리금 일정', purpose: 'DEBT', amountKrw: 100000 };
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[account]} defaultAccountRef="ACC-1" error={null} expense={expense} onClose={vi.fn()} onSave={onSave} saving={false} />);
  expect(screen.queryByRole('button', { name: '저장하기' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '목록에서 빼기' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ itemType: 'LOAN_INSTALLMENT', purpose: 'DEBT', active: false }));
});

it('미리보기에서 월세를 저장한 뒤 다시 열어 수정할 수 있다', async () => {
  const service = createMockOnboardingService({ delayMs: 0 });
  const original = (await service.getExpenses()).schedules.find(item => item.scheduleId === 'EXP-RENT')!;
  const onSave = vi.fn();
  const accounts = (await service.getAssets()).accounts;
  const view = render(<ExpenseSheet accounts={accounts} defaultAccountRef="" error={null} expense={original} onClose={vi.fn()} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: '금액' }), { target: { value: '560000' } });
  fireEvent.click(screen.getByRole('button', { name: '저장하기' }));
  const saved = await service.saveExpenses([onSave.mock.calls[0][0]], 'rent-first');
  const updated = saved.schedules.find(item => item.scheduleId === original.scheduleId)!;
  expect(updated.sourceType).toBe(original.sourceType);
  expect(updated.sourceAmountKrw).toBe(original.sourceAmountKrw);
  view.unmount();
  render(<ExpenseSheet accounts={accounts} defaultAccountRef="" error={null} expense={updated} onClose={vi.fn()} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: '금액' }), { target: { value: '570000' } });
  fireEvent.click(screen.getByRole('button', { name: '저장하기' }));
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ scheduleId: original.scheduleId, amountKrw: 570000, active: true }));
});

it('서버 허용 범위를 넘은 정기지출 금액을 제출하지 않는다', () => {
  const expense: Expense = { ...unknownAmount, amountKrw: 100000 };
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[account]} defaultAccountRef="ACC-1" error={null} expense={expense} onClose={vi.fn()} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: '금액' }), { target: { value: '9007199254740992' } });
  expect(screen.getByRole('button', { name: '저장하기' })).toBeDisabled();
  expect(onSave).not.toHaveBeenCalled();
});
it('조회된 출금 계좌에 없는 참조는 저장하지 않는다', () => {
  const onSave = vi.fn();
  render(<ExpenseSheet accounts={[]} defaultAccountRef="ACC-1" error={null} expense={{ ...unknownAmount, amountKrw: 100000 }} onClose={vi.fn()} onSave={onSave} saving={false} />);
  expect(screen.getByRole('button', { name: '저장하기' })).toBeDisabled();
  expect(onSave).not.toHaveBeenCalled();
});


it('정기지출 카드·출금일·계좌 선택을 키보드와 버튼으로 조작하고 기존 API payload를 유지한다', () => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<ExpenseSheet accounts={[account,{...account,accountRef:'ACC-2',label:'생활비통장',maskedNumber:'****1234'}]} defaultAccountRef="ACC-1" error={null} expense={null} onClose={onClose} onSave={onSave} saving={false}/>);
  const trigger = screen.getByRole('button',{name:'정기지출 항목 항목 선택'});
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded','true');
  fireEvent.keyDown(trigger,{key:'Escape'});
  expect(trigger).toHaveAttribute('aria-expanded','false');
  expect(trigger).toHaveFocus();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  fireEvent.click(within(screen.getByRole('group',{name:'정기지출 항목 선택 목록'})).getByRole('button',{name:'관리비',exact:true}));
  expect(trigger).toHaveAccessibleName('정기지출 항목 관리비');
  expect(trigger).toHaveFocus();
  fireEvent.change(screen.getByRole('textbox',{name:'금액'}),{target:{value:'150000'}});
  const date=screen.getByRole('button',{name:'매월 출금일 출금일 선택'});
  fireEvent.click(date);
  fireEvent.click(screen.getByRole('button',{name:'31일',exact:true}));
  expect(date).toHaveAccessibleName('매월 출금일 31일');
  const accountTrigger=screen.getByRole('button',{name:'출금 계좌 급여통장'});
  fireEvent.click(accountTrigger);
  fireEvent.click(screen.getByRole('button',{name:/생활비통장.*1234/}));
  expect(accountTrigger).toHaveAccessibleName(/출금 계좌 생활비통장.*1234/);
  fireEvent.click(screen.getByRole('button',{name:'저장하기'}));
  expect(onSave).toHaveBeenCalledWith({itemType:'MAINTENANCE_FEE',itemName:'관리비',counterpartyLabel:null,amountKrw:150000,dueDay:31,paymentMethod:'BANK',paymentAccountRef:'ACC-2',purpose:'LIVING',active:true});
});
