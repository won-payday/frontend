import { StatusPanel } from '../../components/ui/StatusPanel';
import { QuerySkeleton } from '../../components/ui/Skeleton';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, Coins, ListChecks, Wallet } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiDashboardService, canRecommendSalary, type DashboardService, type HistoryRow, type PlanLine, type ExecutionReceipt, type Home, type PendingAction, type Salary } from '../../api/dashboard';
import { formatWon, toKstDate, formatKoreanDateTime } from '../../utils/format';
import { certaintyLabel, taxBasisLabel } from '../../utils/financialLabels';
import { HISTORY_STATUS, RECEIPT_STATUS, LINE_LABEL, lineStatus, receiptsForLine, PENDING_STATUS, pendingButton } from './dashboardView';
import { FinancialCalendar, calendarQueryOptions } from './FinancialCalendar';
import { nextPaydayInMonth, followingMonth } from './calendarQueries';
import { getDefaultDashboardService } from './mockDashboardService';
import { DdayCard, ExistingSalaryCard, PaydayBanner, PaydayMini } from './PaydayTopCard';
import '../../styles/payday-intro.css';
import '../../styles/dashboard.css';
import './dashboard-product.css';
import './history-product.css';

export const DASHBOARD_KEY = ['dashboard'] as const;

// 시연 중 ?mock= 으로 데이터 출처(Mock 상태)를 바꾸면 이전 상태의 캐시가 30초 동안 남는다. 출처가 바뀌면 대시보드 캐시를 비운다.
const lastService = new WeakMap<object, DashboardService>();

function StatusMessage({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return <StatusPanel state={onRetry ? 'error' : 'empty'} message={text} onRetry={onRetry} />;
}

/** 대시보드 (#9 · 기획 F24~F27, API-13·24~27) */
export function DashboardPage({ useCurrentCalendarDate = false, service, top, preview = false }: { useCurrentCalendarDate?: boolean; preview?: boolean; top?: ReactNode; notifications?: boolean; service?: DashboardService }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dashboard] = useState(() => {
    const next = service ?? getDefaultDashboardService(location.search);
    if (lastService.get(queryClient) !== next) {
      queryClient.removeQueries({ queryKey: DASHBOARD_KEY });
      lastService.set(queryClient, next);
    }
    return next;
  });
  const [currentDate, setCurrentDate] = useState(() => toKstDate(new Date()));
  useEffect(() => {
    if (!useCurrentCalendarDate) return;
    let timer: number;
    function refreshDate() {
      window.clearTimeout(timer);
      const now = new Date();
      const date = toKstDate(now);
      setCurrentDate(date);
      const nextMidnight = Date.parse(date + 'T00:00:00+09:00') + 86_400_000;
      timer = window.setTimeout(refreshDate, nextMidnight - now.getTime());
    }
    refreshDate();
    window.addEventListener('focus', refreshDate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refreshDate);
    };
  }, [useCurrentCalendarDate]);
  const [previewPlanRequest, setPreviewPlanRequest] = useState<{ planId: string; sequence: number } | null>(null);
  const [closedBannerSalaryId, setClosedBannerSalaryId] = useState<string | null>(null);
  const [collapsedExistingSalaryId, setCollapsedExistingSalaryId] = useState<string | null>(null);
  const splitStarted = useRef(false);
  useEffect(() => { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; }, []);

  const home = useQuery({
    queryKey: [...DASHBOARD_KEY, 'home'],
    queryFn: ({ signal }) => dashboard.getDashboard(signal),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    // 입금 이벤트는 알림 계층에서 dashboard를 무효화한다. 금융 조회는 반복하지 않는다.
    refetchInterval: false,
  });
  // 구 API-24의 currentSalaryId에는 과거 미적용 급여도 들어갈 수 있다.
  const hasAvailableSalaryField = home.data != null && Object.hasOwn(home.data, 'availableSalaryId');
  const currentSalaryId = hasAvailableSalaryField ? home.data?.currentSalaryId ?? null : null;
  const availableSalaryId = hasAvailableSalaryField ? home.data?.availableSalaryId ?? null : home.data?.currentSalaryId ?? null;
  const manualSalaryId = availableSalaryId === currentSalaryId ? null : availableSalaryId;
  const currentSalary = useDashboardSalary(dashboard, currentSalaryId, true);
  const manualSalary = useDashboardSalary(dashboard, manualSalaryId, true);
  const referenceDay = useCurrentCalendarDate ? currentDate : toKstDate(home.data?.asOf ?? new Date());
  const needsCountdown = home.isSuccess && !currentSalaryId && !top;
  const liveCalendar = dashboard === apiDashboardService;
  const month = referenceDay.slice(0, 7);
  const asOf = home.data?.asOf ?? null;
  const currentMonth = useQuery({ ...calendarQueryOptions(dashboard, month, asOf), enabled: needsCountdown && liveCalendar });
  const currentPayday = currentMonth.isSuccess ? nextPaydayInMonth(currentMonth.data, referenceDay) : null;
  const nextMonth = useQuery({ ...calendarQueryOptions(dashboard, followingMonth(month), asOf), enabled: needsCountdown && liveCalendar && currentMonth.isSuccess && !currentMonth.isFetching && !currentPayday });
  const previewPayday = useQuery({ queryKey: [...DASHBOARD_KEY, 'next-payday', referenceDay, asOf], queryFn: ({ signal }) => dashboard.getNextPaydayDate(referenceDay, signal), enabled: needsCountdown && !liveCalendar, refetchOnMount: 'always' });
  const nextPaydayError = liveCalendar ? currentMonth.isError || (!currentPayday && nextMonth.isError) : previewPayday.isError;
  const retryPayday = () => liveCalendar ? currentMonth.isError ? currentMonth.refetch() : nextMonth.refetch() : previewPayday.refetch();
  const history = useInfiniteQuery({
    queryKey: [...DASHBOARD_KEY, 'history'],
    initialPageParam: null as string|null,
    queryFn: ({ signal,pageParam }) => dashboard.getHistory(signal,pageParam),
    getNextPageParam: page => page.nextCursor ?? undefined,
    select: data => ({ items: [...new Map(data.pages.flatMap(page => page.items).map(item => [item.planId, item])).values()] }),
    refetchOnMount: 'always',
    enabled: Boolean(home.data?.hasPlan),
  });

  if (home.isPending) return <QuerySkeleton label="대시보드를 불러오는 중이에요…" variant="dashboard" />;
  if (home.isError || !home.data) return <StatusMessage text="대시보드를 불러오지 못했어요." onRetry={() => home.refetch()} />;

  const today = toKstDate(home.data.asOf ?? new Date());
  const calendarDate = useCurrentCalendarDate ? currentDate : today;
  const newSalary = currentSalary.data;
  const existingSalary = manualSalary.data;
  const nextPaydayDate = !needsCountdown || nextPaydayError ? null : liveCalendar ? currentPayday ?? (currentMonth.isSuccess && nextMonth.isSuccess ? nextPaydayInMonth(nextMonth.data, referenceDay) : null) : previewPayday.data ?? null;
  const latest = history.data?.items[0] ?? null;
  const paydays = [newSalary?.creditedDate, existingSalary?.creditedDate, latest?.salaryDate, nextPaydayDate].filter((d): d is string => Boolean(d));
  const goSplit = (salary: Salary, remaining = false) => {
    const query = remaining ? manualSalary : currentSalary;
    if (splitStarted.current || query.isFetching || query.isError || !canRecommendSalary(salary)) return;
    splitStarted.current = true;
    const { salaryId } = salary;
    navigate(`/payday?salaryId=${encodeURIComponent(salaryId)}${remaining ? '&mode=remaining' : ''}`, { state: { salaryId } });
  };

  const openPreviewPlan = (planId: string) => {
    setPreviewPlanRequest(previous => ({ planId, sequence: (previous?.sequence ?? 0) + 1 }));
    document.getElementById('historyTitle')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };
  const openPlan = (salary: Salary) => salary.existingPlanId ? () => navigate(`/execution?${new URLSearchParams({ planId: salary.existingPlanId as string })}`) : undefined;

  return (
    <div className="payday-scope pd-dash pd-product-dashboard">
      <div className="pd-top">
        {top || <>{currentSalaryId && currentSalary.isPending ? (
          <QuerySkeleton label="월급 정보를 확인하는 중이에요…" variant="card" />
        ) : currentSalaryId && currentSalary.isError ? (
          <StatusMessage text="월급 정보를 불러오지 못했어요." onRetry={() => currentSalary.refetch()} />
        ) : newSalary ? (
          closedBannerSalaryId === newSalary.salaryId ? <PaydayMini salary={newSalary} checking={currentSalary.isFetching} onRetry={() => void currentSalary.refetch()} onSplit={() => goSplit(newSalary)} onPlan={openPlan(newSalary)} /> : <PaydayBanner salary={newSalary} checking={currentSalary.isFetching} onRetry={() => void currentSalary.refetch()} today={today} onSplit={() => goSplit(newSalary)} onClose={() => setClosedBannerSalaryId(newSalary.salaryId)} onPlan={openPlan(newSalary)} />
        ) : (
          nextPaydayError ? <StatusMessage text="월급 예정일을 불러오지 못했어요." onRetry={() => void retryPayday()} /> : <DdayCard today={referenceDay} nextPaydayDate={nextPaydayDate} />
        )}
          {manualSalaryId && manualSalary.isPending && <QuerySkeleton label="기존 월급 정보를 확인하는 중이에요…" variant="card" />}
          {manualSalary.isSuccess && existingSalary && <ExistingSalaryCard salary={existingSalary} onSplit={() => goSplit(existingSalary, true)} onPlan={openPlan(existingSalary)} onRetry={() => void manualSalary.refetch()} checking={manualSalary.isFetching} collapsed={collapsedExistingSalaryId === existingSalary.salaryId} onToggle={() => setCollapsedExistingSalaryId((id) => id === existingSalary.salaryId ? null : existingSalary.salaryId)} />}
          {manualSalaryId && manualSalary.isError && <StatusMessage text="월급 정보를 불러오지 못했어요." onRetry={() => manualSalary.refetch()} />}
        </>}
      </div>

      {home.data.hasPlan ? (
        <>
          <div className="dash-financial-overview" aria-label="생활비 및 실행 현황">
            <LivingCard home={home.data} />
            <PendingSection items={home.data.pending} today={today} preview={preview} onOpen={(item) => preview ? openPreviewPlan(item.planId) : navigate('/execution', { state: { planId: item.planId, lineId: item.lineId } })} />
          </div>
          <FinancialCalendar groupEstimates={preview} key={calendarDate} today={calendarDate} asOf={home.data.asOf} paydays={paydays} service={dashboard} />
          <HistorySection previewPlanRequest={previewPlanRequest} rows={history.data?.items ?? []} isPending={history.isPending} refreshing={history.isFetching && !history.isFetchingNextPage && !history.isPending} isError={history.isError} onRetry={() => history.refetch()} service={dashboard} />
          {history.hasNextPage && <button className="button button--secondary history-more" type="button" disabled={history.isFetchingNextPage} aria-busy={history.isFetchingNextPage} onClick={()=>void history.fetchNextPage()}>{history.isFetchingNextPage ? '기록을 불러오는 중…' : '이전 배분 기록 더 보기'}</button>}
        </>
      ) : (
        <>
          <FinancialCalendar groupEstimates={preview} key={calendarDate} today={calendarDate} asOf={home.data.asOf} paydays={paydays} service={dashboard} />
          <section className="pd-card dash-list" aria-labelledby="dash-first-title">
            <h2 id="dash-first-title">월급을 나누면 볼 수 있어요</h2>
            <div className="dash-row"><Wallet aria-hidden="true" size={20} /><div><b>생활비 전망</b><p>월급을 나누면 이번 달 생활비 전망을 보여드려요.</p></div></div>
            <div className="dash-row"><ListChecks aria-hidden="true" size={20} /><div><b>미실행 항목</b><p>아직 실행할 항목이 없어요.</p></div></div>
            <div className="dash-row"><Coins aria-hidden="true" size={20} /><div><b>월급 배분 기록</b><p>첫 월급을 나누면 여기에 기록돼요.</p></div></div>
          </section>
        </>
      )}


    </div>
  );
}

function useDashboardSalary(service: DashboardService, salaryId: string | null, includeRecommendation = false) {
  return useQuery({
    queryKey: [...DASHBOARD_KEY, includeRecommendation ? 'salary-recommendation' : 'salary', salaryId],
    queryFn: ({ signal }) => service.getSalary(salaryId as string, signal, includeRecommendation),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: false,
    enabled: Boolean(salaryId),
    select: (salary) => {
      if (salary.salaryId !== salaryId) throw new Error('급여 조회 결과가 일치하지 않아요.');
      return salary;
    },
  });
}

const BAR_COLORS = { reserved: '#9CA3AF', remaining: '#0083CA', spent: '#DDE1E6' };

/** 이번 달 생활비: 서버가 준 금액(예정 지출·남은 생활비·사용한 생활비)을 그대로 보여준다. */
function LivingCard({ home }: { home: Home }) {
  // API-24는 현재 생활비 기준 planId/총액을 제공하지 않는다. 과거 이력으로 대체하지 않는다.
  const parts = [
    { key: 'reserved', label: '예정 지출', value: home.reservedKrw, color: BAR_COLORS.reserved },
    { key: 'remaining', label: '남은 생활비', value: home.remainingLivingKrw, color: BAR_COLORS.remaining },
    { key: 'spent', label: '사용한 생활비', value: home.spentKrw, color: BAR_COLORS.spent },
  ];
  // 막대는 세 값의 비율만 그린다(flex-grow). 하나라도 미확인(null)일 때만 막대 대신 안내 문구를 보여준다.
  // 세 값이 모두 확인된 0원이면 빈 막대로 보여준다.
  const hasUnknown = parts.some((part) => part.value == null);

  return (
    <section className="pd-card living-card" aria-labelledby="livingTitle">
      <div className="living-head"><h2 id="livingTitle">이번 달 생활비</h2><span className="living-icon" aria-hidden="true"><Wallet size={20} /></span></div>
      <div className="living-balance">
        <span className="living-label">남은 생활비</span>
        <strong className="living-amount">{formatWon(home.remainingLivingKrw)}</strong>
      </div>
      {!hasUnknown ? (
        <div className="living-bar" aria-hidden="true">
          {parts.map((part) => (part.value ? <i key={part.key} style={{ flexGrow: part.value, background: part.color }} /> : null))}
        </div>
      ) : (
        <p className="living-note" role="status">일부 금액을 확인하고 있어요. 확인되면 막대로 보여드려요.</p>
      )}
      <div className="living-legend" aria-label="생활비 구성">
        {parts.map((part) => (
          <div key={part.key} className="living-row">
            <span><i className="swatch" style={{ background: part.color }} />{part.label}</span>
            <b>{formatWon(part.value)}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function PendingSection({ items, today, onOpen, preview = false }: { items: PendingAction[]; today: string; onOpen: (item: PendingAction) => void; preview?: boolean }) {
  if (!items.length) {
    return (
      <section className="pd-card dash-done">
        <CheckCircle2 aria-hidden="true" className="dash-check" size={28} />
        <div><b>미실행 항목 0건</b><p>실행할 항목이 없어요.</p></div>
      </section>
    );
  }
  return (
    <section className="pd-card todo-card" aria-labelledby="todoTitle">
      <div className="todo-head"><h2 id="todoTitle">미실행 항목</h2><span className="count-badge">{items.length}건</span></div>
      <p className="todo-section-description">항목별 실행 일정과 남은 금액을 확인해 주세요.</p>
      {items.map((item) => {
        const status = PENDING_STATUS[item.status];
        const button = pendingButton(item, today);
        return (
          <article key={item.lineId} className="todo-row" aria-label={`${item.label} ${status.label}`}>
            <div className="todo-main">
              <span className="todo-title"><b>{item.label}</b><i className={`status-chip ${status.tone}`}>{status.label}</i></span>
              <span className="todo-amt"><small>계획 배분액</small>{formatWon(item.amountKrw)}</span>
              {item.remainingKrw !== item.amountKrw && <small className="todo-remain">남은 금액 {formatWon(item.remainingKrw)}</small>}
              <small>{item.dueDate ? `${Number(item.dueDate.slice(5, 7))}월 ${Number(item.dueDate.slice(8, 10))}일 실행 예정` : '실행일 확인 중'}</small>
            </div>
            <button className={`button ${button.primary ? 'button--primary pd-primary' : 'pd-soft'} todo-btn`} onClick={() => onOpen(item)} type="button">{preview ? '계획 확인' : button.label}</button>
          </article>
        );
      })}
    </section>
  );
}

function HistorySection({ rows, isPending, refreshing, isError, onRetry, service, previewPlanRequest }: { rows: HistoryRow[]; isPending: boolean; refreshing: boolean; isError: boolean; onRetry: () => void; service: DashboardService; previewPlanRequest?: { planId: string; sequence: number } | null }) {
  return (
    <section className="pd-card history-card" aria-labelledby="historyTitle">
      <h2 id="historyTitle">월급 배분 기록</h2>
      {refreshing && rows.length > 0 && <small role="status">기록을 업데이트하고 있어요.</small>}
      {isPending ? <QuerySkeleton label="기록을 불러오는 중이에요…" variant="list" /> : isError ? <StatusMessage text="기록을 불러오지 못했어요." onRetry={onRetry} /> : rows.length ? (
        rows.map((row) => <HistoryItem key={row.planId + (previewPlanRequest?.planId === row.planId ? `-open-${previewPlanRequest.sequence}` : '')} row={row} service={service} initiallyOpen={previewPlanRequest?.planId === row.planId} />)
      ) : (
        <p className="cal-empty">첫 월급을 나누면 여기에 기록돼요.</p>
      )}
    </section>
  );
}

/** 이력 한 건. 펼칠 때 계획 상세(API-27)를 불러와 항목별 실행 결과를 보여준다. */
function HistoryItem({ row, service, initiallyOpen = false }: { row: HistoryRow; service: DashboardService; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const detail = useQuery({ queryKey: [...DASHBOARD_KEY, 'plan', row.planId], queryFn: ({ signal }) => service.getPlan(row.planId, signal), enabled: open, staleTime: 0, refetchOnMount: 'always' });
  const [year, month, day] = row.salaryDate.split('-').map(Number);
  const lines = detail.data?.latest ?? [];
  const mainLines = lines.filter((line) => line.category !== 'EXTRA_CASH');
  const extraLines = lines.filter((line) => line.category === 'EXTRA_CASH');

  return (
    <details className="history-item" data-history-status={row.status} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="history-icon" aria-hidden="true"><Coins size={18} /></span>
        <span className="history-name"><b>{month}월 {day}일 월급</b><small className="history-year">{year}년</small><small className="history-state-label">{HISTORY_STATUS[row.status]}</small></span>
        <span className="history-principal"><small>실제 실행액</small><strong>{formatWon(row.actualExecutedKrw)}</strong></span>
        <ChevronDown className="history-chevron" size={16} aria-hidden="true" />
      </summary>
      <div className="history-detail">
        {detail.isFetching && detail.data && <small role="status">실행 내역을 업데이트하고 있어요.</small>}
        {detail.isPending ? <QuerySkeleton label="실행 내역을 불러오는 중이에요…" variant="list" /> : detail.isError ? <StatusMessage text="실행 내역을 불러오지 못했어요." onRetry={() => detail.refetch()} /> : (
          <>
            <div className="history-overview">
              <div className="history-actual"><span>실제 실행 금액</span><strong>{formatWon(row.actualExecutedKrw)}</strong></div>
              <div><span>배분 원금</span><strong>{formatWon(row.principalKrw)}</strong></div>
              <div><span>미배분 급여</span><strong>{formatWon(detail.data.plan.unallocatedKrw)}</strong></div>
            </div>
            <h3 className="history-section-title">항목별 배분 내역</h3>
            {mainLines.map((line) => {
              const status = lineStatus(line, detail.data.executions);
              return (
                <div key={line.lineId} className="history-row">
                  <span className="history-line"><b>{LINE_LABEL[line.category]}</b>{line.targetLabel && <small>{line.targetLabel}</small>}</span>
                  <span className="history-val"><i className={`status-chip ${status.tone}`}>{status.label}</i><span className="history-planned-label">계획 배분액</span><b>{formatWon(line.amountKrw)}</b></span>
                  <HistoryLineDetails line={line} executions={detail.data.executions} />
                </div>
              );
            })}
            {extraLines.length > 0 && (
              <div className="history-extra">
                {extraLines.map((line) => (
                  <div key={line.lineId} className="history-row">
                    <span className="history-line"><b>{LINE_LABEL.EXTRA_CASH}</b><small>생활비와 따로 급여통장에 남겨 둔 돈</small></span>
                    <span className="history-val"><i className="status-chip">통장에 유지</i><b>{formatWon(line.amountKrw)}</b></span>
                  </div>
                ))}
              </div>
            )}
            {service === apiDashboardService && <Link className="history-plan-link" to={'/execution?planId='+encodeURIComponent(row.planId)}>계획 확인·승인·실행</Link>}
          </>
        )}
      </div>
    </details>
  );
}

/** 개별 실행 증빙의 금액을 그대로 표시한다. 누적액을 프론트에서 계산하지 않는다. */
function HistoryLineDetails({ line, executions }: { line: PlanLine; executions: ExecutionReceipt[] }) {
  const receipts = receiptsForLine(executions, line.lineId);
  const effects = line.effects.flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const e = value as Record<string, unknown>;
    if (typeof e.label !== 'string' || e.metric === 'POST_DEPOSIT_SCORE') return [];
    return [e];
  });
  if (line.timing === 'KEEP' && !effects.length) return null;
  return <div className="history-line-detail">
    {line.timing !== 'KEEP' && <>
      {receipts.map((receipt, index) => <div key={receipt.executionId} className="history-receipt" data-receipt-status={receipt.status}>
        <small className="history-receipt-status">{receipts.length > 1 ? `실행 ${index + 1} · ` : ''}{RECEIPT_STATUS[receipt.status].label}</small>
        <div className="history-receipt-outcome">
          <small className="history-receipt-actual">실제 실행 {formatWon(receipt.executedKrw)}</small>
          {index === receipts.length - 1 && <small className="history-receipt-remaining">미실행 잔여 {formatWon(receipt.remainingKrw)}</small>}
        </div>
        <span className="history-receipt-money"><small>요청 출금액</small><b>{formatWon(receipt.requestedKrw)}</b></span>
        <small className="history-receipt-time">조회 기준 · {formatKoreanDateTime(receipt.asOf)}</small>
        {receipt.reason && <small>{receipt.reason}</small>}
      </div>)}
      {!receipts.length && <small>실행 기록 없음</small>}
      <span className="history-receipt-money"><small>계획 총출금액</small><b>{formatWon(line.executionTotalKrw)}</b></span>
    </>}
    {effects.length > 0 && <details className="history-effects"><summary>금융 효과 확인</summary>{effects.map((effect, index) => <div className="history-effect-item" key={index}>
      <div className="history-effect-value">
        <span>{String(effect.label)}</span>
        <strong>{typeof effect.amountKrw === 'number' ? formatWon(effect.amountKrw) : '확인 필요'}</strong>
      </div>
      <div className="history-effect-basis">
        <small>{certaintyLabel(effect.certainty)} · {taxBasisLabel(effect.taxBasis)}</small>
        <small>{typeof effect.comparisonEndDate === 'string' ? '비교 기준일 ' + effect.comparisonEndDate : '비교일 미확인'}</small>
      </div>
      {typeof effect.evidenceSummary === 'string' && <div className="history-effect-evidence"><small>산정 근거 및 조건</small><p>{effect.evidenceSummary}</p></div>}
    </div>)}</details>}
  </div>;
}
