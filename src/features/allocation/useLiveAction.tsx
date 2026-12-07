import { useEffect, useRef, useState } from 'react';
import { WorkflowConflict, WorkflowRejected } from '../../api/analysis';
import { newIdempotencyKey } from '../../api/onboarding';

type Task = (opts: { key: string; signal: AbortSignal }) => Promise<void>;

/** 응답 유실 시 같은 입력과 키를 다시 보낸다. 성공 후 조회는 별도의 읽기 요청이다. */
export function useLiveAction(onConflict?: () => Promise<unknown>) {
  const active = useRef<AbortController | null>(null);
  const retry = useRef<{ task: Task; key: string; signature: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [recovery, setRecovery] = useState<'retry' | 'refresh' | 'none'>('none');
  useEffect(() => () => active.current?.abort(), []);
  async function submit(signature: string, task: Task) {
    if (active.current || recovery === 'refresh') return;
    const attempt =
      retry.current?.signature === signature
        ? retry.current
        : { signature, task, key: newIdempotencyKey() };
    retry.current = attempt;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    setRecovery('none');
    try {
      await attempt.task({ key: attempt.key, signal: controller.signal });
      retry.current = null;
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : '처리하지 못했어요.');
        if (cause instanceof WorkflowConflict) {
          retry.current = null;
          setRecovery(onConflict ? 'refresh' : 'none');
        } else if (cause instanceof WorkflowRejected) {
          retry.current = null;
          setRecovery('none');
        } else {
          setRecovery('retry');
        }
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  async function refresh() {
    if (!onConflict || active.current || pending) return;
    setPending(true);
    try {
      await onConflict();
      setRecovery('none');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '최신 상태를 불러오지 못했어요.');
    } finally {
      setPending(false);
    }
  }
  return {
    pending,
    needsRefresh: recovery === 'refresh',
    submit,
    refresh,
    feedback: error && (
      <div role="alert">
        <p>{error}</p>
        {recovery === 'retry' && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (retry.current)
                void submit(retry.current.signature, retry.current.task);
            }}
          >
            같은 요청 다시 시도
          </button>
        )}
        {recovery === 'refresh' && (
          <button type="button" disabled={pending} onClick={() => void refresh()}>
            최신 상태 다시 조회
          </button>
        )}
      </div>
    ),
  };
}
