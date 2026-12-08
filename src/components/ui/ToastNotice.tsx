export function ToastNotice({ message, className = '' }: { message: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {message && <div className={['toast-message', className].filter(Boolean).join(' ')}>{message}</div>}
    </div>
  );
}
