import './plan-visuals.css';
import { MeetingResult } from './MeetingResult';
import { PlanComparison, PlanDistribution, PlanChanges } from './PlanComparison';
import './edit-question-layout.css';
import { QuerySkeleton } from '../../components/ui/Skeleton';
import './live-flow.css';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Clock3 } from 'lucide-react';
import '../analysis/analysis.css';
import './analysis-product.css';
import './question-product.css';
import './allocation-editor.css';
import { Button } from '../../components/ui/Button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiAnalysisService,
  WorkflowRejected,
  type AnalysisSession,
  workflowApi,
  type AnalysisRun,
  type QuestionAnswer,
  type Candidate,
} from '../../api/analysis';
import type { PlanLine } from '../../api/dashboard';
import { FinancialEffects, ScoreComparison, RevisionEffectComparison } from './FinancialEffects';
import { formatWon } from '../../utils/format';
import { LINE_LABEL } from '../dashboard/dashboardView';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { useLiveAction } from './useLiveAction';
import { useSession } from '../../app/SessionContext';
import { removeRunReference, saveSelectionReference } from './runReference';
export { LiveExecutionPage } from '../execution/LiveExecutionPage';

const roleNames: Record<string, string> = {
  PUDDING: '푸딩',
  WIBEE: '위비',
  DOOJI: '두지',
};
type Edit = { lineId: string; amountKrw: number; executionDate: string | null };
export function LiveRunPage() {
  const [params] = useSearchParams();
  const id = params.get('runId');
  if (!id) return <Link to="/dashboard">대시보드에서 월급 확인하기</Link>;
  return <Run key={id} id={id} salaryId={params.get('salaryId') ?? ''} />;
}
function Run({ id, salaryId }: { id: string; salaryId: string }) {
  const client = useQueryClient();
  const { userId, publicDemo } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const key = ['payday', 'run', id];
  const run = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => apiAnalysisService.get(id, signal),
    staleTime: 0,
    refetchInterval: (q) =>
      !q.state.error && q.state.data?.state !== 'NEEDS_REANALYSIS' &&
      (['RUNNING', 'NEEDS_CALCULATION'].includes(q.state.data?.state ?? '') ||
        q.state.data?.opinions.some((o) => ['PENDING', 'RUNNING'].includes(o.status)))
        ? 1500
        : false,
  });
  const r = run.data;
  const candidates = useQuery({
    queryKey: [...key, 'candidates', r?.revision, r?.factPackVersion],
    queryFn: ({ signal }) => apiAnalysisService.getCandidates(id, signal),
    enabled: Boolean(
      r?.isCurrent && r.state !== 'NEEDS_REANALYSIS' && (r.state === 'READY' || r.mode === 'USER_EDIT'),
    ),
  });
  const selected = candidates.data?.candidates.find(
    (c) => c.candidateId === params.get('candidateId'),
  );
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const attachCancelDialog = useCallback((dialog: HTMLDialogElement | null) => {
    cancelDialog.current = dialog;
    if (!dialog) setConfirmingCancel(false);
  }, [setConfirmingCancel]);
  const cancelDestination = useRef<string | null>(null);
  const [questionCancelOrigin, setQuestionCancelOrigin] = useState<string | null>(null);
  const backCancel = useRef(false);
  function openCancelDialog() {
    if (!cancelDialog.current || cancelDialog.current.open) return;
    backCancel.current = false;
    setQuestionCancelOrigin(r?.state === 'NEEDS_INPUT' ? r.currentQuestion?.questionId ?? null : null);
    setConfirmingCancel(true);
    cancelDialog.current.showModal();
    cancelDialog.current.querySelector<HTMLButtonElement>('[data-continue-analysis]')?.focus();
  }
  function finishCancel(destination: string) {
    removeRunReference(userId, salaryId, id);
    const activeKey = ['payday', 'active-run', salaryId];
    if (client.getQueryData<AnalysisSession>(activeKey)?.runId === id) {
      client.removeQueries({ queryKey: activeKey, exact: true });
    }
    cancelDestination.current = null;
    navigate(destination, { replace: true });
  }
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const action = useLiveAction(async () => {
    setEditing(false);
    setAmount('');
    await client.invalidateQueries({ queryKey: [...key, 'candidates'], refetchType: 'none' });
    try {
      const refreshed = await run.refetch({ throwOnError: true });
      if (refreshed.data) {
        // A stale run does not prove cancellation; preserve reanalysis guidance.
        cancelDestination.current = null;
      }
    } catch (error) {
      if (cancelDestination.current && error instanceof WorkflowRejected && error.code === 'RUN_NOT_AVAILABLE') {
        finishCancel(cancelDestination.current);
        return;
      }
      throw error;
    }
  });
  useEffect(() => {
    function back(event: Event) {
      if (run.isError || !cancelDialog.current || !r?.isCurrent || r.state === 'NEEDS_REANALYSIS' || r.state === 'READY' || r.phase === 'COMPLETE' || r.mode === 'USER_EDIT') return;
      event.preventDefault();
      if (action.pending || action.needsRefresh || action.awaitingOutcome || cancelDialog.current.open) return;
      backCancel.current = true;
      setQuestionCancelOrigin(r.state === 'NEEDS_INPUT' ? r.currentQuestion?.questionId ?? null : null);
      setConfirmingCancel(true);
      cancelDialog.current.showModal();
    cancelDialog.current.querySelector<HTMLButtonElement>('[data-continue-analysis]')?.focus();
    }
    window.addEventListener('payday-analysis-back', back);
    return () => window.removeEventListener('payday-analysis-back', back);
  }, [r, run.isError, action.pending, action.needsRefresh, action.awaitingOutcome]);
  // API-30 응답 유실로 run이 삭제되었더라도 원래 적용 요청을 재전송할 수 있어야 한다.
  if (run.isError)
    return (
      <>
        <StatusPanel
          state="error"
          message={run.error.message}
          onRetry={() => void (action.needsRefresh ? action.refresh() : run.refetch())}
        />
        {action.feedback}
        <Link to="/dashboard">대시보드에서 월급 확인하기</Link>
      </>
    );
  if (r?.state === 'NEEDS_REANALYSIS') {
    return (
      <section className="payday-scope pd-dash live-flow">
        <h1>월급 배분 분석</h1>
        <p role="status">금융정보가 변경되었어요. 최신 정보로 다시 분석해 주세요.</p>
        {r.issues.map(issue => <p key={issue.code}>{issue.message}</p>)}
        {action.feedback}
        <Link to="/dashboard">대시보드에서 월급 다시 확인하기</Link>
      </section>
    );
  }
  if (!r)
    return (
      <QuerySkeleton label="분석 상태를 확인하고 있어요." variant="page" />
    );
  const version = {
    revision: r.revision,
    planVersion: r.planVersion,
    factPackVersion: r.factPackVersion,
  };
  const update = (data: AnalysisRun) => {
    client.setQueryData(key, data);
    void run.refetch();
  };
  const question = r.currentQuestion;
  const blocked = r.mode !== 'USER_EDIT' && r.state === 'BLOCKED' && r.issues.find(issue => issue.code === 'INSUFFICIENT_FUNDS');
  const asking = !blocked && r.isCurrent && r.state === 'NEEDS_INPUT' && Boolean(question);
  const analyzing = r.isCurrent && r.mode !== 'USER_EDIT' && ['RUNNING', 'NEEDS_CALCULATION'].includes(r.state);
  const busy = action.pending || action.needsRefresh || action.awaitingOutcome || (run.isFetching && !r.isCurrent);
  function cancelRun(returnToAmount = false) {
    if (!r?.isCurrent || busy) return;
    const destination = returnToAmount && salaryId ? '/payday?' + new URLSearchParams({ salaryId, ...(params.get('mode') === 'remaining' ? { mode: 'remaining' } : {}) }) : '/dashboard';
    void action.submit('cancel', async (opts) => {
      cancelDestination.current = destination;
      try {
        await workflowApi.cancel(id, opts);
        finishCancel(destination);
      } catch (error) {
        if (error instanceof WorkflowRejected) {
          if (error.code === 'RUN_NOT_AVAILABLE') { finishCancel(destination); return; }
          cancelDestination.current = null;
        }
        throw error;
      }
    }, false);
  }
  function answer(answerBody: QuestionAnswer) {
    if (!question) return;
    const body = {
      revision: version.revision,
      factPackVersion: version.factPackVersion,
      ...answerBody,
      globalApplicationConfirmed: answerBody.answerType !== 'SKIP' && question.requiresGlobalConfirmation,
    };
    void action.submit(
      JSON.stringify([question.questionId, body]),
      async (opts) => {
        update(await workflowApi.answer(id, question.questionId, body, opts));
        setAmount('');
      },
    );
  }
  function apply(preview: boolean) {
    if (!selected || !r || !salaryId) return;
    const body = {
      salaryId,
      expectedPlanVersion: r.planVersion,
      revision: r.revision,
      factPackVersion: r.factPackVersion,
      candidateId: selected.candidateId,
      source: preview ? ('PREVIEW' as const) : ('CANDIDATE' as const),
      ...(preview && r.impact?.previewId
        ? { previewId: r.impact.previewId }
        : {}),
    };
    void action.submit(JSON.stringify(body), async (opts) => {
      const plan = await workflowApi.apply(id, body, opts);
      removeRunReference(userId, salaryId, id);
      client.removeQueries({
        queryKey: ['payday', 'active-run', salaryId],
        exact: true,
      });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/execution?planId=' + encodeURIComponent(plan.planId), {
        replace: true,
      });
    });
  }
  return (
    <>
    <section className="payday-scope pd-dash live-flow">
      {!(asking || analyzing || blocked) && <h1>월급 배분 분석</h1>}
      {!(asking || analyzing || blocked) && r.dataAsOf && <small>금융정보 기준 {r.dataAsOf.slice(0, 10)}</small>}
      <fieldset disabled={busy}>
        {!r.isCurrent && (
          <p>
            이 분석은 최신 상태가 아니에요. 대시보드에서 다시 확인해 주세요.
          </p>
        )}
        {(asking || analyzing) && <LiveAnalysisProgress phase={r.phase} state={r.state} asking={asking} personal={asking ? question?.askedBy !== undefined && question.askedBy !== 'COMMON' : ['PREPARE', 'COMPARE', 'MEETING'].includes(r.phase)} />}
        {blocked && (
          <section className="live-shortfall">
            <h1>배분 금액을 다시 확인해 주세요</h1>
            <p role="alert">{blocked.message}</p>
            {typeof blocked.shortfallKrw === 'number' && Number.isSafeInteger(blocked.shortfallKrw) && blocked.shortfallKrw > 0 && <p>부족한 금액 <strong>{formatWon(blocked.shortfallKrw)}</strong></p>}
            {r.isCurrent && <Button onClick={() => cancelRun(true)}>금액 다시 입력하기</Button>}
          </section>
        )}
        {!blocked && r.issues.map((i) => (
          <p className="live-notice" key={i.code} role="status">
            {i.message}
          </p>
        ))}
        {!blocked && ['BLOCKED', 'FAILED', 'NEEDS_REANALYSIS'].includes(r.state) && (
          <>
            <p>분석을 완료하지 못했어요.</p>
            {r.isCurrent && r.issues.some((i) => i.retryable) && (
              <button
                onClick={() =>
                  void action.submit(
                    'start' + JSON.stringify(version),
                    async (opts) =>
                      update(
                        await apiAnalysisService.start(
                          r,
                          opts.key,
                          opts.signal,
                        ),
                      ),
                  )
                }
              >
                분석 다시 시도
              </button>
            )}
          </>
        )}
        {!asking && !analyzing && !blocked && <MeetingResult run={r} compact={Boolean(selected)} />}
        {[...new Set(r.opinions.flatMap(o => o.issues.map(i => i.message)))].filter(message => !r.issues.some(issue => issue.message === message)).map(message => (
          <p key={message} className="live-notice">{message}</p>
        ))}
        {r.isCurrent &&
          (r.state === 'READY' || r.mode === 'USER_EDIT') &&
          !selected &&
          (candidates.isError ? (
            <StatusPanel
              state="error"
              message={candidates.error.message}
              onRetry={() => void candidates.refetch()}
            />
          ) : (
            (candidates.data ? <PlanComparison candidates={candidates.data.candidates} renderDetail={(c, commonPrincipal) => (
              <section className="pd-card plan-product-detail plan-detail-flat" key={c.candidateId}>
                <header className="candidate-detail-heading"><img src={'/payday/' + c.role.toLowerCase() + '.svg'} alt="" /><h2>{roleNames[c.role]}의 배분안</h2></header>
                <PlanDistribution lines={c.lines} principal={c.totalNewAllocationKrw} compact={commonPrincipal} />
                
                {c.lines.some(l => l.effects.length > 0) && <section className="candidate-effect-section"><h3>예상 금융효과</h3>{c.lines.filter(l => l.effects.length > 0).map(l => <article key={l.lineId}><h4>{l.targetLabel || LINE_LABEL[l.category]}</h4><FinancialEffects effects={l.effects} /></article>)}</section>}
                <div className="plan-reason-block"><h3>배분 이유와 주의점</h3><CandidateReason candidate={c} /></div>
                <section className="candidate-product-section"><h3>상품별 배분 및 실행 조건</h3>
                {c.lines.map((l) => (
                  <article key={l.lineId} className="live-plan-line candidate-product-card">
                    <PlanLineDetails line={l} />
                    
                  </article>
                ))}
                </section>
                
                <div className="plan-opinion-block" role="group" aria-label="다른 캐릭터 의견"><h3>다른 친구의 의견</h3><div className="plan-opinion-actions">
                {Object.keys(roleNames)
                  .filter((role) => role !== c.role)
                  .map((role) => {
                    const opinion = r.opinions.find(o => o.candidateId === c.candidateId && o.opponentRole === role);
                    const button = opinionButton(opinion);
                    return <button
                      key={role}
                      disabled={button.disabled}
                      onClick={() => {
                        const body = {
                          ...version,
                          candidateId: c.candidateId,
                          opponentRole: role,
                        };
                        void action.submit(JSON.stringify(body), async (opts) =>
                          update(await workflowApi.opinion(id, body, opts)),
                        );
                      }}
                    >
                      {roleNames[role]} {button.label}
                    </button>;
                  })}
                </div></div>
                <button className="live-primary-action candidate-select-action"
                  disabled={!c.selectable}
                  onClick={() => {
                    const body = { ...version, candidateId: c.candidateId };
                    void action.submit(
                      'select' + JSON.stringify(body),
                      async (opts) => {
                        const session = await workflowApi.select(
                          id,
                          body,
                          opts,
                        );
                        client.setQueryData(key, {
                          ...r,
                          revision: session.revision,
                          planVersion: session.planVersion,
                        });
                        saveSelectionReference(userId, salaryId, id, c.candidateId);
                        const next = new URLSearchParams(params);
                        next.set('candidateId', c.candidateId);
                        setParams(next, { replace: true });
                        void run.refetch();
                      },
                      false,
                    );
                  }}
                >
                  이 배분안 선택
                </button>
              </section>
            )} /> : <QuerySkeleton label="배분안을 불러오고 있어요." variant="card" />)
          ))}
        {r.isCurrent &&
          selected &&
          ['READY', 'BLOCKED', 'FAILED'].includes(r.state) && (
            <section className={'pd-card plan-product-detail plan-detail-flat' + (!editing && !r.impact ? ' selected-allocation-review' : '')}>
              <h2>{editing ? '금액과 실행일 수정' : r.impact ? '원안과 수정안 비교' : roleNames[selected.role] + '의 선택한 배분안'}</h2>
              {!editing && !r.impact && <PlanDistribution lines={selected.lines} principal={selected.totalNewAllocationKrw} />}
              {!editing && !r.impact && <section className="selected-allocation-items"><h3>배분 항목 및 실행 조건</h3>{selected.lines.map(l => {
                const required = l.purpose === 'REQUIRED_PAYMENT' || l.purpose === 'LIVING_RESERVE';
                return <article key={l.lineId} className={'live-plan-line selected-allocation-item' + (required ? ' is-required' : '')}>
                  <div className="selected-allocation-kind">{required ? '필수 배정' : '선택 배정'}</div>
                  <PlanLineDetails line={l} />
                  {l.purpose === 'LIVING_RESERVE' && <small className="selected-limit">수정 시 최소 {formatWon(l.amountKrw)} 확보</small>}
                  {(l.purpose === 'REQUIRED_PAYMENT' || (l.timing === 'KEEP' && l.executionDate !== null)) && <small className="selected-limit is-locked">금액 및 실행일 변경 불가</small>}
                  {l.effects.length > 0 && <details className="plan-product-effects"><summary>금융 효과 및 계산 조건</summary><FinancialEffects effects={l.effects} /></details>}
                </article>;
              })}</section>}
              {!editing && !r.impact && <details className="selected-analysis-notes"><summary>배분 이유와 주의점</summary><CandidateReason candidate={selected} /></details>}
              {!editing && r.impact && (
                <div className="revision-review">
                  {r.impact.executable !== true && <p className="live-notice" role="status">수정 요청값 · 실행 가능 여부 미확인</p>}
                  <PlanChanges original={selected.lines} edited={r.impact.edited} />
                  {r.impact.executable === true && <section className="revision-effect-section" aria-label="예상 금융효과 비교">
                    <h3>예상 금융효과 비교</h3>
                    <ScoreComparison original={r.impact.originalPostDepositScore} edited={r.impact.editedPostDepositScore} />
                    <RevisionEffectComparison original={selected.lines} edited={r.impact.edited} />
                  </section>}
                  {(r.impact.changes.length > 0 || r.impact.tradeoffs.length > 0 || r.impact.issues.length > 0) && <section className="revision-explanation">
                    <h3>변경 내용과 확인 사항</h3>
                    {r.impact.changes.map((c) => <p key={c.lineId}>{changeLabel(c.deltaKrw)}{c.description}</p>)}
                    {[...new Set([...r.impact.tradeoffs, ...r.impact.issues.map((i) => i.message)].filter(text => !r.impact?.changes.some(change => change.description === text)))].map((t, n) => <p key={n}>{t}</p>)}
                  </section>}
                  <details className="plan-product-effects revision-detail"><summary>수정안 상세 금융정보</summary>
                    {r.impact.edited.map((l) => <div key={l.lineId} className="live-plan-line">
                      <PlanLineDetails line={l} />
                      {r.impact?.executable === true && <FinancialEffects effects={l.effects} />}
                    </div>)}
                  </details>
                </div>
              )}
              {editing ? (
                <EditForm
                  key={selected.candidateId + ':' + r.revision}
                  principal={selected.totalNewAllocationKrw}
                  originalLines={selected.lines}
                  initialLines={
                    r.impact?.executable ? r.impact.edited : selected.lines
                  }
                  onSubmit={(items) => {
                    const body = { ...version, items };
                    void action.submit(
                      'edit' + JSON.stringify(body),
                      async (opts) => {
                        update(await workflowApi.revise(id, body, opts));
                        setEditing(false);
                      },
                    );
                  }}
                />
              ) : publicDemo ? (
                <p className="live-notice">체험에서는 준비된 원안만 적용할 수 있어요.</p>
              ) : (
                <button onClick={() => setEditing(true)}>
                  금액·실행일 수정
                </button>
              )}
              {editing && <Button className="plan-quiet-action" variant="secondary" onClick={() => setEditing(false)}>수정 취소</Button>}
              {!editing && <button className={r.state === 'READY' && r.impact?.executable && r.impact.previewId ? undefined : "live-primary-action"} onClick={() => apply(false)}>원안 최종 적용</button>}
              {!editing && r.state === 'READY' &&
                r.impact?.executable &&
                r.impact.previewId && (
                  <button className="live-primary-action" onClick={() => apply(true)}>수정안 최종 적용</button>
                )}
            </section>
          )}
        {!asking && !blocked && r.isCurrent && <Button className={!analyzing && (selected || candidates.data) ? 'plan-quiet-action' : undefined} variant="secondary" onClick={openCancelDialog}>전체 분석 취소</Button>}
      </fieldset>
      {!asking && action.feedback}
    </section>
    {asking && question && !confirmingCancel && <LiveQuestionSheet key={question.questionId} question={question} busy={busy} amount={amount} setAmount={setAmount} answer={answer} feedback={action.feedback} onCancel={openCancelDialog} restoreCancelFocus={questionCancelOrigin === question.questionId} />}
    <dialog ref={attachCancelDialog} onClose={() => setConfirmingCancel(false)} className="login-id-dialog" aria-labelledby="cancel-analysis-title" aria-describedby="cancel-analysis-description">
      <h2 id="cancel-analysis-title">분석을 취소할까요?</h2>
      <p id="cancel-analysis-description">현재 진행 중인 분석 내용이 삭제돼요.</p>
      <div className="analysis-confirm-actions">
        <Button variant="secondary" onClick={() => {
          if (!cancelDialog.current?.open) return;
          cancelDialog.current.close();
          if (backCancel.current && (!r.isCurrent || r.state === 'READY' || r.phase === 'COMPLETE' || r.mode === 'USER_EDIT')) {
            navigate(salaryId ? '/payday?' + new URLSearchParams({ salaryId, ...(params.get('mode') === 'remaining' ? { mode: 'remaining' } : {}) }) : '/dashboard');
            return;
          }
          cancelRun(backCancel.current);
        }}>분석 취소</Button>
        <form method="dialog">
          <Button type="submit" data-continue-analysis>계속 분석하기</Button>
        </form>
      </div>
    </dialog>
    </>
  );
}

export function LiveAnalysisProgress({ personal, phase, state, asking }: { personal: boolean; phase: string; state: string; asking: boolean }) {
  const waitKey = JSON.stringify([phase, state, asking]);
  return <AnalysisProgressView key={waitKey} personal={personal} phase={phase} state={state} asking={asking} />;
}

function AnalysisProgressView({ personal, phase, state, asking }: { personal: boolean; phase: string; state: string; asking: boolean }) {
  const [longWait, setLongWait] = useState(false);
  useEffect(() => {
    if (asking) return;
    const timer = window.setTimeout(() => setLongWait(true), 12000);
    return () => window.clearTimeout(timer);
  }, [asking]);
  const title = asking ? '한 가지 확인이 필요해요' : state === 'NEEDS_CALCULATION' ? '배분 금액을 다시 계산하고 있어요' : personal ? '세 친구가 각자의 의견을 정리하고 있어요' : '내 금융정보를 살펴보고 있어요';
  const description = asking ? '답변을 선택하면 분석을 이어갈게요.' : state === 'NEEDS_CALCULATION' ? '확인된 조건을 바탕으로 배분 금액을 검토해요.' : phase === 'MEETING' ? '세 친구의 발표를 준비하고 있어요.' : phase === 'COMPARE' ? '배분 조건을 비교하고 있어요.' : '금융정보와 배분 조건을 확인하고 있어요.';
  return <section className="analysis-stage-view live-analysis-progress analysis-product-progress">
    <div className="analysis-product-art">
      {personal ? <div className="analysis-friends">
        {Object.entries(roleNames).map(([role, name]) => <span key={role} className={'tone-' + role.toLowerCase()}><img src={'/payday/' + role.toLowerCase() + '.svg'} alt="" /><b>{name}</b></span>)}
      </div> : <img className="analysis-art" src="/payday/wibee-saving.png" alt="" />}
    </div>
    <div className="analysis-product-copy" role="status" aria-atomic="true">
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
    {!asking && <div className="analysis-dots wave-dots analysis-product-dots" aria-hidden="true"><i className="current" /><i className="current" /><i className="current" /></div>}
    <div className="analysis-product-wait" role="status">
      {longWait && !asking && <><Clock3 size={16} aria-hidden="true" /><span>분석에 시간이 조금 더 걸리고 있어요. 현재 상태를 계속 확인하고 있어요.</span></>}
    </div>
  </section>;
}

function LiveQuestionSheet({ question, busy, amount, setAmount, answer, feedback, onCancel, restoreCancelFocus }: {
  question: NonNullable<AnalysisRun['currentQuestion']>;
  busy: boolean;
  amount: string;
  setAmount: (value: string) => void;
  answer: (value: QuestionAnswer) => void;
  feedback: ReactNode;
  onCancel: () => void;
  restoreCancelFocus: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      if (restoreCancelFocus) dialog.querySelector<HTMLButtonElement>('[data-analysis-cancel]')?.focus();
    }
    return () => { if (dialog?.open) dialog.close(); };
  }, [restoreCancelFocus]);
  const role = question.askedBy ?? 'COMMON';
  const personal = role !== 'COMMON' && Boolean(roleNames[role]);
  const [chosen, setChosen] = useState<string | null>(null);
  const choose = (value: QuestionAnswer, key: string) => {
    if (busy) return;
    setChosen(key);
    answer(value);
  };
  return <section className="analysis-stage-view live-question-host has-question">
    <dialog ref={ref} className={'analysis-question live-question-sheet question-product-sheet tone-' + (personal ? role.toLowerCase() : 'wibee')} aria-labelledby="live-question-title" aria-describedby={!question.requiresGlobalConfirmation && personal ? "live-question-scope" : undefined} onCancel={event => event.preventDefault()}>
      <header className="live-question-heading">
      {personal ? <div className="question-author"><img src={'/payday/' + role.toLowerCase() + '.svg'} alt="" /><b>{roleNames[role]}의 질문</b></div> : <b className="question-common-author">금융정보 확인</b>}
      <h2 id="live-question-title">{question.text}</h2>
      {!question.requiresGlobalConfirmation && personal && <p id="live-question-scope" className="analysis-question-scope">{roleNames[role]}의 배분안에만 반영돼요.</p>}
      </header>
      <fieldset disabled={busy} aria-busy={busy}>
        <div className="analysis-question-options" role="group" aria-label="답변 선택">
          {question.choices.map(choice => <button type="button" key={choice.optionId} data-submitting={busy && chosen === choice.optionId} onClick={() => choose({ answerType: 'OPTION', optionId: choice.optionId }, choice.optionId)}><span>{choice.label}</span>{busy && chosen === choice.optionId ? <Check size={18} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}</button>)}
        </div>
        {question.allowDirectAmount && <div className="live-question-direct"><label>직접 입력할 금액
          <input type="number" min="0" inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)} /><span className="question-amount-unit" aria-hidden="true">원</span></label>
          <button type="button" disabled={!amount || !Number.isSafeInteger(Number(amount)) || Number(amount) < 0} onClick={() => choose({ answerType: 'DIRECT_AMOUNT', amountKrw: Number(amount) }, 'direct')}>답변하기</button>
        </div>}
        <div className="analysis-question-secondary">
          {question.allowSkip && <Button variant="secondary" onClick={() => choose({ answerType: 'SKIP' }, 'skip')}>건너뛰기</Button>}
          <Button data-analysis-cancel="true" variant="secondary" onClick={onCancel}>전체 분석 취소</Button>
        </div>
      </fieldset>
      {busy && !feedback && <small role="status">답변을 확인하고 있어요.</small>}
      {feedback}
    </dialog>
  </section>;
}



export function opinionButton(opinion?: AnalysisRun['opinions'][number]) {
  if (!opinion) return { label: '의견 듣기', disabled: false };
  if (opinion.status === 'COMPLETED') return { label: '의견 완료', disabled: true };
  if (opinion.status === 'FAILED') return { label: '의견 다시 요청', disabled: !opinion.issues.some(i => i.retryable) };
  return { label: '의견 확인 중…', disabled: true };
}

export function changeLabel(delta?: number) {
  if (typeof delta !== 'number' || !Number.isSafeInteger(delta)) return '';
  return delta > 0 ? '증액 · ' : delta < 0 ? '감액 · ' : '금액 유지 · ';
}

export function PlanLineDetails({ line }: { line: PlanLine }) {
  const direct = line.timing !== 'KEEP';
  return <>
    <div className="live-money-row"><span>{LINE_LABEL[line.category]}</span><strong>{formatWon(line.amountKrw)}</strong></div>
    {line.targetLabel && <small>{line.targetLabel}</small>}
    <small>{direct ? '직접 실행' : line.executionDate ? '기관 자동처리 예정' : '계좌에 유지'}{line.executionDate ? ' · ' + line.executionDate : direct ? ' · 실행일 확인 필요' : ''}</small>
    {line.deadline && <small>기한 {line.deadline}</small>}
    {direct && line.executionTotalKrw !== null && line.executionTotalKrw !== line.amountKrw && <small>총 출금 {formatWon(line.executionTotalKrw)}</small>}
    {line.conditions?.length > 0 && <details><summary>실행 조건</summary>{line.conditions.map((condition, index) => <p key={index}>{condition}</p>)}</details>}
  </>;
}

function CandidateReason({ candidate }: { candidate: Candidate }) {
  return <>
    {candidate.finalReason && <p>{candidate.finalReason}</p>}
    {!!candidate.premises?.length && <details><summary>배분 전제</summary>{candidate.premises.map((p, i) => <p key={i}>{p}</p>)}</details>}
    {candidate.advantages.map((t, i) => <div className="live-tradeoff is-good" key={'adv-' + i}><b>장점</b><p>{t}</p></div>)}
    {candidate.drawbacks.map((t, i) => <div className="live-tradeoff is-caution" key={'draw-' + i}><b>주의점</b><p>{t}</p></div>)}
    {candidate.issues.map((issue, i) => <p className="live-notice" key={'issue-' + i}>{issue.message}</p>)}
  </>;
}

export function EditForm({
  originalLines,
  initialLines,
  principal,
  onSubmit,
}: {
  originalLines: Candidate['lines'];
  initialLines: Candidate['lines'];
  principal?: number;
  onSubmit: (items: Edit[]) => void;
}) {
  // API-20 always compares against the original candidate. A zeroed optional row
  // can disappear from the preview, but must remain in the next edit request.
  const [items, setItems] = useState(() =>
    originalLines.map(({ lineId, executionDate }) => {
      const initial = initialLines.find(line => line.lineId === lineId);
      return { lineId, amountKrw: initial?.amountKrw ?? 0, executionDate: initial ? initial.executionDate : executionDate };
    }),
  );
  const total = items.reduce((sum, item) => sum + item.amountKrw, 0);
  const amountErrorId = useId();
  const validAmount = (amount: number) => Number.isSafeInteger(amount) && amount >= 0;
  const validAmounts = items.every(item => validAmount(item.amountKrw)) && Number.isSafeInteger(total);
  const livingMinimumId = useId();
  const belowLivingMinimum = items.some((item, index) => originalLines[index].purpose === 'LIVING_RESERVE' && item.amountKrw < originalLines[index].amountKrw);
  const validPrincipal = typeof principal === 'number' && Number.isSafeInteger(principal) && principal >= 0;
  const totalMatches = validPrincipal && total === principal;
  const fixedAmount = (line: PlanLine) => (line.timing === 'KEEP' && line.executionDate !== null) || line.purpose === 'REQUIRED_PAYMENT';
  const fixedDate = (line: PlanLine) => line.timing === 'KEEP' || fixedAmount(line);
  const missingEditableDate = items.some((item, index) => item.amountKrw > 0 && !fixedDate(originalLines[index]) && !item.executionDate);
  const locked = items.map((item, index) => ({ item, index })).filter(({ index }) => fixedAmount(originalLines[index]) && fixedDate(originalLines[index]));
  const editable = items.map((item, index) => ({ item, index })).filter(({ index }) => !fixedAmount(originalLines[index]) || !fixedDate(originalLines[index]));
  return (
    <div className="live-edit-form plan-product-editor">
      <div className="plan-edit-balance" role="status">
        <div className="plan-edit-reference"><div><small>배분 원금</small><b>{validPrincipal ? formatWon(principal) : '확인 필요'}</b></div><div><small>입력 합계</small><b>{validAmounts ? formatWon(total) : '확인 필요'}</b></div></div>
        <strong>{!validPrincipal || !validAmounts ? '금액 확인 필요' : totalMatches ? '배분 금액이 맞아요' : total < principal! ? formatWon(principal! - total) + ' 더 배분' : formatWon(total - principal!) + ' 줄이기'}</strong>
      </div>
      {locked.length > 0 && <section className="editor-locked-group">
        <h3>변경할 수 없는 항목 <span>{locked.length}개</span></h3>
        {locked.map(({ item, index }) => {
          const line = originalLines[index];
          return <div className="editor-locked-row" key={item.lineId}>
            <div><b>{LINE_LABEL[line.category]}</b>{line.targetLabel && <small>{line.targetLabel}</small>}</div>
            <div><strong>{formatWon(item.amountKrw)}</strong><small>실행일 {item.executionDate ?? '—'}</small></div>
          </div>;
        })}
      </section>}
      {editable.length > 0 && <h3 className="editor-group-heading">수정할 항목</h3>}
      {editable.map(({ item, index }) => {
        const line = originalLines[index];
        const minimum = line.purpose === 'LIVING_RESERVE' ? line.amountKrw : 0;
        const belowMinimum = validAmount(item.amountKrw) && item.amountKrw < minimum;
        return (
        <div className="live-edit-item" key={item.lineId} data-required={line.purpose === 'LIVING_RESERVE'}>
          <b>{LINE_LABEL[line.category]}<span className="edit-fixed-label">{line.purpose === 'LIVING_RESERVE' ? '필수 확보' : '선택 배정'}</span></b>
          {line.targetLabel && <small className="plan-edit-target">{line.targetLabel}</small>}
          <div className="editor-original"><span>원래 배분 금액</span><b>{formatWon(line.amountKrw)}</b></div>
          <label className="live-edit-field"><span>변경 금액 {fixedAmount(line) && <small>수정 불가</small>}</span>
          <input
            aria-label="배분 금액"
            aria-invalid={!validAmount(item.amountKrw) || belowMinimum}
            aria-describedby={!validAmount(item.amountKrw) || (!validAmounts && !Number.isSafeInteger(total) && items.every(i => validAmount(i.amountKrw))) ? amountErrorId : belowMinimum ? livingMinimumId : undefined}
            readOnly={fixedAmount(line)}
            type="number"
            inputMode="numeric"
            min={minimum}
            value={Number.isNaN(item.amountKrw) ? '' : item.amountKrw}
            onChange={(e) =>
              setItems(
                items.map((i) =>
                  i === item ? { ...i, amountKrw: e.target.valueAsNumber } : i,
                ),
              )
            }
          />
          {line.purpose === 'LIVING_RESERVE' && <small>최소 {formatWon(minimum)}</small>}
          </label>
          <label className="live-edit-field"><span>실행일 {fixedDate(line) && !fixedAmount(line) && <small>수정 불가</small>}</span>
          {fixedDate(line) ? <span className="editor-readonly-date">{item.executionDate ?? '실행일 없음'}</span> : <input
            aria-label="실행일"
            type="date"
            value={item.executionDate ?? ''}
            onChange={(e) =>
              setItems(
                items.map((i) =>
                  i === item
                    ? { ...i, executionDate: e.target.value || null }
                    : i,
                ),
              )
            }
          />}
          </label>
        </div>
        );
      })}
 
      {!validAmounts && <p id={amountErrorId} className="live-notice is-error" role="alert">배분 금액을 0원 이상의 정수로 입력해 주세요.</p>}
      {belowLivingMinimum && <p id={livingMinimumId} className="live-notice is-error" role="alert">생활비는 최초 배분안의 금액 이상으로 입력해 주세요.</p>}
      {!validPrincipal && <p className="live-notice is-error" role="alert">배분 원금을 확인하지 못했어요. 화면을 다시 조회해 주세요.</p>}
      {missingEditableDate && <p className="live-notice" role="status">직접 실행할 배분 항목의 실행일을 입력해 주세요.</p>}
      {validPrincipal && validAmounts && !totalMatches && <p className="live-notice" role="status">배분 금액의 합계를 선택 원금과 맞춰 주세요.</p>}
      <button
        className="live-primary-action"
        disabled={!validAmounts || belowLivingMinimum || !totalMatches || missingEditableDate}
        onClick={() => onSubmit(items)}
      >
        수정안 비교 요청
      </button>
    </div>
  );
}
