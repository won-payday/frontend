import { useEffect, useId, useRef, useState } from 'react';
import './loading-state.css';
import './request-indicator.css';
export function RequestIndicator({ onCancel, blocking = false, message, execution = blocking && !message }: { onCancel?: () => void; blocking?: boolean; message?: string; execution?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [visible, setVisible] = useState(false);
  const cancellable = Boolean(onCancel);
  useEffect(() => {
    const dialog = ref.current;
    const timer = setTimeout(() => {
      if (cancellable || blocking) {
        if (dialog?.isConnected && !dialog.open) dialog.showModal();
      }
      else setVisible(true);
    }, blocking ? 0 : 250);
    return () => {
      clearTimeout(timer);
      if (dialog?.open) dialog.close();
    };
  }, [cancellable, blocking]);
  if (!onCancel && !blocking) return <><div className="app-loading-sr" role="status">{visible ? "처리 중" : ""}</div><div className={`app-loading-progress${visible ? ' is-visible' : ''}`} role="progressbar" aria-label="처리 중" aria-hidden={!visible}><i /></div></>;
  return (
    <dialog
      className="request-indicator"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel?.();
      }}
    >
      <div className="request-indicator-body" role="status">
        <span className="app-loading-dots is-visible" aria-hidden="true"><i /><i /><i /></span>
        <strong id={titleId}>{message ?? (execution ? '실행 결과를 확인하고 있어요' : '요청을 처리하고 있어요')}</strong>
        {execution && <p>중복 실행을 방지하기 위해 결과를 확인할 때까지 기다려 주세요.</p>}
      </div>
      {onCancel && (
        <button type="button" className="request-cancel" onClick={onCancel}>
          취소
        </button>
      )}
    </dialog>
  );
}
