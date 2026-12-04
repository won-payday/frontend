import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AmountInput } from './AmountInput';

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <AmountInput label="배분 금액" value={value} onChange={setValue} />;
}

function getInput() {
  return screen.getByRole('textbox', { name: '배분 금액' });
}

it('숫자는 그대로 입력된다', async () => {
  render(<Harness />);
  await userEvent.setup().type(getInput(), '1234');
  expect(getInput()).toHaveValue('1234');
});

it('숫자가 아닌 글자를 치면 입력되지 않고 기존 값이 유지된다', async () => {
  render(<Harness initial="12" />);
  const user = userEvent.setup();
  await user.type(getInput(), 'a');
  await user.type(getInput(), '-');
  await user.type(getInput(), '.');
  expect(getInput()).toHaveValue('12');
});

it('마이너스·소수점이 섞인 금액을 붙여넣으면 다른 금액으로 바꾸지 않고 막는다', async () => {
  render(<Harness />);
  const user = userEvent.setup();
  await user.click(getInput());
  await user.paste('-200');
  expect(getInput()).toHaveValue('');
  await user.paste('1.5');
  expect(getInput()).toHaveValue('');
});
