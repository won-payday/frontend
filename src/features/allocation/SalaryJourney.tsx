import { RequestIndicator } from '../../components/ui/RequestIndicator';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SalaryEntry } from '../salary/SalaryEntry';
import { AnalysisStage } from '../analysis/AnalysisStage';
import { FriendsMeeting, type Presentation } from '../meeting/FriendsMeeting';
import { PlanReview } from '../plan/PlanReview';
import { ExecutionFlow, type AppliedPlan } from '../execution/ExecutionFlow';
import {
  question,
  demoCandidates,
  defaultFixedLiving, minimumPrincipal,
  demoPlan,
  demoPreview,
  demoApplied,
} from './demo';
import type { SalaryEvent } from '../salary/SalaryArrival';
import { mockResponse } from './mockResponse';
import { changePaydayScreen } from './transition';
import './journey.css';

// The current demo ledger has no unresolved objective-analysis questions.
function loadObjectiveQuestion(signal: AbortSignal) {
  return mockResponse(undefined, 900, signal);
}

function readApplied(appliedKey: string): AppliedPlan | null {
  try {
    return JSON.parse(localStorage.getItem(appliedKey) ?? 'null');
  } catch {
    return null;
  }
}
export function SalaryJourney({
  event,
  preview = false,
  previewPlan,
  onPreviewSave,
  fixedLiving = defaultFixedLiving,
  remainingMode = false,
}: {
  event: SalaryEvent | null;
  preview?: boolean;
  fixedLiving?: number;
  remainingMode?: boolean;
  previewPlan?: AppliedPlan | null;
  onPreviewSave?: (plan: AppliedPlan) => void;
}) {
  const location = useLocation(),
    navigate = useNavigate();
  const appliedKey = `payday.mock.applied.${event?.id}.v1`;
  const [applied, setApplied] = useState(() =>
    preview ? (previewPlan ?? null) : readApplied(appliedKey),
  );
  const alternatives = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const draft = location.state as {
    principal?: number;
    answer?: number;
    selected?: number;
    review?: boolean;
    plans?: Presentation[];
  } | null;
  const principal = draft?.principal ?? 0;
  const stage = location.pathname;
  const available = event?.salary.available;
  const loadQuestion = useCallback(
    (signal: AbortSignal) =>
      mockResponse(principal === available && principal - minimumPrincipal(fixedLiving) >= 200000 ? question : undefined, 900, signal),
    [principal, available, fixedLiving],
  );
  const loadPlans = useCallback(
    (answer: number | null, signal: AbortSignal) =>
      mockResponse(demoCandidates(principal, answer, fixedLiving), 1200, signal),
    [principal, fixedLiving],
  );
  const showMeeting = useCallback(
    (answer: number | null, plans: Presentation[]) =>
      navigate('/allocation/meeting', {
        replace: true,
        state: { principal, answer, plans },
      }),
    [navigate, principal],
  );
  const [saving, setSaving] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [stage],
  );
  async function save(p: AppliedPlan) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(
      !applied
        ? '계획을 적용하고 있어요'
        : !applied.approved
          ? '승인을 확인하고 있어요'
          : '모의 실행 결과를 기다리고 있어요',
    );
    try {
      await mockResponse(null, 650, controller.signal);
      if (controller.signal.aborted) return;
      onPreviewSave?.(p);
      if (!preview) localStorage.setItem(appliedKey, JSON.stringify(p));
      setApplied(p);
      setError('');
      if (stage !== '/execution') navigate('/execution', { replace: true });
    } catch {
      setError(controller.signal.aborted
        ? '화면 이동으로 저장이 취소됐어요. 배분 계획을 다시 확인해 주세요.'
        : '저장 공간을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      request.current = null;
      setSaving('');
    }
  }
  if (!event) return <Navigate to="/dashboard" replace />;
  const { salary } = event;
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => setError('')}>다시 보기</button>
      </p>
    );
  if (stage === '/execution')
    return applied ? (
      <>
        <div inert={!!saving}>
          <ExecutionFlow
            plan={applied}
            onChange={save}
            onDashboard={() => changePaydayScreen(() => navigate('/dashboard'))}
          />
        </div>
        {saving && <RequestIndicator blocking message={saving} execution={saving === '모의 실행 결과를 기다리고 있어요'} />}
      </>
    ) : (
      <Navigate to="/payday" replace />
    );
  if (applied) return <Navigate to="/execution" replace />;
  if (stage === '/payday')
    return (
      <SalaryEntry
        salary={salary}
        remainingMode={remainingMode}
        onStart={(value) =>
          navigate('/allocation', { state: { principal: value } })
        }
      />
    );
  if (!principal) return <Navigate to="/payday" replace />;
  const plans =
    draft?.plans ?? demoCandidates(principal, draft?.answer ?? null, fixedLiving);
  if (!plans.length)
    return (
      <section>
        <h1>배분안을 준비할 수 없어요</h1>
        <p>생활비와 예정 납부액을 준비하려면 {Math.max(0, minimumPrincipal(fixedLiving) - principal).toLocaleString('ko-KR')}원이 더 필요해요.</p>
        {salary.available < minimumPrincipal(fixedLiving) ? (
          <><p>다음 월급부터 함께 나눠봐요.</p><Link to="/dashboard">대시보드로 돌아가기</Link></>
        ) : (
          <Link to="/payday">배분액 다시 입력하기</Link>
        )}
      </section>
    );
  if (stage === '/allocation')
    return (
      <AnalysisStage
        loadObjectiveQuestion={loadObjectiveQuestion}
        loadQuestion={loadQuestion}
        loadPlans={loadPlans}
        onReady={showMeeting}
      />
    );
  if (stage === '/allocation/meeting')
    return (
      <FriendsMeeting
        review={draft?.review}
        excluded={draft?.review ? draft.selected : undefined}
        plans={plans}
        onSelect={(selected) =>
          changePaydayScreen(() =>
            navigate('/allocation/plan', { state: { ...draft, selected } }),
          )
        }
      />
    );
  const p = plans[draft?.selected ?? -1];
  if (!p) return <Navigate to="/allocation/meeting" state={draft} replace />;
  const plan = demoPlan(p, principal);
  return (
    <>
      <div inert={!!saving}>
        <PlanReview
          plan={plan}
          onPreview={(lines, signal) =>
            mockResponse(demoPreview(plan, lines, fixedLiving), 700, signal)
          }
          onApply={(view) => save({ ...demoApplied(view), scheduledLiving: fixedLiving })}
          key={p.role}
          onReselect={() => alternatives.current?.showModal()}
        />
      </div>
      <dialog
        ref={alternatives}
        className="friend-picker alternative-picker"
        aria-label="다른 안 선택하기"
      >
        <h2>다른 안 선택하기</h2>
        {plans.map(
          (candidate, selected) =>
            candidate.role !== p.role && (
              <button
                key={candidate.role}
                className="choice"
                onClick={() => {
                  alternatives.current?.close();
                  navigate('/allocation/plan', {
                    replace: true,
                    state: { ...draft, selected },
                  });
                }}
              >
                <img src={candidate.image} alt="" />
                <b>{candidate.name}</b>
                <small>{candidate.highlight}</small>
              </button>
            ),
        )}
        <button onClick={() => alternatives.current?.close()}>닫기</button>
      </dialog>
      {saving && <RequestIndicator blocking message={saving} execution={saving === '모의 실행 결과를 기다리고 있어요'} />}
    </>
  );
}
