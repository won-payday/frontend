import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AdminInfoTip } from './AdminInfoTip';
import AdminConsolePreview from './AdminConsolePreview';

it('정보 아이콘은 키보드로 설명을 열고 Escape로 닫으며 포커스를 복원한다', async () => {
  const user = userEvent.setup();
  render(<AdminInfoTip label="접속" description="최근 신호를 기준으로 추정합니다."/>);
  const trigger = screen.getByRole('button', { name: '접속 도움말' });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('region', { name: '접속 설명' })).not.toBeInTheDocument();
  await user.tab();
  expect(trigger).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const panel = screen.getByRole('region', { name: '접속 설명' });
  expect(panel).toHaveTextContent('최근 신호를 기준으로 추정합니다.');
  expect(trigger).toHaveAttribute('aria-controls', panel.id);
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

it('두 번째 설명을 열거나 바깥을 누르면 이전 설명을 닫는다', async () => {
  const user = userEvent.setup();
  render(<><AdminInfoTip label="공지" description="학생 공지"/><AdminInfoTip label="초기화" description="상태 초기화"/><button>다른 작업</button></>);
  const first = screen.getByRole('button', { name: '공지 도움말' });
  const second = screen.getByRole('button', { name: '초기화 도움말' });
  await user.click(first);
  expect(first).toHaveAttribute('aria-expanded', 'true');
  await user.click(second);
  expect(first).toHaveAttribute('aria-expanded', 'false');
  expect(second).toHaveAttribute('aria-expanded', 'true');
  await user.click(screen.getByRole('button', { name: '다른 작업' }));
  expect(second).toHaveAttribute('aria-expanded', 'false');
  await user.click(second);
  fireEvent.resize(window);
  expect(second).toHaveAttribute('aria-expanded', 'false');
});

it('관리자 화면의 도움말은 실제 처리 없이 설명만 제공한다', async () => {
  const user = userEvent.setup();
  render(<AdminConsolePreview/>);
  const labels = ['데이터 갱신', 'DB 등록 사용자', '현재 접속', '월급 지급 가능', '알림 동의', '시연 준비 현황', '사용자 관리', '시연 초기화', '운영 내역'];
  for (const label of labels) {
    const trigger = screen.getByRole('button', { name: label + ' 도움말' });
    await user.click(trigger);
    expect(screen.getByRole('region', { name: label + ' 설명' })).toBeVisible();
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  }
  expect(screen.getByText('아직 운영 내역이 없어요')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('실시간 공지')).not.toBeInTheDocument();
  expect(screen.getByRole('button', {name:'전체 계정 초기화'})).toBeEnabled();
  expect(screen.getByText('마지막 시안 작업 · 시안 초기 상태')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '시안 갱신' })).not.toBeInTheDocument();
});

it('학생은 P01 DB 가입자로 집계되고 표준 원천의 기지급 월급은 다시 지급하지 않는다', async () => {
  const user = userEvent.setup();
  render(<AdminConsolePreview/>);
  expect(screen.getByText('학생 5명 포함')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '학생 가입자 5' }));
  const row = screen.getByRole('row', { name: /학생 01/ });
  expect(within(row).getByText('학생 · P01')).toBeInTheDocument();
  expect(within(row).getByText('지급 완료')).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: '월급 지급' })).toBeDisabled();
});
