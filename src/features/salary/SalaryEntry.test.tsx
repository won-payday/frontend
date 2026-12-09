import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { SalaryEntry } from './SalaryEntry';

function setup(requiredReserve: number | null | undefined, remainingMode = false, available = 2_300_000) {
  const onStart = vi.fn();
  render(<MemoryRouter><SalaryEntry salary={{ employer: '우리기획', creditedDate: '2026-12-08',
    amount: 3_200_000, available, requiredReserve }} remainingMode={remainingMode} onStart={onStart} /></MemoryRouter>);
  const field = screen.getByRole('textbox', { name: '나눌 금액' });
  const submit = screen.getByRole('button', { name: remainingMode ? '남은 돈 나눠 보기' : '내 월급 나눠 보기' });
  const enter = (amount: string) => {
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: amount } });
    fireEvent.blur(field);
  };
  return { onStart, field, submit, enter };
}

it.each([false, true])('신규·기존 급여 입력(%s)의 실제 입금액, 상한, 필수 예상액 및 남길 월급을 구분한다', remainingMode => {
  const { enter, submit, onStart } = setup(1_500_000, remainingMode);
  expect(screen.getByText('3,200,000원')).toBeInTheDocument();
  expect(screen.getByText('2,300,000원', { selector: 'dd' })).toBeInTheDocument();
  expect(screen.getByText('1,500,000원', { selector: 'dd' })).toBeInTheDocument();
  expect(screen.getByText('최소 1,500,000원부터 배분할 수 있어요.')).toBeInTheDocument();
  enter('2000000');
  expect(screen.getByText('급여통장에 남길 월급 300,000원')).toBeInTheDocument();
  fireEvent.click(submit);
  expect(onStart).toHaveBeenCalledWith(2_000_000);
});

it('필수 배정 예상액 바로 아래와 상한 초과는 막고 정확한 경계값은 허용한다', () => {
  const { field, enter, submit, onStart } = setup(1_500_000);
  enter('1499999');
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('필수 배정을 위해 최소 1,500,000원이 필요해요.')).toHaveClass('salary-hint--error');
  expect(submit).toBeDisabled();
  enter('1500000');
  expect(submit).toBeEnabled();
  enter('1500001');
  expect(submit).toBeEnabled();
  enter('2300001');
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('배분 가능한 금액을 초과했어요.')).toBeInTheDocument();
  expect(submit).toBeDisabled();
  expect(onStart).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '전액 입력' }));
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  expect(onStart).toHaveBeenCalledWith(2_300_000);
});

it('필수 예상액 0원은 확인된 값이며 null은 제출을 차단한다', () => {
  const { submit } = setup(null);
  expect(screen.getByText('확인 필요')).toBeInTheDocument();
  expect(submit).toBeDisabled();
});

it('필수 예상액이 0원이어도 원금 20만원 하한은 유지한다', () => {
  const { enter, submit } = setup(0);
  enter('199999');
  expect(submit).toBeDisabled();
  enter('200000');
  expect(submit).toBeEnabled();
});

it('필수 예상액이 최대 배분액을 초과하면 유효한 범위를 표시하지 않는다', () => {
  const { submit } = setup(2_500_000);
  expect(screen.queryByText(/부터 배분할 수 있어요\./)).not.toBeInTheDocument();
  expect(screen.getByText('필수 배정을 위해 최소 2,500,000원이 필요해요.')).toBeInTheDocument();
  expect(submit).toBeDisabled();
});

it('10자리 금액을 생략하지 않고 표시하며 상한 초과는 차단한다', () => {
  const { field, enter, submit } = setup(0);
  enter('9999999999');
  expect(field).toHaveValue('9,999,999,999원');
  expect(submit).toBeDisabled();
});

it('입력칸에 포커스한 상태에서도 쉼표와 원을 유지한다', () => {
  const { field } = setup(0);
  fireEvent.focus(field);
  expect(field).toHaveValue('2,300,000원');
  fireEvent.change(field, { target: { value: '1234567' } });
  expect(field).toHaveValue('1,234,567원');
});

it('숫자는 입력칸 끝에만 추가되고 중간 수정은 끝으로 되돌린다', async () => {
  const user = userEvent.setup();
  const { field } = setup(0);
  const input = field as HTMLInputElement;
  await user.click(field);
  await user.keyboard('{Home}9');

  expect(field).toHaveValue('23,000,009원');
  expect(input.selectionStart).toBe(input.value.length - 1);
});

it('원 뒤에서 Backspace를 눌러도 커서를 복원하고 다음 숫자를 지운다', async () => {
  const user = userEvent.setup();
  const { field } = setup(0);
  const input = field as HTMLInputElement;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);

  await user.keyboard('{Backspace}');
  expect(field).toHaveValue('2,300,000원');
  expect(input.selectionStart).toBe('2,300,000'.length);

  await user.keyboard('{Backspace}');
  expect(field).toHaveValue('230,000원');
});

it('0원은 안내 문구로 표시하고 0 또는 00만으로 금액을 만들지 않는다', () => {
  const { field, submit } = setup(0, false, 0);
  expect(field).toHaveValue('');
  expect(field).toHaveAttribute('placeholder', '금액을 입력하세요.');

  fireEvent.click(screen.getByRole('button', { name: '0' }));
  fireEvent.click(screen.getByRole('button', { name: '00' }));
  expect(field).toHaveValue('');

  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: '00' } });
  expect(field).toHaveValue('');
  expect(submit).toBeDisabled();
});

