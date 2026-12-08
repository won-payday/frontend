import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from './Button';
it('버튼 클릭을 전달하고 비활성 버튼은 실행하지 않는다', async () => {
  const onClick = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(<Button onClick={onClick}>분석 시작</Button>);
  await user.click(screen.getByRole('button', { name: '분석 시작' }));
  expect(onClick).toHaveBeenCalledTimes(1);
  rerender(<Button disabled onClick={onClick}>분석 시작</Button>);
  await user.click(screen.getByRole('button', { name: '분석 시작' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('요청 처리 중에는 비활성화하고 완료 후 다시 조작할 수 있다', async () => {
  const onClick = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(<Button loading onClick={onClick}>확인 중</Button>);
  const button = screen.getByRole('button', { name: '확인 중' });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  await user.click(button);
  expect(onClick).not.toHaveBeenCalled();
  rerender(<Button onClick={onClick}>확인</Button>);
  await user.click(screen.getByRole('button', { name: '확인' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});
