import { Button } from './Button';
import { LoadingState } from './LoadingState';
export function StatusPanel({ state, message, onRetry }: { state: 'loading' | 'error' | 'empty'; message?: string; onRetry?: () => void }) { if (state === 'loading') return <LoadingState label={message} />; return <div className="status-panel" role={state === 'error' ? 'alert' : 'status'}><p>{message || (state === 'error' ? '잠시 문제가 발생했어요.' : '표시할 정보가 없어요.')}</p>{state === 'error' && onRetry && <Button variant="secondary" onClick={onRetry}>다시 시도</Button>}</div>; }
