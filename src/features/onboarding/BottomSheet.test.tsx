import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

it('시트가 열려 있으면 Tab과 Shift+Tab이 시트 안에서만 돈다', async () => {
  const user = userEvent.setup();
  render(
    <>
      <button type="button">뒤 화면 버튼</button>
      <BottomSheet onClose={vi.fn()} title="정기지출 추가">
        <button type="button">첫 버튼</button>
        <button type="button">마지막 버튼</button>
      </BottomSheet>
    </>,
  );

  expect(screen.getByRole('button', { name: '첫 버튼' })).toHaveFocus();
  // 첫 버튼 → 닫기(×) → 맨 끝으로 되돌아온다
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: '마지막 버튼' })).toHaveFocus();
  // 맨 끝에서 Tab을 누르면 시트의 처음(닫기)으로 돌아가고, 뒤 화면 버튼으로 나가지 않는다
  await user.tab();
  expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
  expect(screen.getByRole('button', { name: '뒤 화면 버튼', hidden: true })).not.toHaveFocus();
});

it('비활성 입력과 숨겨진 입력을 건너뛰고 활성 버튼에 포커스한다', () => {
  render(<BottomSheet title="설정" onClose={vi.fn()}><input disabled /><input type="hidden" /><button type="button">확인</button></BottomSheet>);
  expect(screen.getByRole('button', { name: '확인' })).toHaveFocus();
});

it('활성 입력이 없으면 닫기 버튼에 포커스한다', () => {
  render(<BottomSheet title="설정" onClose={vi.fn()}><input disabled /></BottomSheet>);
  expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
});
