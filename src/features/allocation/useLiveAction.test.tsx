import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WorkflowConflict, WorkflowRejected } from '../../api/analysis';
import { useLiveAction } from './useLiveAction';

function Harness({ task, refresh, signature = 'request' }: {
  task: (opts: { key: string; signal: AbortSignal }) => Promise<void>;
  refresh: () => Promise<unknown>;
  signature?: string;
}) {
  const action = useLiveAction(refresh);
  return <>
    <button disabled={action.pending || action.needsRefresh} onClick={() => void action.submit(signature, task)}>요청</button>
    {action.needsRefresh && <button onClick={() => void action.refresh()}>오류 화면 다시 시도</button>}
    {action.feedback}
  </>;
}

it('응답 유실은 동일 요청 키로 다시 시도한다', async () => {
  const task = vi.fn<(opts: { key: string; signal: AbortSignal }) => Promise<void>>().mockRejectedValueOnce(new Error('연결 실패')).mockResolvedValue(undefined);
  render(<Harness task={task} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  fireEvent.click(await screen.findByRole('button', { name: '같은 요청 다시 시도' }));
  expect(task).toHaveBeenCalledTimes(2);
  expect(task.mock.calls[0][0].key).toBe(task.mock.calls[1][0].key);
});

it('버전 충돌은 오래된 요청을 버리고 최신 조회 성공 후 새 요청을 허용한다', async () => {
  const task = vi.fn<(opts: { key: string; signal: AbortSignal }) => Promise<void>>().mockRejectedValueOnce(new WorkflowConflict('버전 변경', 'STALE_VERSION')).mockResolvedValue(undefined);
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<Harness task={task} refresh={refresh} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  const button = await screen.findByRole('button', { name: '최신 상태 다시 조회' });
  expect(screen.queryByRole('button', { name: '같은 요청 다시 시도' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '요청' })).toBeDisabled();
  fireEvent.click(button);
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '요청' })).toBeEnabled());
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(task).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  expect(task.mock.calls[0][0].key).not.toBe(task.mock.calls[1][0].key);
});

it('서버가 입력 오류로 거부하면 같은 요청 재시도 버튼을 표시하지 않는다', async () => {
  const task = vi.fn().mockRejectedValue(new WorkflowRejected('입력값 확인', 422));
  render(<Harness task={task} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('입력값 확인');
  expect(screen.queryByRole('button', { name: '같은 요청 다시 시도' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '최신 상태 다시 조회' })).not.toBeInTheDocument();
});

it('충돌 복구 조회가 실패한 뒤 오류 화면에서 성공하면 입력 잠금을 해제한다', async () => {
  const task = vi.fn().mockRejectedValue(new WorkflowConflict('버전 변경', 'STALE_VERSION'));
  const refresh = vi.fn().mockRejectedValueOnce(new Error('조회 실패')).mockResolvedValueOnce(undefined);
  render(<Harness task={task} refresh={refresh} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  fireEvent.click(await screen.findByRole('button', { name: '최신 상태 다시 조회' }));
  expect(await screen.findByText('조회 실패')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '요청' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '오류 화면 다시 시도' }));
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '요청' })).toBeEnabled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});


it('응답 유실 뒤 거절되더라도 기존 요청 키를 보존하고 다른 요청을 차단한다', async () => {
  const task = vi.fn<(opts: { key: string; signal: AbortSignal }) => Promise<void>>()
    .mockRejectedValueOnce(new Error('연결 실패'))
    .mockRejectedValueOnce(new WorkflowRejected('입력값 확인', 422))
    .mockResolvedValueOnce(undefined);
  render(<Harness task={task} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  fireEvent.click(await screen.findByRole('button', { name: '같은 요청 다시 시도' }));
  await screen.findByText('입력값 확인');
  fireEvent.click(screen.getByRole('button', { name: '같은 요청 다시 시도' }));
  await vi.waitFor(() => expect(task).toHaveBeenCalledTimes(3));
  expect(new Set(task.mock.calls.map(([opts]) => opts.key)).size).toBe(1);
});

it('확정 거절된 동일 입력을 새 키로 다시 전송하지 않는다', async () => {
  const task = vi.fn().mockRejectedValue(new WorkflowRejected('입력값 확인', 422));
  render(<Harness task={task} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  await screen.findByText('입력값 확인');
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  expect(task).toHaveBeenCalledTimes(1);
});


it('여러 확정 거절 서명을 기억하여 이전 입력 재전송을 차단한다', async () => {
  const task = vi.fn().mockRejectedValue(new WorkflowRejected('입력값 확인', 422));
  const refresh = vi.fn();
  const { rerender } = render(<Harness task={task} refresh={refresh} signature="A" />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  await screen.findByText('입력값 확인');
  rerender(<Harness task={task} refresh={refresh} signature="B" />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '요청' })).toBeEnabled());
  rerender(<Harness task={task} refresh={refresh} signature="A" />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  expect(task).toHaveBeenCalledTimes(2);
});
it('빈 오류 메시지에도 동일 키 복구 버튼을 표시한다', async () => {
  const task = vi.fn().mockRejectedValue(new Error(''));
  render(<Harness task={task} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  expect(await screen.findByRole('button', { name: '같은 요청 다시 시도' })).toBeInTheDocument();
});


it('미확정 버전 충돌 후 최신 조회를 허용하되 원래 키는 유지한다', async () => {
  const task = vi.fn<(opts: { key: string; signal: AbortSignal }) => Promise<void>>()
    .mockRejectedValueOnce(new Error('연결 실패'))
    .mockRejectedValueOnce(new WorkflowConflict('버전 변경', 'STALE_VERSION'))
    .mockResolvedValueOnce(undefined);
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<Harness task={task} refresh={refresh} />);
  fireEvent.click(screen.getByRole('button', { name: '요청' }));
  fireEvent.click(await screen.findByRole('button', { name: '같은 요청 다시 시도' }));
  await screen.findByText('버전 변경');
  fireEvent.click(screen.getByRole('button', { name: '최신 상태 다시 조회' }));
  await screen.findByText(/최신 상태를 조회했어요/);
  fireEvent.click(screen.getByRole('button', { name: '같은 요청 다시 시도' }));
  await vi.waitFor(() => expect(task).toHaveBeenCalledTimes(3));
  expect(new Set(task.mock.calls.map(([opts]) => opts.key)).size).toBe(1);
});
