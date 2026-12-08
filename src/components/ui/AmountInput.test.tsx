import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AmountInput } from './AmountInput';
function Harness() {
  const [value, setValue] = useState('');
  return <AmountInput label="배분 금액" value={value} onChange={setValue} />;
}
it('숫자 키는 입력하고 문자 키는 무시한다', async () => {
  render(<Harness />);
  const input = screen.getByRole('textbox', { name: '배분 금액' });
  await userEvent.setup().type(input, '12a34');
  expect(input).toHaveValue('1234');
});

it('음수나 소수를 붙여넣어도 기존 금액을 유지하고, 숫자 붙여넣기와 지우기를 허용한다', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  const input = screen.getByRole('textbox', { name: '배분 금액' });
  await user.type(input, '50');
  for (const invalid of ['-200', '12.34']) {
    await user.keyboard('{Control>}a{/Control}');
    await user.paste(invalid);
    expect(input).toHaveValue('50');
  }
  await user.clear(input);
  expect(input).toHaveValue('');
  await user.paste('200');
  expect(input).toHaveValue('200');
});

it('천 단위 표시를 사용해도 중간 자리 수정 시 커서와 숫자 원본을 유지한다', async () => {
  function FormattedHarness() {
    const [value, setValue] = useState('123456');
    return <><AmountInput label="금액" value={value} onChange={setValue} thousands /><output>{value}</output></>;
  }
  const user = userEvent.setup();
  render(<FormattedHarness />);
  const input = screen.getByRole('textbox', { name: '금액' }) as HTMLInputElement;
  expect(input).toHaveValue('123,456');
  await user.click(input);
  input.setSelectionRange(2, 2);
  await user.keyboard('9');
  expect(input).toHaveValue('1,293,456');
  expect(screen.getByText('1293456')).toBeInTheDocument();
  expect(input.selectionStart).toBe(4);
});
