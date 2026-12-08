import { Button } from './Button';
import './loading-state.css';

type Props = {
  message: string;
  pending: boolean;
  onRetry?: () => void;
  onRefresh?: () => void;
};

/** A retry resends the original request; a refresh only reads the latest state. */
export function RecoveryFeedback({ message, pending, onRetry, onRefresh }: Props) {
  return (
    <div className="recovery-feedback" role="alert">
      <p>{message}</p>
      {(onRetry || onRefresh) && (
        <div className="recovery-feedback-actions">
          {onRetry && <Button variant="secondary" disabled={pending} onClick={onRetry}>같은 요청 다시 시도</Button>}
          {onRefresh && <Button variant="secondary" disabled={pending} onClick={onRefresh}>최신 상태 다시 조회</Button>}
        </div>
      )}
    </div>
  );
}
