import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { apiDashboardService, type PlanLine } from '../../api/dashboard';
import { workflowApi, WorkflowConflict, WorkflowRejected, type Check } from '../../api/analysis';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { useLiveAction } from '../allocation/useLiveAction';
import { LINE_LABEL } from '../dashboard/dashboardView';
import { formatWon } from '../../utils/format';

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
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: ['dashboard', 'plan', id],
    queryFn: ({ signal }) => apiDashboardService.getPlan(id, signal),
    staleTime: 0,
  });
  const [check, setCheck] = useState<Check | null>(null);
  const [notice, setNotice] = useState('');
  const [unresolvedLine, setUnresolvedLine] = useState('');
  const [receiptId, setReceiptId] = useState('');
  const action = useLiveAction(async () => {
    setCheck(null);
    await detail.refetch({ throwOnError: true });
  });
  async function findExecution(lineId: string) {
    const refreshed = await detail.refetch();
    if (!refreshed.isSuccess) return;
    const existing = refreshed.data.executions.find(
      (e) =>
        e.lineId === lineId &&
        (e.status === 'PENDING' || e.status === 'UNKNOWN'),
    );
    if (existing) {
      setReceiptId(existing.executionId);
      setUnresolvedLine('');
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
      <StatusPanel
        state="error"
        message={detail.error.message}
        onRetry={() => void (action.needsRefresh ? action.refresh() : detail.refetch())}
      />
    );
  if (!detail.data)
    return (
      <StatusPanel state="loading" message="배분 계획을 확인하고 있어요." />
    );
  const { plan, latest, approvalQuotes, executions } = detail.data;
  const entries = initialLine
    ? latest.filter((l) => l.lineId === initialLine)
    : latest;
  const awaitingReceipt =
    Boolean(receiptId) &&
    (!receipt.data ||
      receipt.data.status === 'PENDING' ||
      receipt.data.status === 'UNKNOWN' ||
      receipt.isError);
  function verify(line: PlanLine) {
    if (!plan.approvalId || line.executionTotalKrw == null) return;
    const prior = executions.find((e) => e.lineId === line.lineId);
    if (prior && (prior.remainingKrw == null || prior.remainingKrw === 0))
      return;
    const requestedKrw = prior ? prior.remainingKrw! : line.executionTotalKrw;
    const body = {
      approvalId: plan.approvalId,
      planVersion: plan.version,
      requestedKrw,
      ...(line.purpose === 'EXTRA_REPAYMENT'
        ? { requestedPrincipalKrw: line.amountKrw }
        : {}),
    };
    setCheck(null);
    void action.submit(
      'check' + line.lineId + JSON.stringify(body),
      async (opts) => {
        const result = await workflowApi.check(id, line.lineId, body, opts);
        setCheck(result);
        if (result.requiresReapproval) void detail.refetch();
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
    <section className="payday-scope pd-dash live-flow">
      <h1>배분 계획 확인</h1>
      <p>배분 원금 {formatWon(plan.principalKrw)}</p>
      <fieldset
        disabled={
          action.pending || action.needsRefresh || action.awaitingOutcome ||
          awaitingReceipt ||
          Boolean(unresolvedLine) ||
          detail.isFetching
        }
      >
        {entries.map((l) => (
          <section key={l.lineId} className="pd-card">
            <h2>{LINE_LABEL[l.category]}</h2>
            <p>
              {l.targetLabel} {formatWon(l.amountKrw)}
            </p>
            <p>
              {l.timing === 'KEEP'
                ? '계좌에 유지'
                : (l.executionDate ?? '실행일 확인 필요')}
            </p>
            {executions
              .filter((e) => e.lineId === l.lineId)
              .map((e) => (
                <div key={e.executionId}>
                  <p>
                    실행 금액 {formatWon(e.executedKrw)} · 남은 금액{' '}
                    {formatWon(e.remainingKrw)}
                  </p>
                  <button onClick={() => setReceiptId(e.executionId)}>
                    실행 결과 조회
                  </button>
                </div>
              ))}
            {l.conditions.map((c, n) => (
              <p key={n}>{c}</p>
            ))}
            {plan.approvalId &&
              ['APPROVED', 'PARTIALLY_EXECUTED'].includes(plan.status) &&
              l.timing !== 'KEEP' &&
              l.executionTotalKrw != null && (
                <button
                  disabled={executions.some(
                    (e) =>
                      e.lineId === l.lineId &&
                      (e.status === 'PENDING' ||
                        e.status === 'UNKNOWN' ||
                        e.remainingKrw == null ||
                        e.remainingKrw === 0),
                  )}
                  onClick={() => verify(l)}
                >
                  실행 전 확인
                </button>
              )}
          </section>
        ))}
        {approvalQuotes.map(({ lineId, quote }) => (
          <p key={lineId}>
            상환 원금 {formatWon(quote.principalKrw)} · 수수료{' '}
            {formatWon(quote.feeKrw)} · 총 출금 {formatWon(quote.totalDebitKrw)}{' '}
            · 유효기한 {quote.validUntil}
          </p>
        ))}
        {(plan.status === 'READY_FOR_CONFIRMATION' ||
          check?.requiresReapproval) && (
          <button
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
                  } catch (error) {
                    if (!(error instanceof WorkflowConflict) || opts.uncertain) throw error;
                    setNotice(
                      error.code === 'QUOTE_CHANGED'
                        ? '견적이 바뀌었어요. 최신 금액과 유효기한을 확인한 뒤 다시 승인해 주세요.'
                        : error.message,
                    );
                  }
                  setCheck(null);
                  await detail.refetch();
                },
              );
            }}
          >
            이 계획 승인하기
          </button>
        )}
        {check && (
          <section className="pd-card">
            <h2>실행 전 확인 결과</h2>
            <p>
              요청 금액 {formatWon(check.requestedKrw)} · 현재 실행 가능{' '}
              {formatWon(check.currentlyExecutableKrw)}
            </p>
            {check.issues.map((i) => (
              <p key={i.code}>{i.message}</p>
            ))}
            {check.status === 'READY' &&
              check.checkRef &&
              !check.existingExecutionId && (
                <button
                  onClick={() => {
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
                          if (!(error instanceof WorkflowConflict) || error.code !== 'EXECUTION_IN_PROGRESS' || opts.uncertain) throw error;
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
      {notice && <p role="status">{notice}</p>}
      {unresolvedLine && (
        <button
          disabled={detail.isFetching}
          onClick={() => void findExecution(unresolvedLine)}
        >
          기존 실행 내역 다시 조회
        </button>
      )}
      {action.feedback}
      {receiptId &&
        (receipt.isError ? (
          <StatusPanel
            state="error"
            message={receipt.error.message}
            onRetry={() => void receipt.refetch()}
          />
        ) : (
          <p role="status">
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
            {receipt.data && formatWon(receipt.data.executedKrw)}{' '}
            {receipt.data?.reason}
          </p>
        ))}
      {receipt.data?.status === 'UNKNOWN' && (
        <button onClick={() => void receipt.refetch()}>
          실행 결과 다시 조회
        </button>
      )}
      <Link to="/dashboard">대시보드로</Link>
    </section>
  );
}
