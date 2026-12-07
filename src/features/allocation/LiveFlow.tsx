import './live-flow.css';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiAnalysisService,
  workflowApi,
  type AnalysisRun,
  type QuestionAnswer,
  type Candidate,
} from '../../api/analysis';
import type { PlanLine } from '../../api/dashboard';
import { FinancialEffects, ScoreComparison } from './FinancialEffects';
import { formatWon } from '../../utils/format';
import { LINE_LABEL } from '../dashboard/dashboardView';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { useLiveAction } from './useLiveAction';
import { useSession } from '../../app/SessionContext';
import { removeRunReference } from './runReference';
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
  const { userId } = useSession();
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
  const [cancel, setCancel] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [amount, setAmount] = useState('');
  const action = useLiveAction(async () => {
    setEditing(false);
    setConfirmed(false);
    setAmount('');
    await client.invalidateQueries({ queryKey: [...key, 'candidates'], refetchType: 'none' });
    await run.refetch({ throwOnError: true });
  });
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
      <StatusPanel state="loading" message="분석 상태를 확인하고 있어요." />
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
  function answer(answerBody: QuestionAnswer) {
    if (!question) return;
    const body = {
      revision: version.revision,
      factPackVersion: version.factPackVersion,
      ...answerBody,
      globalApplicationConfirmed: answerBody.answerType !== 'SKIP' && confirmed,
    };
    void action.submit(
      JSON.stringify([question.questionId, body]),
      async (opts) => {
        update(await workflowApi.answer(id, question.questionId, body, opts));
        setConfirmed(false);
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
    <section className="payday-scope pd-dash live-flow">
      <h1>월급 배분 분석</h1>
      {r.dataAsOf && <small>금융정보 기준 {r.dataAsOf.slice(0, 10)}</small>}
      <fieldset disabled={action.pending || action.needsRefresh || action.awaitingOutcome || run.isFetching && !r.isCurrent}>
        {!r.isCurrent && (
          <p>
            이 분석은 최신 상태가 아니에요. 대시보드에서 다시 확인해 주세요.
          </p>
        )}
        {['RUNNING', 'NEEDS_CALCULATION'].includes(r.state) && (
          <p role="status">분석하고 있어요…</p>
        )}
        {r.issues.map((i) => (
          <p key={i.code} role="status">
            {i.message}
          </p>
        ))}
        {['BLOCKED', 'FAILED', 'NEEDS_REANALYSIS'].includes(r.state) && (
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
        {r.isCurrent && r.state === 'NEEDS_INPUT' && question && (
          <section className="pd-card">
            <h2>{question.text}</h2>
            {question.requiresGlobalConfirmation && (
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                모든 배분안에 적용
              </label>
            )}
            {question.choices.map((c) => (
              <button
                key={c.optionId}
                disabled={question.requiresGlobalConfirmation && !confirmed}
                onClick={() =>
                  answer({ answerType: 'OPTION', optionId: c.optionId })
                }
              >
                {c.label}
              </button>
            ))}
            {question.allowDirectAmount && (
              <label>
                직접 입력할 금액
                <input
                  type="number"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <button
                  disabled={
                    !amount ||
                    !Number.isSafeInteger(Number(amount)) ||
                    Number(amount) < 0 ||
                    (question.requiresGlobalConfirmation && !confirmed)
                  }
                  onClick={() =>
                    answer({
                      answerType: 'DIRECT_AMOUNT',
                      amountKrw: Number(amount),
                    })
                  }
                >
                  답변하기
                </button>
              </label>
            )}
            {question.allowSkip && (
              <button onClick={() => answer({ answerType: 'SKIP' })}>
                건너뛰기
              </button>
            )}
          </section>
        )}
        {r.speeches.map((s) => (
          <p key={s.messageId}>
            <b>{roleNames[s.role] ?? s.role}</b> {s.stage && <small>{speechStage[s.stage]}</small>} {s.message}
          </p>
        ))}
        {r.opinions
          .flatMap((o) => o.issues)
          .map((i, n) => (
            <p key={n}>{i.message}</p>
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
            (candidates.data?.candidates.map((c) => (
              <section className="pd-card" key={c.candidateId}>
                <h2>{roleNames[c.role]}의 배분안</h2>
                {c.lines.map((l) => (
                  <div key={l.lineId} className="live-plan-line">
                    <PlanLineDetails line={l} />
                    <FinancialEffects effects={l.effects} />
                  </div>
                ))}
                <CandidateReason candidate={c} />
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
                <button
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
            )) ?? <p>배분안을 불러오고 있어요…</p>)
          ))}
        {r.isCurrent &&
          selected &&
          ['READY', 'BLOCKED', 'FAILED'].includes(r.state) && (
            <section className="pd-card">
              <h2>{roleNames[selected.role]}의 선택한 배분안</h2>
              {!r.impact && selected.lines.map(l => <div key={l.lineId} className="live-plan-line"><PlanLineDetails line={l} /><FinancialEffects effects={l.effects} /></div>)}
              {!r.impact && <CandidateReason candidate={selected} />}
              {r.impact && (
                <>
                  {r.impact.executable !== true && <p role="status">수정 요청값 · 실행 가능 여부 미확인</p>}
                  {r.impact.edited.map((l) => (
                    <div key={l.lineId} className="live-plan-line">
                      <PlanLineDetails line={l} />
                      {r.impact?.executable === true && <FinancialEffects effects={l.effects} />}
                    </div>
                  ))}
                  {r.impact.executable === true && <ScoreComparison original={r.impact.originalPostDepositScore} edited={r.impact.editedPostDepositScore} />}
                  {r.impact.changes.map((c) => (
                    <p key={c.lineId}>{changeLabel(c.deltaKrw)}{c.description}</p>
                  ))}
                  {[
                    ...new Set([...r.impact.tradeoffs, ...r.impact.issues.map((i) => i.message)].filter(text => !r.impact?.changes.some(change => change.description === text))),
                  ].map((t, n) => (
                    <p key={n}>{t}</p>
                  ))}
                </>
              )}
              {editing ? (
                <EditForm
                  key={selected.candidateId + ':' + r.revision}
                  principal={selected.totalNewAllocationKrw}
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
              ) : (
                <button onClick={() => setEditing(true)}>
                  금액·실행일 수정
                </button>
              )}
              <button onClick={() => apply(false)}>원안 최종 적용</button>
              {r.state === 'READY' &&
                r.impact?.executable &&
                r.impact.previewId && (
                  <button onClick={() => apply(true)}>수정안 최종 적용</button>
                )}
            </section>
          )}
        {cancel ? (
          <>
            <p>이 분석을 취소할까요?</p>
            <button
              onClick={() =>
                void action.submit('cancel', async (opts) => {
                  await workflowApi.cancel(id, opts);
                  removeRunReference(userId, salaryId, id);
                  client.removeQueries({
                    queryKey: ['payday', 'active-run', salaryId],
                    exact: true,
                  });
                  navigate('/dashboard', { replace: true });
                }, false)
              }
            >
              전체 분석 취소 확인
            </button>
            <button onClick={() => setCancel(false)}>돌아가기</button>
          </>
        ) : (
          <button onClick={() => setCancel(true)}>전체 분석 취소</button>
        )}
      </fieldset>
      {action.feedback}
      <Link to="/dashboard">대시보드로</Link>
    </section>
  );
}

const speechStage = { OPENING: '발표', CHALLENGE: '반박', REPLY: '재반박' };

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
    <p>{LINE_LABEL[line.category]} {formatWon(line.amountKrw)}</p>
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
    {candidate.advantages.map((t, i) => <p key={'adv-' + i}>장점 · {t}</p>)}
    {candidate.drawbacks.map((t, i) => <p key={'draw-' + i}>주의점 · {t}</p>)}
    {candidate.issues.map((issue, i) => <p key={'issue-' + i}>{issue.message}</p>)}
  </>;
}

function EditForm({
  initialLines,
  principal,
  onSubmit,
}: {
  initialLines: Candidate['lines'];
  principal?: number;
  onSubmit: (items: Edit[]) => void;
}) {
  const [items, setItems] = useState(() =>
    initialLines.map(({ lineId, amountKrw, executionDate }) => ({
      lineId,
      amountKrw,
      executionDate,
    })),
  );
  const total = items.reduce((sum, item) => sum + item.amountKrw, 0);
  const validAmounts = items.every(item => Number.isSafeInteger(item.amountKrw) && item.amountKrw >= 0) && Number.isSafeInteger(total);
  const validPrincipal = typeof principal === 'number' && Number.isSafeInteger(principal) && principal >= 0;
  const totalMatches = validPrincipal && total === principal;
  const fixedAmount = (line: PlanLine) => (line.timing === 'KEEP' && line.executionDate !== null) || line.purpose === 'REQUIRED_PAYMENT';
  const fixedDate = (line: PlanLine) => line.timing === 'KEEP' || fixedAmount(line);
  const missingEditableDate = items.some((item, index) => item.amountKrw > 0 && !fixedDate(initialLines[index]) && !item.executionDate);
  return (
    <div className="live-edit-form">
      {items.map((item, index) => (
        <label key={item.lineId}>
          {LINE_LABEL[initialLines[index].category]}
          <input
            aria-label="배분 금액"
            readOnly={fixedAmount(initialLines[index])}
            type="number"
            min="0"
            value={Number.isNaN(item.amountKrw) ? '' : item.amountKrw}
            onChange={(e) =>
              setItems(
                items.map((i) =>
                  i === item ? { ...i, amountKrw: e.target.valueAsNumber } : i,
                ),
              )
            }
          />
          <input
            aria-label="실행일"
            readOnly={fixedDate(initialLines[index])}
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
          />
        </label>
      ))}
      <p className="live-edit-total">배분 원금 {validPrincipal ? formatWon(principal) : '확인 필요'} · 입력 합계 {validAmounts ? formatWon(total) : '확인 필요'}</p>
      {!validPrincipal && <p role="alert">배분 원금을 확인하지 못했어요. 화면을 다시 조회해 주세요.</p>}
      {missingEditableDate && <p role="status">직접 실행할 배분 항목의 실행일을 입력해 주세요.</p>}
      {validPrincipal && validAmounts && !totalMatches && <p role="status">배분 금액의 합계를 선택 원금과 맞춰 주세요.</p>}
      <button
        disabled={!validAmounts || !totalMatches || missingEditableDate}
        onClick={() => onSubmit(items)}
      >
        수정안 비교 요청
      </button>
    </div>
  );
}
