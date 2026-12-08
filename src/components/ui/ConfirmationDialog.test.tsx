import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ConfirmationDialog } from './ConfirmationDialog';

it('기존 모달 스타일, 참조 및 닫기 이벤트를 유지한다', () => {
  const ref = createRef<HTMLDialogElement>();
  const onClose = vi.fn();
  render(<ConfirmationDialog open ref={ref} onClose={onClose} aria-labelledby="confirm-title" className="extra"><h2 id="confirm-title">확인</h2></ConfirmationDialog>);
  const dialog = screen.getByRole('dialog', { name: '확인' });
  expect(ref.current).toBe(dialog);
  expect(dialog).toHaveClass('login-id-dialog', 'extra');
  fireEvent(dialog, new Event('close'));
  expect(onClose).toHaveBeenCalledOnce();
});
