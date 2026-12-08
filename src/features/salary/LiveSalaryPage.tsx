import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiAnalysisService, WorkflowConflict, WorkflowRejected, type AnalysisSession } from '../../api/analysis';
import { apiDashboardService, canAllocateSalary, isValidAllocationAmount, MIN_ALLOCATION_KRW } from '../../api/dashboard';
import { newIdempotencyKey } from '../../api/onboarding';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { formatWon } from '../../utils/format';
import { SalaryEntry } from './SalaryEntry';
import { useSession } from '../../app/SessionContext';
import { readRunReference, saveRunReference, removeRunReference } from '../allocation/runReference';

type Attempt = {
  principal: number;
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

function useSalaryDetails(id: string) {
  return useQuery({
    queryKey: ['payday', 'salary', id],
    queryFn: ({ signal }) => apiDashboardService.getSalary(id, signal),
    staleTime: 0,
  });
}

function SalaryDetails({ id, remainingMode }: { id: string; remainingMode: boolean }) {
  const navigate = useNavigate();
  const salary = useSalaryDetails(id);
  const client = useQueryClient();
  const { userId } = useSession();
  const activeKey = ['payday', 'active-run', id];
  const [storedRunId] = useState(() => readRunReference(userId, id) ?? client.getQueryData<AnalysisSession>(activeKey)?.runId ?? null);
  const active = useQuery({
    queryKey: ['payday', 'resume-run', userId, id, storedRunId],
    queryFn: ({ signal }) => apiAnalysisService.get(storedRunId!, signal),
    enabled: Boolean(storedRunId && salary.data && salary.data.salaryId === id && canAllocateSalary(salary.data)),
    staleTime: 0,
    retry: false,
  });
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
    if (!uncertain && (!salary.data || salary.data.salaryId !== id || !canAllocateSalary(salary.data) || !isValidAllocationAmount(principal, salary.data.selectableMaxKrw))) return;
    if (attempt.current?.principal !== principal) {
      attempt.current = {
        principal,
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
      current.session ??= await apiAnalysisService.create(
        id,
        principal,
        current.createKey,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      // API-14의 불투명 세션 ID만 먼저 보존한다. 시작 응답 유실 후에도 API-16으로 확인한다.
      saveRunReference(userId, id, current.session.runId);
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
          setUncertainPrincipal(null);
          void salary.refetch();
          setError('분석 세션이 만료되었거나 유효하지 않아요. 월급 정보를 다시 확인하고 새로 분석해 주세요.');
          return;
        }
        if (!uncertain && rejected) attempt.current = null;
        else setUncertainPrincipal(current.principal);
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
      <StatusPanel
        state="loading"
        message="월급 입금 내역을 불러오는 중이에요."
      />
    );
  if (salary.isError)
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
            : selectableMaxKrw < MIN_ALLOCATION_KRW
              ? '배분 가능한 금액이 20만원 미만이에요.'
              : '이번 월급은 배분할 수 없어요.';
    return (
      <section className="salary-input">
        <h1>월급 입금 내역</h1>
        <p>
          {employerLabel} · {creditedDate} · {formatWon(amountKrw)}
        </p>
        <StatusPanel state="empty" message={message} />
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
  return (
    <>
      {!uncertain && !active.isError && !active.isFetching && active.data?.runId === storedRunId && active.data.isCurrent && active.data.state !== 'NEEDS_REANALYSIS' && (
        <Link
          to={
            '/allocation?' +
            new URLSearchParams({ salaryId: id, runId: active.data.runId, ...(remainingMode ? { mode: 'remaining' } : {}) })
          }
        >
          진행 중인 분석 이어보기
        </Link>
      )}
      {storedRunId && active.isError && !(active.error instanceof WorkflowRejected && active.error.status === 404 && active.error.code === 'RUN_NOT_AVAILABLE') && (
        <div role="alert">
          <p>기존 분석 상태를 확인하지 못했어요.</p>
          <button type="button" onClick={() => void active.refetch()}>기존 분석 다시 확인</button>
        </div>
      )}
      <div inert={starting || uncertain || salary.isFetching || Boolean(storedRunId && (active.isFetching || (active.isError && !(active.error instanceof WorkflowRejected && active.error.status === 404 && active.error.code === 'RUN_NOT_AVAILABLE'))))}>
        <SalaryEntry
          salary={{
            employer: employerLabel,
            creditedDate,
            amount: amountKrw,
            available: salary.data.selectableMaxKrw,
          }}
          onStart={(principal) => void start(principal)}
          showRemaining={false}
          remainingMode={remainingMode}
        />
      </div>
      {starting && (
        <StatusPanel state="loading" message="분석을 접수하고 있어요." />
      )}
      {uncertainPrincipal !== null && <button type="button" disabled={starting} onClick={() => void start(uncertainPrincipal)}>같은 분석 요청 다시 시도 · {formatWon(uncertainPrincipal)}</button>}
      {error && (
        <p className="pd-status" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
