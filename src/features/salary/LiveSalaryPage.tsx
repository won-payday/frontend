import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiAnalysisService, type AnalysisSession } from '../../api/analysis';
import { apiDashboardService, canAllocateSalary } from '../../api/dashboard';
import { newIdempotencyKey } from '../../api/onboarding';
import { StatusPanel } from '../../components/ui/StatusPanel';
import { formatWon } from '../../utils/format';
import { SalaryEntry } from './SalaryEntry';

type Attempt = {
  principal: number;
  createKey: string;
  startKey: string;
  session?: AnalysisSession;
};

export function LiveSalaryPage({ eventSalaryId }: { eventSalaryId?: string }) {
  const [params] = useSearchParams();
  const id = params.get('salaryId') ?? eventSalaryId;
  return id ? (
    <SalaryDetails key={id} id={id} remainingMode={params.get('mode') === 'remaining'} />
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
  const [openedAt] = useState(() => Date.now());
  const activeKey = ['payday', 'active-run', id];
  const active = client.getQueryData<AnalysisSession>(activeKey);
  const request = useRef<AbortController | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function start(principal: number) {
    if (request.current) return;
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
      await apiAnalysisService.start(
        current.session,
        current.startKey,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        client.setQueryData(activeKey, current.session);
        navigate(
          `/allocation?${new URLSearchParams({ salaryId: id, runId: current.session.runId, ...(remainingMode ? { mode: 'remaining' } : {}) })}`,
        );
      }
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : '분석을 시작하지 못했어요.',
        );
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
      {active && Date.parse(active.expiresAt) > openedAt && (
        <Link
          to={
            '/allocation?' +
            new URLSearchParams({ salaryId: id, runId: active.runId, ...(remainingMode ? { mode: 'remaining' } : {}) })
          }
        >
          진행 중인 분석 이어보기
        </Link>
      )}
      <div inert={starting}>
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
      {error && (
        <p className="pd-status" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
