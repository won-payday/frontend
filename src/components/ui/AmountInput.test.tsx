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
