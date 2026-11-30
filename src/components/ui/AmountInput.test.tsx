import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AmountInput } from './AmountInput';
function Harness() { const [value, setValue] = useState(''); return <AmountInput label="배분 금액" value={value} onChange={setValue} />; }
it('숫자 이외의 문자를 제거한다', async () => { render(<Harness />); const input = screen.getByRole('textbox', { name: '배분 금액' }); await userEvent.setup().type(input, '12a34'); expect(input).toHaveValue('1234'); });
