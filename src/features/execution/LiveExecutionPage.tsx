import './execution-layout.css';
import './execution-receipts.css';
import '../allocation/plan-visuals.css';
import { QuerySkeleton } from '../../components/ui/Skeleton';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Wallet } from 'lucide-react';
import { useSession } from '../../app/SessionContext';
import { DEMO_DATE } from '../demo/publicScenario';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { apiDashboardService, type PlanLine, type ExecutionReceipt } from '../../api/dashboard';
import { apiOnboardingService, assetsKey } from '../../api/onboarding';
import { accountName } from '../onboarding/onboardingView';
import { workflowApi, WorkflowConflict, WorkflowRejected, type Check, type Quote } from '../../api/analysis';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { useLiveAction } from '../allocation/useLiveAction';
import { LINE_LABEL, receiptsForLine } from '../dashboard/dashboardView';
import { formatWon, toKstDate, formatKoreanDateTime } from '../../utils/format';

const RECEIPT_STATUS = { PENDING: '접수 중', SUCCEEDED: '실행 완료', PARTIALLY_SUCCEEDED: '일부 실행 완료', FAILED: '실행 실패', DEFERRED: '실행 보류', UNKNOWN: '결과 확인 필요' } as const;

// API-27의 과거 완료 영수증은 ID가 누락된 진행 중 실행의 증거가 아니다.
export function recoverPendingReceipt(executions: ExecutionReceipt[], lineId: string) {
  const pending = executions.filter(e => e.lineId === lineId && (e.status === 'PENDING' || e.status === 'UNKNOWN'));
  return pending.length === 1 ? pending[0] : undefined;
}

function QuoteDetails({ quote, label }: { quote: Quote; label?: string }) {
  return <section className="execution-quote" aria-label="상환 견적">
    <h3>상환 견적{label ? ' · ' + label : ''}</h3>
    <dl>
      <div><dt>상환 원금</dt><dd>{formatWon(quote.principalKrw)}</dd></div>
      <div><dt>수수료</dt><dd>{formatWon(quote.feeKrw)}</dd></div>
      <div><dt>정산 이자</dt><dd>{formatWon(quote.settlementInterestKrw)}</dd></div>
      <div><dt>기타 비용</dt><dd>{formatWon(quote.otherCostKrw)}</dd></div>
      <div className="execution-quote-total"><dt>총 출금</dt><dd>{formatWon(quote.totalDebitKrw)}</dd></div>
      <div><dt>유효기한</dt><dd>{quote.validUntil ?? '확인 필요'}</dd></div>
    </dl>
  </section>;
}

export function LiveExecutionPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const id = params.get('planId') ?? state?.planId;
  return id ? (
    <Execution key={id} id={id} initialLine={state?.lineId} />
  ) : (
    <Link to="/dashboard">대시보드에서 배분 계획 확인하기</Link>
  );
}
function Execution({ id, initialLine }: { id: string; initialLine?: string }) {
  const { publicDemo } = useSession();
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: ['dashboard', 'plan', id],
    queryFn: ({ signal }) => apiDashboardService.getPlan(id, signal),
    staleTime: 0,
  });
  const accounts = useQuery({
    queryKey: assetsKey(),
    queryFn: ({ signal }) => apiOnboardingService.getAssets(signal),
    enabled: Boolean(detail.data?.latest.some(line => line.timing !== 'KEEP' && line.targetAccountRef)),
    staleTime: 0,
  });
  const [check, setCheck] = useState<Check | null>(null);
  const checkHeading = useRef<HTMLHeadingElement>(null);
  const focusedReceipt = useRef('');
  useEffect(() => { if (check) checkHeading.current?.focus(); }, [check]);
  const [notice, setNotice] = useState('');
  const [reapprovalRequired, setReapprovalRequired] = useState(false);
  const [unresolvedLine, setUnresolvedLine] = useState('');
  const [receiptId, setReceiptId] = useState('');
  const attachReceiptHeading = useCallback((heading: HTMLHeadingElement | null) => {
    if (!heading) {
      focusedReceipt.current = '';
      return;
    }
    if (!receiptId || focusedReceipt.current === receiptId) return;
    focusedReceipt.current = receiptId;
    heading.focus();
  }, [receiptId]);
  const action = useLiveAction(async () => {
    setCheck(null);
    await detail.refetch({ throwOnError: true });
  });
  async function findExecution(lineId: string) {
    const refreshed = await detail.refetch();
    if (!refreshed.isSuccess) return;
    const existing = recoverPendingReceipt(refreshed.data.executions, lineId);
    if (existing) {
      setReceiptId(existing.executionId);
      setUnresolvedLine('');
      setCheck(null);
    }
  }
  const receipt = useQuery({
    queryKey: ['payday', 'receipt', receiptId],
    enabled: Boolean(receiptId),
    queryFn: ({ signal }) => workflowApi.receipt(receiptId, signal),
    refetchInterval: (q) =>
      q.state.data?.status === 'PENDING' && !q.state.error ? 1500 : false,
    staleTime: 0,
  });
  useEffect(() => {
    if (receipt.data && receipt.data.status !== 'PENDING')
      void client.invalidateQueries({ queryKey: ['dashboard'] });
  }, [client, receipt.data]);
  if (detail.isError)
    return (
      <>
        <StatusPanel
          state="error"
          message={detail.error.message}
          onRetry={() => void (action.needsRefresh ? action.refresh() : detail.refetch())}
        />
        {action.feedback}
        {unresolvedLine && <button type="button" disabled={detail.isFetching || action.pending} onClick={() => void findExecution(unresolvedLine)}>기존 실행 내역 다시 조회</button>}
        <Link to="/dashboard">대시보드로</Link>
      </>
    );
  if (!detail.data)
    return (
      <QuerySkeleton label="배분 계획을 확인하고 있어요." variant="page" />
    );
  const { plan, latest, approvalQuotes, executions } = detail.data;
  const entries = initialLine
    ? latest.filter((l) => l.lineId === initialLine)
    : latest;
  const hasUnsettledExecution = executions.some(e => e.status === 'PENDING' || e.status === 'UNKNOWN');
  const awaitingReceipt =
    Boolean(receiptId) &&
    (!receipt.data ||
      receipt.data.status === 'PENDING' ||
      receipt.data.status === 'UNKNOWN' ||
      receipt.isError);
  const today = publicDemo ? DEMO_DATE : toKstDate(new Date());
  const needsApproval = plan.status === 'READY_FOR_CONFIRMATION' || check?.requiresReapproval || reapprovalRequired;
  function verify(line: PlanLine) {
    if (line.executionDate !== today) return;
    if (!plan.approvalId || line.executionTotalKrw == null) return;
    if (executions.some(e => e.lineId === line.lineId && ['PENDING', 'UNKNOWN'].includes(e.status))) return;
    const prior = receiptsForLine(executions, line.lineId).at(-1);
    if (prior && (prior.remainingKrw == null || prior.remainingKrw <= 0))
      return;
    const requestedKrw = prior ? prior.remainingKrw! : line.executionTotalKrw;
    const quote = approvalQuotes.find(item => item.lineId === line.lineId)?.quote;
    if (line.purpose === 'EXTRA_REPAYMENT' && (!quote || quote.totalDebitKrw !== requestedKrw)) {
      setNotice('최신 상환 견적을 확인한 뒤 다시 시도해 주세요.');
      setReapprovalRequired(true);
      void detail.refetch();
      return;
    }
    const body = {
      approvalId: plan.approvalId,
      planVersion: plan.version,
      requestedKrw,
      ...(line.purpose === 'EXTRA_REPAYMENT'
        ? { requestedPrincipalKrw: quote!.principalKrw }
        : {}),
    };
    setCheck(null);
    void action.submit(
      'check' + line.lineId + JSON.stringify(body),
      async (opts) => {
        const result = await workflowApi.check(id, line.lineId, body, opts);
        setCheck(result);
        if (result.requiresReapproval) { setReapprovalRequired(true); void detail.refetch(); }
        if (result.existingExecutionId) {
          setReceiptId(result.existingExecutionId);
        } else if (
          result.issues.some((issue) => issue.code === 'EXECUTION_IN_PROGRESS')
        ) {
          setUnresolvedLine(line.lineId);
          await findExecution(line.lineId);
        }
      },
      false,
    );
  }
  return (
    <section className="payday-scope pd-dash live-flow live-execution">
      <header className="execution-product-intro">
        <small>{needsApproval ? '1. 계획 승인' : '2. 실행 현황'}</small>
        <h1>배분 계획 확인</h1>
        <p>{needsApproval ? '배분 금액과 실행 조건을 확인한 뒤 승인해 주세요.' : '항목별 실행 일정과 처리 결과를 확인해 주세요.'}</p>
      </header>
      {receiptId &&
        (receipt.isError ? (
          <StatusPanel
            state="error"
            message={receipt.error.message}
            onRetry={() => void receipt.refetch()}
          />
        ) : (
          <section className="execution-result-panel" data-status={receipt.data?.status ?? 'PENDING'} aria-labelledby="execution-result-title">
            <h2 id="execution-result-title" ref={attachReceiptHeading} tabIndex={-1}>실행 결과</h2>
            {receipt.data && <p className="execution-result-target">{latest.find(line => line.lineId === receipt.data?.lineId)?.targetLabel ?? (latest.find(line => line.lineId === receipt.data?.lineId) ? LINE_LABEL[latest.find(line => line.lineId === receipt.data?.lineId)!.category] : '거래 항목 확인 필요')}</p>}
            <div className="execution-result-status" role="status" aria-atomic="true">
            <div className="execution-result-emblem" aria-hidden="true">{receipt.data?.status === 'SUCCEEDED' ? '✓' : receipt.data?.status === 'FAILED' ? '×' : receipt.data?.status === 'PARTIALLY_SUCCEEDED' ? '◐' : receipt.data?.status === 'PENDING' || !receipt.data ? '…' : '!'}</div>
            <p>
            {receipt.data
              ? {
                  PENDING: '접수되어 결과를 확인하고 있어요.',
                  SUCCEEDED: '실행 완료',
                  PARTIALLY_SUCCEEDED: '일부 실행 완료',
                  FAILED: '실행 실패',
                  DEFERRED: '실행 보류',
                  UNKNOWN: '결과 확인 필요',
                }[receipt.data.status]
              : '실행 결과 조회 중…'}{' '}
            </p>
            {receipt.data && <div className="execution-result-values">
              <div className="execution-outcome-grid">
                <div className="live-money-row execution-actual"><span>실제 실행액</span><strong>{formatWon(receipt.data.executedKrw)}</strong></div>
                <div className="live-money-row execution-remaining"><span>현재 미실행 잔여액</span><strong>{formatWon(receipt.data.remainingKrw)}</strong></div>
              </div>
              <div className="execution-result-meta">
                <div className="live-money-row"><span>요청 출금액</span><strong>{formatWon(receipt.data.requestedKrw)}</strong></div>
                <p>조회 기준 · {formatKoreanDateTime(receipt.data.asOf)}</p>
              </div>
              {receipt.data.reason && <p>{receipt.data.reason}</p>}
            </div>}
            </div>
          </section>
        ))}
      {receipt.data?.status === 'UNKNOWN' && (
        <button onClick={() => void receipt.refetch()}>
          실행 결과 다시 조회
        </button>
      )}
      {receipt.data && !receipt.isError && <h2 className="execution-detail-heading">배분 계획 및 상품별 내역</h2>}
      <div className={receipt.data && !receipt.isError ? "execution-product-summary execution-summary-secondary" : "execution-product-summary"}><Wallet size={20} aria-hidden="true" /><span>선택한 배분 원금</span><strong>{formatWon(plan.principalKrw)}</strong><div className="live-money-row"><span>미배분 급여</span><strong>{formatWon(plan.unallocatedKrw)}</strong></div></div>
      {initialLine && <Link to={'/execution?planId=' + encodeURIComponent(id)}>전체 배분 계획 보기</Link>}
      <fieldset
        disabled={
          action.pending || action.needsRefresh || action.awaitingOutcome ||
          awaitingReceipt ||
          Boolean(unresolvedLine) ||
          detail.isFetching
        }
      >
        {entries.map((l) => (
          <section key={l.lineId} className="pd-card execution-product-line" data-kind={l.timing === 'KEEP' ? 'keep' : 'direct'}>
            <div className="execution-line-heading"><div><small>{l.timing === 'KEEP' ? '계좌 유지·기관 처리' : '직접 실행'}</small><h2>{LINE_LABEL[l.category]}</h2></div><strong aria-label={'계획 배분액 ' + formatWon(l.amountKrw)}>{formatWon(l.amountKrw)}</strong></div>
            {l.targetLabel && <small className="live-meta">{l.targetLabel}</small>}
            {l.timing !== 'KEEP' && <div className="live-money-row"><span>계획 총출금액</span><strong>{formatWon(l.executionTotalKrw)}</strong></div>}
            {l.timing !== 'KEEP' && <p>출금 계좌 · {accounts.isSuccess && !accounts.isError
              ? (() => { const account = accounts.data.accounts.find(a => a.accountRef === l.targetAccountRef); return account ? accountName(account) : '확인 필요'; })()
              : '확인 필요'}</p>}
            <p>
              {l.timing === 'KEEP'
                ? (l.executionDate ? `기존 약정 처리 예정 · ${l.executionDate}` : '계좌에 유지')
                : (l.executionDate ?? '실행일 확인 필요')}
            </p>
            {receiptsForLine(executions, l.lineId)
              .map((e) => (
                <div key={e.executionId}>
                  <div className="execution-receipt-row" data-status={e.status}>
                    <span className="execution-status-label"><span aria-hidden="true" className="execution-state-dot" />{RECEIPT_STATUS[e.status]}</span>
                    <div className="live-money-row execution-inline-actual"><span>실제 실행액</span><strong>{formatWon(e.executedKrw)}</strong></div>
                    <div className="live-money-row"><span>요청 출금액</span><strong>{formatWon(e.requestedKrw)}</strong></div>
                    {e.reason && <small>{e.reason}</small>}
                  </div>

                </div>
              ))}
            {l.timing !== 'KEEP' && executions.some(e => e.lineId === l.lineId) && (
              <div className="live-money-row execution-line-remaining"><span>현재 미실행 잔여액</span><strong>{formatWon(receiptsForLine(executions, l.lineId).at(-1)?.remainingKrw)}</strong></div>
            )}
            {l.conditions.length > 0 && <div className="execution-conditions"><b>실행 조건</b>{l.conditions.map((c, n) => <p key={n}>{c}</p>)}</div>}
            {l.timing === 'KEEP' && <span className="execution-keep-status"><CheckCircle2 size={16} aria-hidden="true" /> 직접 실행 대상 아님</span>}
            {l.timing !== 'KEEP' && l.executionDate && l.executionDate !== today && (
              <p>{l.executionDate < today ? '실행일이 지나 현재 실행할 수 없어요.' : '예정된 실행일에 다시 확인해 주세요.'}</p>
            )}
            {plan.approvalId &&
              ['APPROVED', 'PARTIALLY_EXECUTED'].includes(plan.status) &&
              !reapprovalRequired &&
              l.timing !== 'KEEP' &&
              l.executionTotalKrw != null && (
                <button
                  disabled={l.executionDate !== today || executions.some(
                    (e) => e.lineId === l.lineId && (e.status === 'PENDING' || e.status === 'UNKNOWN'),
                  ) || (() => {
                    const last = receiptsForLine(executions, l.lineId).at(-1);
                    return !!last && (last.remainingKrw == null || last.remainingKrw <= 0);
                  })()}
                  onClick={() => verify(l)}
                >
                  실행 전 확인
                </button>
              )}
          </section>
        ))}
        {approvalQuotes.map(({ lineId, quote }) => (
          <QuoteDetails key={lineId} quote={quote} label={latest.find(line => line.lineId === lineId)?.targetLabel ?? undefined} />
        ))}
        {needsApproval && (
          <button className="live-primary-action"
            disabled={hasUnsettledExecution}
            onClick={() => {
              const body = {
                planVersion: plan.version,
                confirmed: true as const,
                confirmedQuotes: approvalQuotes.map(({ lineId, quote }) => ({
                  lineId,
                  quoteRef: quote.quoteRef,
                })),
              };
              void action.submit(
                'approve' + JSON.stringify(body),
                async (opts) => {
                  try {
                    await workflowApi.approve(id, body, opts);
                    setNotice('');
                    setReapprovalRequired(false);
                  } catch (error) {
                    if (!(error instanceof WorkflowConflict) || (opts.uncertain && error.code !== 'QUOTE_CHANGED' && error.code !== 'STALE_VERSION')) throw error;
                    setReapprovalRequired(true);
                    setNotice(
                      error.code === 'QUOTE_CHANGED'
                        ? '견적이 바뀌었어요. 최신 금액과 유효기한을 확인한 뒤 다시 승인해 주세요.'
                        : error.message,
                    );
                  }
                  setCheck(null);
                  // Approval is settled (success or explicit conflict). A failed read must not replay the write.
                  const refreshed = await detail.refetch();
                  if (!refreshed.isSuccess) setNotice('최신 계획 조회에 실패했어요. 다시 조회한 뒤 확인해 주세요.');
                },
              );
            }}
          >
            이 계획 승인하기
          </button>
        )}
        {check && (
          <section className="pd-card execution-check-panel">
            <h2 ref={checkHeading} tabIndex={-1}>실행 전 확인 결과</h2>
            <p>대상 항목 · {latest.find(line => line.lineId === check.lineId)?.targetLabel ?? (latest.find(line => line.lineId === check.lineId) ? LINE_LABEL[latest.find(line => line.lineId === check.lineId)!.category] : '확인 필요')}</p>
            <div className="live-summary execution-check-amounts">
              <div className="live-money-row execution-requested"><span>요청 출금액</span><strong>{formatWon(check.requestedKrw)}</strong></div>
              <div className="live-money-row"><span>현재 미실행 잔여액</span><strong>{formatWon(check.remainingKrw)}</strong></div>
              <div className="live-money-row"><span>현재 실행 가능</span><strong>{formatWon(check.currentlyExecutableKrw)}</strong></div>
            </div>
            {check.quote && <QuoteDetails quote={check.quote} />}
            {check.expiresAt && <p>확인 유효기한 {formatKoreanDateTime(check.expiresAt)}</p>}
            {check.issues.map((i) => (
              <p key={i.code}>{i.message}</p>
            ))}
            {check.status === 'READY' && (check.remainingKrw == null || check.currentlyExecutableKrw == null) && <p className="live-notice" role="status">미실행 잔여액 또는 실행 가능 금액을 확인하지 못했어요. 실행 전 확인을 다시 해 주세요.</p>}
            {check.status === 'READY' &&
              check.requestedKrw > 0 &&
              check.remainingKrw != null && check.requestedKrw <= check.remainingKrw &&
              check.currentlyExecutableKrw != null && check.requestedKrw <= check.currentlyExecutableKrw &&
              Boolean(check.expiresAt) && !check.requiresReapproval &&
              !reapprovalRequired &&
              check.approvalId === plan.approvalId && check.planVersion === plan.version &&
              check.checkRef &&
              !check.existingExecutionId && (
                <button className="live-primary-action"
                  onClick={() => {
                    if (!check.expiresAt || !Number.isFinite(Date.parse(check.expiresAt)) || Date.parse(check.expiresAt) <= Date.now()) {
                      setCheck(null);
                      setNotice('실행 전 확인이 만료되었어요. 다시 확인해 주세요.');
                      return;
                    }
                    const body = {
                      checkRef: check.checkRef!,
                      approvalId: check.approvalId,
                      planVersion: check.planVersion,
                      requestedKrw: check.requestedKrw,
                      confirmed: true as const,
                    };
                    void action.submit(
                      'execute' + JSON.stringify(body),
                      async (opts) => {
                        try {
                          const r = await workflowApi.execute(
                            id,
                            check.lineId,
                            body,
                            opts,
                          );
                          setReceiptId(r.executionId);
                          setNotice('');
                        } catch (error) {
                          if (error instanceof WorkflowRejected) {
                            setCheck(null);
                            throw error;
                          }
                          if (!(error instanceof WorkflowConflict) || error.code !== 'EXECUTION_IN_PROGRESS') throw error;
                          setNotice(error.message);
                          if (error.code === 'EXECUTION_IN_PROGRESS') {
                            if (error.executionId)
                              setReceiptId(error.executionId);
                            else {
                              setUnresolvedLine(check.lineId);
                              await findExecution(check.lineId);
                            }
                          }
                        }
                        setCheck(null);
                      },
                    );
                  }}
                >
                  확인한 금액으로 모의 실행
                </button>
              )}
          </section>
        )}
      </fieldset>
      {executions.length > 0 && <section className="pd-card execution-receipt-list" aria-label="실행 내역 조회">
        <h2>실행 내역 조회</h2>
        {executions.map(e => <button key={e.executionId} type="button" className="execution-receipt-link" data-status={e.status} aria-pressed={receiptId === e.executionId} disabled={action.pending} onClick={() => setReceiptId(e.executionId)}><span><b>{latest.find(line => line.lineId === e.lineId)?.targetLabel ?? (latest.find(line => line.lineId === e.lineId) ? LINE_LABEL[latest.find(line => line.lineId === e.lineId)!.category] : '실행 결과 조회')}</b><small>{RECEIPT_STATUS[e.status]} · 요청 {formatWon(e.requestedKrw)}</small></span><span aria-hidden="true">›</span></button>)}
      </section>}
      {notice && <p className="live-notice" role="status">{notice}</p>}
      {unresolvedLine && (
        <>
          <p role="status">처리 중인 실행 번호를 확인하지 못했어요. 과거 실행 내역을 이번 결과로 판단하지 않아요. 새 실행 전에 기존 결과를 확인해 주세요.</p>
          <button disabled={detail.isFetching || action.pending} onClick={() => void findExecution(unresolvedLine)}>
            기존 실행 내역 다시 조회
          </button>
        </>
      )}
      {action.feedback}

    </section>
  );
}
