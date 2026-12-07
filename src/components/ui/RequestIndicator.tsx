import { useEffect, useRef, useState } from 'react';
import './loading-state.css';
export function RequestIndicator({ onCancel, blocking = false }: { onCancel?: () => void; blocking?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  const cancellable = Boolean(onCancel);
  useEffect(() => {
    const dialog = ref.current;
    const timer = setTimeout(() => {
      if (cancellable || blocking) dialog?.showModal();
      else setVisible(true);
    }, blocking ? 0 : 250);
    return () => {
      clearTimeout(timer);
      dialog?.close();
    };
  }, [cancellable, blocking]);
  if (!onCancel && !blocking) return <><div className="app-loading-sr" role="status">{visible ? "처리 중" : ""}</div><div className={`app-loading-progress${visible ? ' is-visible' : ''}`} role="progressbar" aria-label="처리 중" aria-hidden={!visible}><i /></div></>;
  return (
    <dialog
      className="request-indicator"
      ref={ref}
      aria-label="처리 중"
      onCancel={(e) => {
        e.preventDefault();
        onCancel?.();
      }}
    >
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      {onCancel && (
        <button type="button" className="request-cancel" onClick={onCancel}>
          취소
        </button>
      )}
    </dialog>
  );
}
