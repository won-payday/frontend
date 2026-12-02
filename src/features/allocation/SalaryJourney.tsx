import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SalaryEntry } from '../salary/SalaryEntry';
import { AnalysisStage } from '../analysis/AnalysisStage';
import { FriendsMeeting } from '../meeting/FriendsMeeting';
import { PlanReview } from '../plan/PlanReview';
import { ExecutionFlow, type AppliedPlan } from '../execution/ExecutionFlow';
import {
  salary,
  question,
  demoCandidates,
  demoPlan,
  demoPreview,
  demoApplied,
} from './demo';
import './journey.css';

const appliedKey = 'payday.mock.applied.salary-2026-11-25.v1';
function readApplied(): AppliedPlan | null {
  try {
    return JSON.parse(localStorage.getItem(appliedKey) ?? 'null');
  } catch {
    return null;
  }
}
export function SalaryJourney() {
  const location = useLocation(),
    navigate = useNavigate();
  const [applied, setApplied] = useState(readApplied);
  const [error, setError] = useState('');
  const draft = location.state as {
    principal?: number;
    answer?: number;
    selected?: number;
    review?: boolean;
  } | null;
  const principal = draft?.principal ?? 0;
  const stage = location.pathname;
  function save(p: AppliedPlan) {
    try {
      localStorage.setItem(appliedKey, JSON.stringify(p));
      setApplied(p);
      setError('');
      navigate('/execution', { replace: true });
    } catch {
      setError('저장 공간을 확인한 뒤 다시 시도해 주세요.');
    }
  }
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => setError('')}>다시 보기</button>
      </p>
    );
  if (stage === '/execution')
    return applied ? (
      <ExecutionFlow
        plan={applied}
        onChange={save}
        onDashboard={() => navigate('/dashboard')}
      />
    ) : (
      <Navigate to="/payday" replace />
    );
  if (applied) return <Navigate to="/execution" replace />;
  if (stage === '/payday')
    return (
      <SalaryEntry
        salary={salary}
        onStart={(value) =>
          navigate('/allocation', { state: { principal: value } })
        }
      />
    );
  if (!principal) return <Navigate to="/payday" replace />;
  const plans = demoCandidates(principal, draft?.answer ?? null);
  if (!plans.length)
    return (
      <section>
        <h1>배분안을 준비할 수 없어요</h1>
        <p>현재 모의 응답은 320만 원과 310만 원을 지원해요.</p>
        <Link to="/payday">배분액 다시 입력하기</Link>
      </section>
    );
  if (stage === '/allocation')
    return (
      <AnalysisStage
        question={principal === salary.available ? question : undefined}
        onReady={(answer) =>
          navigate('/allocation/meeting', {
            replace: true,
            state: { principal, answer },
          })
        }
      />
    );
  if (stage === '/allocation/meeting')
    return (
      <FriendsMeeting
        review={draft?.review}
        excluded={draft?.review ? draft.selected : undefined}
        plans={plans}
        onSelect={(selected) =>
          navigate('/allocation/plan', { state: { ...draft, selected } })
        }
      />
    );
  const p = plans[draft?.selected ?? -1];
  if (!p) return <Navigate to="/allocation/meeting" state={draft} replace />;
  const plan = demoPlan(p, principal);
  return (
    <PlanReview
      plan={plan}
      onPreview={(lines) => demoPreview(plan, lines)}
      onApply={(view) => save(demoApplied(view))}
      onReselect={() =>
        navigate('/allocation/meeting', { state: { ...draft, review: true } })
      }
    />
  );
}
