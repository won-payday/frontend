import { CircleAlert, Info } from 'lucide-react';
import { Button } from './Button';
import { LoadingState } from './LoadingState';
export function StatusPanel({ state, message, onRetry, retryPending = false }: { state: 'loading' | 'error' | 'empty'; message?: string; onRetry?: () => void; retryPending?: boolean }) {
  if (state === 'loading') return <LoadingState label={message} />;
  const Icon = state === 'error' ? CircleAlert : Info;
  return <div className={`status-panel status-panel--${state}`} role={state === 'error' ? 'alert' : 'status'}>
    <Icon size={22} aria-hidden="true" />
    <p>{message || (state === 'error' ? '잠시 문제가 발생했어요.' : '표시할 정보가 없어요.')}</p>
    {state === 'error' && onRetry && <Button variant="secondary" disabled={retryPending} aria-busy={retryPending} onClick={onRetry}>{retryPending ? '다시 불러오는 중…' : '다시 시도'}</Button>}
  </div>;
}
