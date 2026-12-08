import type { ExecutionReceipt, PlanLine } from '../../api/dashboard';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { formatWon, formatKoreanDateTime } from '../../utils/format';
import { LINE_LABEL } from '../dashboard/dashboardView';
import './execution-receipts.css';

const RESULT_LABEL: Record<ExecutionReceipt['status'], string> = {
  PENDING: '접수되어 결과를 확인하고 있어요.',
  SUCCEEDED: '실행 완료',
  PARTIALLY_SUCCEEDED: '일부 실행 완료',
  FAILED: '실행 실패',
  DEFERRED: '실행 보류',
  UNKNOWN: '결과 확인 필요',
};
const RESULT_SYMBOL: Record<ExecutionReceipt['status'], string> = {
  PENDING: '…', SUCCEEDED: '✓', PARTIALLY_SUCCEEDED: '◐', FAILED: '×', DEFERRED: '!', UNKNOWN: '!',
};

type Props = {
  receipt?: ExecutionReceipt;
  error?: string;
  lines: PlanLine[];
  headingRef: (heading: HTMLHeadingElement | null) => void;
  onRetry: () => void;
};

/** 선택한 실행 건의 서버 영수증만 표시한다. 계획 전체의 실행 결과로 합산하지 않는다. */
export function ExecutionResultPanel({ receipt, error, lines, headingRef, onRetry }: Props) {
  if (error !== undefined) return <StatusPanel state="error" message={error} onRetry={onRetry} />;
  const line = lines.find(item => item.lineId === receipt?.lineId);
  const target = line?.targetLabel ?? (line ? LINE_LABEL[line.category] : '거래 항목 확인 필요');
  const status = receipt?.status ?? 'PENDING';
  return <>
    <section className="execution-result-panel" data-status={status} aria-labelledby="execution-result-title">
      <h2 id="execution-result-title" ref={headingRef} tabIndex={-1}>실행 결과</h2>
      {receipt && <p className="execution-result-target">{target}</p>}
      <div className="execution-result-status" role="status" aria-atomic="true">
        <div className="execution-result-emblem" aria-hidden="true">{RESULT_SYMBOL[status]}</div>
        <p>{receipt ? RESULT_LABEL[status] : '실행 결과 조회 중…'}</p>
        {receipt && <div className="execution-result-values">
          <div className="execution-outcome-grid">
            <div className="live-money-row execution-actual"><span>실제 실행액</span><strong>{formatWon(receipt.executedKrw)}</strong></div>
            <div className="live-money-row execution-remaining"><span>현재 미실행 잔여액</span><strong>{formatWon(receipt.remainingKrw)}</strong></div>
          </div>
          <div className="execution-result-meta">
            <div className="live-money-row"><span>요청 출금액</span><strong>{formatWon(receipt.requestedKrw)}</strong></div>
            <p>조회 기준 · {formatKoreanDateTime(receipt.asOf)}</p>
          </div>
          {receipt.reason && <p>{receipt.reason}</p>}
        </div>}
      </div>
    </section>
    {receipt?.status === 'UNKNOWN' && <button onClick={onRetry}>실행 결과 다시 조회</button>}
  </>;
}
