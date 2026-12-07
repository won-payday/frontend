import { useEffect, useRef, useState } from 'react';
import { newIdempotencyKey } from '../../api/onboarding';

type Task = (opts: { key: string; signal: AbortSignal }) => Promise<void>;

/** 응답 유실 시 같은 입력과 키를 다시 보낸다. 성공 후 조회는 별도의 읽기 요청이다. */
export function useLiveAction() {
  const active = useRef<AbortController | null>(null);
  const retry = useRef<{ task: Task; key: string; signature: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => active.current?.abort(), []);
  async function submit(signature: string, task: Task) {
    if (active.current) return;
    const attempt =
      retry.current?.signature === signature
        ? retry.current
        : { signature, task, key: newIdempotencyKey() };
    retry.current = attempt;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    try {
      await attempt.task({ key: attempt.key, signal: controller.signal });
      retry.current = null;
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : '처리하지 못했어요.');
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return {
    pending,
    submit,
    feedback: error && (
      <div role="alert">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => {
            if (retry.current)
              void submit(retry.current.signature, retry.current.task);
          }}
        >
          같은 요청 다시 시도
        </button>
      </div>
    ),
  };
}
