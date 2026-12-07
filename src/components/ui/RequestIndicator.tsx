import { useEffect, useRef } from 'react';
export function RequestIndicator({ onCancel }: { onCancel?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const timer = setTimeout(() => dialog?.showModal(), 180);
    return () => {
      clearTimeout(timer);
      dialog?.close();
    };
  }, []);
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
