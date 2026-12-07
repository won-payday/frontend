import { useEffect, useRef, useState } from 'react';
import './loading-state.css';
export function RequestIndicator({ onCancel }: { onCancel?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    const timer = setTimeout(() => {
      if (onCancel) dialog?.showModal();
      else setVisible(true);
    }, 250);
    return () => {
      clearTimeout(timer);
      dialog?.close();
    };
  }, [onCancel]);
  if (!onCancel) return <><div className="app-loading-sr" role="status">{visible ? "처리 중" : ""}</div><div className={`app-loading-progress${visible ? ' is-visible' : ''}`} role="progressbar" aria-label="처리 중" aria-hidden={!visible}><i /></div></>;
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
