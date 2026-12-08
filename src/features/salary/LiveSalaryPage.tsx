import { QuerySkeleton } from '../../components/ui/Skeleton';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiAnalysisService, workflowApi, WorkflowConflict, WorkflowRejected, type AnalysisSession } from '../../api/analysis';
import { apiDashboardService, canAllocateSalary, canRecommendSalary, isValidAllocationAmount, type Salary } from '../../api/dashboard';
import { newIdempotencyKey } from '../../api/onboarding';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { PaydayActions } from '../../components/layout/PaydayActions';
import { formatWon } from '../../utils/format';
import { SalaryEntry } from './SalaryEntry';
import { supportedAmountsForReserve } from '../demo/publicScenario';
import { useSession } from '../../app/SessionContext';
import { readRunReference, saveRunReference, removeRunReference, readSelectionReference } from '../allocation/runReference';

type Attempt = {
  principal: number;
  previousRunId: string | null;
  previousCancelled?: boolean;
  createKey: string;
  startKey: string;
  session?: AnalysisSession;
};

export function LiveSalaryPage({ eventSalaryId }: { eventSalaryId?: string }) {
  const [params] = useSearchParams();
  const id = params.get('salaryId') ?? eventSalaryId;
  const { userId } = useSession();
  return id ? (
    <SalaryDetails key={JSON.stringify([userId, id])} id={id} remainingMode={params.get('mode') === 'remaining'} />
  ) : (
    <StatusPanel
      state="empty"
      message="월급 알림에서 입금 내역을 선택해 주세요."
    />
  );
}

// 누락/미확인 응답은 0원으로 간주하지 않는다. INSUFFICIENT는 검증된 예상액을 그대로 표시한다.
function confirmedReserve(salary: Salary): number | null {
  const value = salary.requiredReserveKrw;
  const status = salary.allocationRecommendationStatus;
  return (status === 'RECOMMENDED' || status === 'INSUFFICIENT') &&
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function useSalaryDetails(id: string) {
  return useQuery({
    queryKey: ['payday', 'salary-recommendation', id],
    queryFn: ({ signal }) => apiDashboardService.getSalary(id, signal, true),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: false,
  });
}

function SalaryDetails({ id, remainingMode }: { id: string; remainingMode: boolean }) {
  const navigate = useNavigate();
  const salary = useSalaryDetails(id);
  const client = useQueryClient();
  const { userId, publicDemo } = useSession();
  const activeKey = ['payday', 'active-run', id];
  const [storedRunId, setStoredRunId] = useState(() => readRunReference(userId, id) ?? client.getQueryData<AnalysisSession>(activeKey)?.runId ?? null);
  const active = useQuery({
    queryKey: ['payday', 'resume-run', userId, id, storedRunId],
    queryFn: ({ signal }) => apiAnalysisService.get(storedRunId!, signal),
    enabled: Boolean(storedRunId && salary.data && salary.data.salaryId === id && canAllocateSalary(salary.data)),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const [restartChoice, setRestartChoice] = useState(false);
  const expired = active.error instanceof WorkflowRejected && active.error.status === 404 && active.error.code === 'RUN_NOT_AVAILABLE';
  const completed = !active.isError && active.data?.runId === storedRunId && active.data?.isCurrent && active.data.state !== 'NEEDS_REANALYSIS' && active.data.factPackVersion != null && (active.data.phase === 'COMPLETE' || active.data.mode === 'USER_EDIT');
  const allocationPath = (runId: string) => {
    const candidateId = readSelectionReference(userId, id, runId);
    return '/allocation?' + new URLSearchParams({ salaryId: id, runId, ...(candidateId ? { candidateId } : {}), ...(remainingMode ? { mode: 'remaining' } : {}) });
  };
  const request = useRef<AbortController | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const [starting, setStarting] = useState(false);
  const [uncertainPrincipal, setUncertainPrincipal] = useState<number | null>(null);
  const uncertain = uncertainPrincipal !== null;
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function start(principal: number) {
    if (request.current || (uncertain && attempt.current?.principal !== principal)) return;
    // 결과가 불명확한 기존 요청은 같은 키로 복구하고 신규 요청만 현재 한도를 검증한다.
    if (!uncertain && (storedRunId && (active.isFetching || active.isPending || (active.isError && !expired)) || completed && !restartChoice)) return;
    if (!uncertain) {
      const detail = salary.data;
      if (salary.isFetching || salary.isError || !detail || detail.salaryId !== id ||
          !canAllocateSalary(detail) || !canRecommendSalary(detail) ||
          !isValidAllocationAmount(principal, detail.selectableMaxKrw)) return;
      const reserve = confirmedReserve(detail);
      if (reserve === null || principal < reserve) return;
    }
    if (attempt.current?.principal !== principal) {
      attempt.current = {
        principal,
        previousRunId: expired || completed ? null : storedRunId,
        createKey: newIdempotencyKey(),
        startKey: newIdempotencyKey(),
      };
    }
    const current = attempt.current;
    const controller = new AbortController();
    request.current = controller;
    setStarting(true);
    setError(null);
    try {
      if (current.previousRunId && !current.previousCancelled) {
        try {
          await workflowApi.cancel(current.previousRunId, { key: current.createKey, signal: controller.signal });
        } catch (failure) {
          if (!(failure instanceof WorkflowRejected && failure.status === 404 && failure.code === 'RUN_NOT_AVAILABLE')) throw failure;
        }
        current.previousCancelled = true;
        removeRunReference(userId, id, current.previousRunId);
        client.removeQueries({ queryKey: activeKey, exact: true });
        if (!controller.signal.aborted) setStoredRunId(null);
      }
      if (controller.signal.aborted) return;
      current.session ??= await apiAnalysisService.create(
        id,
        principal,
        current.createKey,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      // API-14의 불투명 세션 ID만 먼저 보존한다. 시작 응답 유실 후에도 API-16으로 확인한다.
      saveRunReference(userId, id, current.session.runId);
      client.setQueryData(activeKey, current.session);
      const started = await apiAnalysisService.start(
        current.session,
        current.startKey,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        saveRunReference(userId, id, started.runId);
        client.setQueryData(activeKey, { ...current.session, expiresAt: started.expiresAt });
        attempt.current = null;
        setUncertainPrincipal(null);
        navigate(
          `/allocation?${new URLSearchParams({ salaryId: id, runId: current.session.runId, ...(remainingMode ? { mode: 'remaining' } : {}) })}`,
        );
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        const rejected = failure instanceof WorkflowRejected || failure instanceof WorkflowConflict;
        if (current.session && failure instanceof WorkflowRejected && failure.status === 404 && failure.code === 'RUN_NOT_AVAILABLE') {
          removeRunReference(userId, id, current.session.runId);
          client.removeQueries({ queryKey: activeKey, exact: true });
          attempt.current = null;
          setStoredRunId(null);
          setUncertainPrincipal(null);
          void salary.refetch();
          setError('분석 세션이 만료되었거나 유효하지 않아요. 월급 정보를 다시 확인하고 새로 분석해 주세요.');
          return;
        }
        if (!uncertain && rejected) {
          if (current.session) setStoredRunId(current.session.runId);
          attempt.current = null;
          // API-14/15의 명시적 금융 조건 거절은 최신 사전 진단을 다시 조회한다.
          if (['INSUFFICIENT_FUNDS', 'SALARY_LIMIT_UNCONFIRMED', 'SALARY_ALREADY_PLANNED',
            'BELOW_MIN_PRINCIPAL', 'EXCEEDS_AVAILABLE', 'STALE_VERSION'].includes(failure.code ?? '')) {
            void salary.refetch();
            void client.invalidateQueries({ queryKey: ['dashboard'] });
          }
        } else setUncertainPrincipal(current.principal);
        setError(
          failure instanceof Error
            ? failure.message
            : '분석을 시작하지 못했어요.',
        );
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setStarting(false);
    }
  }

  if (salary.isPending)
    return (
      <QuerySkeleton label="월급 입금 내역을 불러오는 중이에요." variant="page" />
    );
  if (salary.isError && !salary.data)
    return (
      <StatusPanel
        state="error"
        message={salary.error.message}
        onRetry={() => void salary.refetch()}
      />
    );
  const {
    eligibility,
    amountKrw,
    creditedDate,
    employerLabel,
    existingPlanId,
    selectableMaxKrw,
  } = salary.data;
  if (!canAllocateSalary(salary.data) || salary.data.salaryId !== id) {
    const planned = eligibility === 'ALREADY_PLANNED' || Boolean(existingPlanId);
    const message =
      planned
        ? '이미 배분 계획을 적용한 월급이에요.'
        : selectableMaxKrw === 0
          ? '이번에 배분할 수 있는 금액은 0원이에요.'
          : selectableMaxKrw === null
            ? '배분할 수 있는 금액을 확인하지 못했어요.'
            : '이번 월급은 배분할 수 없어요.';
    return (
      <section className="salary-input">
        <h1>월급 입금 내역</h1>
        <p>
          {employerLabel} · {creditedDate} · {formatWon(amountKrw)}
        </p>
        <StatusPanel state="empty" message={message} />
        {!planned && selectableMaxKrw === null && <Button variant="secondary" onClick={() => void salary.refetch()} disabled={salary.isFetching}>다시 확인</Button>}
        {planned && existingPlanId && salary.data.salaryId === id ? (
          <Link to={`/execution?${new URLSearchParams({ planId: existingPlanId })}`}>
            기존 배분 계획 확인하기
          </Link>
        ) : (
          <Link to="/dashboard">대시보드로 이동</Link>
        )}
      </section>
    );
  }
  if (!starting && !uncertain && storedRunId && active.isPending)
    return <QuerySkeleton label="이전 분석을 확인하고 있어요." variant="card" />;
  if (!starting && !uncertain && storedRunId && active.isError && !expired && !active.data)
    return <StatusPanel state="error" message="기존 분석 상태를 확인하지 못했어요." onRetry={() => void active.refetch()} />;
  if (!starting && !uncertain && completed && !restartChoice && active.data) {
    const completedRunId = active.data.runId;
    return (
      <section className="payday-with-action">
        <h1>이전에 분석한 배분안이 있어요</h1>
        <Card><p>기존 배분안을 이어서 확인하거나 새로운 조건으로 다시 분석할 수 있어요.</p></Card>
        <PaydayActions>
          <Button variant="secondary" disabled={active.isFetching} onClick={() => setRestartChoice(true)}>다시 분석하기</Button>
          <Button disabled={active.isFetching} onClick={() => navigate(allocationPath(completedRunId))}>이어서 보기</Button>
        </PaydayActions>
      </section>
    );
  }
  const reserve = confirmedReserve(salary.data);
  const retryRecommendation = reserve === null && salary.data.allocationRecommendationStatus !== 'BELOW_THRESHOLD';
  const recommendationBlocked = !canRecommendSalary(salary.data);
  return (
    <>
      <div inert={starting || uncertain || salary.isFetching || salary.isError || Boolean(storedRunId && (active.isFetching || (active.isError && !expired)))}>
        <SalaryEntry
          salary={{
            employer: employerLabel,
            creditedDate,
            amount: amountKrw,
            available: salary.data.selectableMaxKrw,
            requiredReserve: reserve,
          }}
          supportedAmounts={publicDemo ? supportedAmountsForReserve(reserve) : undefined}
          onStart={(principal) => void start(principal)}
          disabled={recommendationBlocked || salary.isFetching || salary.isError}
          remainingMode={remainingMode}
        />
      </div>
      {!starting && !uncertain && (retryRecommendation || salary.isError) && <Button variant="secondary" onClick={() => void salary.refetch()} disabled={salary.isFetching}>월급 정보 다시 확인</Button>}
      {!starting && storedRunId && active.isError && !expired && <StatusPanel state="error" message="기존 분석 상태를 확인하지 못했어요." onRetry={() => void active.refetch()} />}
      {starting && (
        <div className="salary-submit-feedback"><div><LoadingState label="분석 요청 처리 중" /><strong role="status">분석을 접수하고 있어요.</strong></div></div>
      )}
      {uncertainPrincipal !== null && <Button variant="secondary" disabled={starting} onClick={() => void start(uncertainPrincipal)}>같은 분석 요청 다시 시도 · {formatWon(uncertainPrincipal)}</Button>}
      {error && (
        <p className="pd-status" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
