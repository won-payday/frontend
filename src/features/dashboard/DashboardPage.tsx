import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Coins } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DashboardService, HistoryRow, Home, PendingAction } from '../../api/dashboard';
import { formatWon, toKstDate } from '../../utils/format';
import { HISTORY_STATUS, LINE_LABEL, lineStatus, PENDING_STATUS, pendingButton } from './dashboardView';
import { FinancialCalendar } from './FinancialCalendar';
import { getDefaultDashboardService, resetDashboardDemo } from './mockDashboardService';
import { DdayCard, PaydayBanner, PaydayMini } from './PaydayTopCard';
import '../../styles/payday-intro.css';
import '../../styles/dashboard.css';

export const DASHBOARD_KEY = ['dashboard'] as const;

/** 신규 급여 배너가 없는 동안 이전 배분 기록과 무관하게 다시 조회한다. */
export const SALARY_POLL_MS = 4000;

// 시연 중 ?mock= 으로 데이터 출처(Mock 상태)를 바꾸면 이전 상태의 캐시가 30초 동안 남는다. 출처가 바뀌면 대시보드 캐시를 비운다.
const lastService = new WeakMap<object, DashboardService>();

function StatusMessage({ text, onRetry }: { text: string; onRetry?: () => void }) {
  if (!onRetry) return <p className="pd-status" role="status">{text}</p>;
  return (
    <div className="pd-status" role="alert">
      <p>{text}</p>
      <button className="button pd-soft" onClick={onRetry} type="button">다시 시도</button>
    </div>
  );
}

/** 대시보드 (#9 · 기획 F24~F27, API-13·24~27) */
export function DashboardPage({ service, salaryPollMs = SALARY_POLL_MS }: { service?: DashboardService; salaryPollMs?: number }) {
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
  const [closedSalaryId, setClosedSalaryId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; }, []);

  const home = useQuery({
    queryKey: [...DASHBOARD_KEY, 'home'],
    queryFn: ({ signal }) => dashboard.getDashboard(signal),
    // 월급이 들어오면(currentSalaryId) 배너로 바뀌어야 하므로, 그 전까지만 주기적으로 다시 조회한다.
    refetchInterval: (query) => (query.state.data && !query.state.data.currentSalaryId ? salaryPollMs : false),
  });
  // 배분 기록(hasPlan)과 관계없이 현재 급여 id가 있으면 그 급여 상태를 확인한다. 새 월급이 들어와도 배너가 뜨게 한다.
  const currentSalaryId = home.data?.currentSalaryId ?? null;
  const manualSalaryId = currentSalaryId ? null : home.data?.availableSalaryId ?? null;
  const salaryId = currentSalaryId ?? manualSalaryId;
  const salary = useQuery({ queryKey: [...DASHBOARD_KEY, 'salary', salaryId], queryFn: ({ signal }) => dashboard.getSalary(salaryId as string, signal), enabled: Boolean(salaryId) });
  const nextPayday = useQuery({ queryKey: [...DASHBOARD_KEY, 'next-payday'], queryFn: () => dashboard.getNextPaydayDate() });
  const history = useQuery({ queryKey: [...DASHBOARD_KEY, 'history'], queryFn: ({ signal }) => dashboard.getHistory(signal), enabled: Boolean(home.data?.hasPlan) });

  if (home.isPending) return <StatusMessage text="대시보드를 불러오는 중이에요…" />;
  if (home.isError) return <StatusMessage text="대시보드를 불러오지 못했어요." onRetry={() => home.refetch()} />;

  const today = toKstDate(home.data.asOf ?? new Date());
  // 현재 급여에 적용된 배분안이 없고(existingPlanId) 배분 가능한 상태(eligibility)일 때만 배너를 보여준다. 이전 배분 기록은 보지 않는다.
  const unsplitSalary = currentSalaryId && salary.data && !salary.data.existingPlanId && (salary.data.eligibility === 'ELIGIBLE' || salary.data.eligibility === 'UNCONFIRMED') ? salary.data : null;
  const manualSalary = manualSalaryId && salary.data?.salaryId === manualSalaryId && !salary.data.existingPlanId
    && salary.data.eligibility === 'ELIGIBLE' && (salary.data.selectableMaxKrw ?? 0) > 0 ? salary.data : null;
  const nextPaydayDate = nextPayday.data ?? null;
  const latest = history.data?.items[0] ?? null;
  const paydays = [unsplitSalary?.creditedDate, latest?.salaryDate, nextPaydayDate].filter((d): d is string => Boolean(d));
  const goSplit = () => navigate('/payday', { state: { salaryId: unsplitSalary?.salaryId } });

  function resetDemo() {
    // 실제 초기화(API)는 #35에서 연결한다. 지금은 화면에 담아 둔 대시보드 정보만 비우고 처음 화면으로 돌아간다.
    queryClient.removeQueries({ queryKey: DASHBOARD_KEY });
    resetDashboardDemo();
    navigate('/payday/intro');
  }

  return (
    <div className="payday-scope pd-dash">
      <div className="pd-top">
        {currentSalaryId && salary.isPending ? (
          <StatusMessage text="월급 정보를 확인하는 중이에요…" />
        ) : currentSalaryId && salary.isError ? (
          <StatusMessage text="월급 정보를 불러오지 못했어요." onRetry={() => salary.refetch()} />
        ) : unsplitSalary ? (
          closedSalaryId === unsplitSalary.salaryId ? <PaydayMini salary={unsplitSalary} onSplit={goSplit} /> : <PaydayBanner salary={unsplitSalary} today={today} onSplit={goSplit} onClose={() => setClosedSalaryId(unsplitSalary.salaryId)} />
        ) : (
          <DdayCard today={today} nextPaydayDate={nextPaydayDate} />
        )}
      </div>

      {manualSalaryId && (
        <section className="pd-card dash-list" aria-label="기존 월급 배분">
          {salary.isPending ? <StatusMessage text="기존 월급의 배분 가능액을 확인하고 있어요." /> : salary.isError ? (
            <StatusMessage text="기존 월급 정보를 불러오지 못했어요." onRetry={() => salary.refetch()} />
          ) : manualSalary ? (
            <>
              <div className="dash-row"><b>이미 받은 월급을 나눠볼까요?</b><p>{manualSalary.creditedDate} 입금 · 배분 가능액 {formatWon(manualSalary.selectableMaxKrw)}</p></div>
              <button className="button button--primary pd-primary" type="button" onClick={() => navigate('/payday', { state: { salaryId: manualSalary.salaryId } })}>기존 월급 배분하기</button>
            </>
          ) : <div className="dash-row"><p>현재 기존 월급의 배분 가능액을 확인할 수 없어요.</p></div>}
        </section>
      )}

      {home.data.hasPlan ? (
        <>
          <LivingCard home={home.data} planId={latest?.planId ?? null} service={dashboard} />
          <PendingSection items={home.data.pending} today={today} onOpen={(item) => navigate('/execution', { state: { planId: item.planId, lineId: item.lineId } })} />
          <FinancialCalendar key={today} today={today} asOf={home.data.asOf} paydays={paydays} service={dashboard} />
          <HistorySection rows={history.data?.items ?? []} isPending={history.isPending} isError={history.isError} onRetry={() => history.refetch()} service={dashboard} />
        </>
      ) : (
        <>
          <FinancialCalendar key={today} today={today} asOf={home.data.asOf} paydays={paydays} service={dashboard} />
          <section className="pd-card dash-list" aria-label="월급을 나누면 보이는 정보">
            <div className="dash-row"><b>생활비 전망</b><p>월급을 나누면 이번 달 생활비 전망을 보여드려요.</p></div>
            <div className="dash-row"><b>미실행 항목</b><p>아직 실행할 항목이 없어요.</p></div>
            <div className="dash-row"><b>월급 배분 기록</b><p>첫 월급을 나누면 여기에 기록돼요.</p></div>
          </section>
        </>
      )}

      {confirmReset ? (
        <div className="dash-reset-confirm" role="alertdialog" aria-labelledby="resetTitle">
          <b id="resetTitle">시연을 처음부터 다시 할까요?</b>
          <p>지금 보이는 대시보드 정보를 지우고 페이데이 소개 화면으로 돌아가요.</p>
          <div>
            <button className="button pd-soft" onClick={() => setConfirmReset(false)} type="button">취소</button>
            <button className="button button--primary pd-primary" onClick={resetDemo} type="button">초기화</button>
          </div>
        </div>
      ) : (
        <button className="button pd-soft dash-reset" onClick={() => setConfirmReset(true)} type="button">시연 초기화</button>
      )}
    </div>
  );
}

const BAR_COLORS = { reserved: '#9CA3AF', remaining: '#0083CA', spent: '#DDE1E6' };

/** 이번 달 생활비: 서버가 준 금액(예정 지출·남은 생활비·사용한 생활비)을 그대로 보여준다. */
function LivingCard({ home, planId, service }: { home: Home; planId: string | null; service: DashboardService }) {
  // '이번 달 생활비 ○○ 중'은 계획의 생활비 항목 금액(API-27)을 그대로 쓴다. 프론트에서 더하지 않는다.
  const plan = useQuery({ queryKey: [...DASHBOARD_KEY, 'plan', planId], queryFn: ({ signal }) => service.getPlan(planId as string, signal), enabled: Boolean(planId) });
  const living = plan.data?.latest.find((line) => line.category === 'LIVING');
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
      <div className="living-head"><h2 id="livingTitle">이번 달 생활비</h2>{living?.targetLabel && <small>{living.targetLabel.replace('우리 ', '')}</small>}</div>
      <span className="living-label">남은 생활비</span>
      <strong className="living-amount">{formatWon(home.remainingLivingKrw)}</strong>
      {living && <span className="living-sub">이번 달 생활비 {formatWon(living.amountKrw)} 중</span>}
      {!hasUnknown ? (
        <div className="living-bar" aria-hidden="true">
          {parts.map((part) => (part.value ? <i key={part.key} style={{ flexGrow: part.value, background: part.color }} /> : null))}
        </div>
      ) : (
        <p className="living-note">일부 금액을 확인하고 있어요. 확인되면 막대로 보여드려요.</p>
      )}
      <div className="living-legend">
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

function PendingSection({ items, today, onOpen }: { items: PendingAction[]; today: string; onOpen: (item: PendingAction) => void }) {
  if (!items.length) {
    return (
      <section className="pd-card dash-done">
        <CheckCircle2 aria-hidden="true" className="dash-check" size={28} />
        <div><b>미실행 항목 0건</b><p>모든 항목을 실행했어요.</p></div>
      </section>
    );
  }
  return (
    <section className="pd-card todo-card" aria-labelledby="todoTitle">
      <div className="todo-head"><h2 id="todoTitle">미실행 항목</h2><span className="count-badge">{items.length}건</span></div>
      {items.map((item) => {
        const status = PENDING_STATUS[item.status];
        const button = pendingButton(item, today);
        return (
          <article key={item.lineId} className="todo-row" aria-label={`${item.label} ${status.label}`}>
            <div className="todo-main">
              <span className="todo-title"><b>{item.label}</b><i className={`status-chip ${status.tone}`}>{status.label}</i></span>
              <span className="todo-amt">{formatWon(item.amountKrw)}</span>
              {item.remainingKrw !== item.amountKrw && <small className="todo-remain">남은 금액 {formatWon(item.remainingKrw)}</small>}
              <small>{item.dueDate ? `${Number(item.dueDate.slice(5, 7))}월 ${Number(item.dueDate.slice(8, 10))}일 실행 예정` : '실행일 확인 중'}</small>
            </div>
            <button className={`button ${button.primary ? 'button--primary pd-primary' : 'pd-soft'} todo-btn`} onClick={() => onOpen(item)} type="button">{button.label}</button>
          </article>
        );
      })}
    </section>
  );
}

function HistorySection({ rows, isPending, isError, onRetry, service }: { rows: HistoryRow[]; isPending: boolean; isError: boolean; onRetry: () => void; service: DashboardService }) {
  return (
    <section className="pd-card history-card" aria-labelledby="historyTitle">
      <h2 id="historyTitle">월급 배분 기록</h2>
      {isPending ? <StatusMessage text="기록을 불러오는 중이에요…" /> : isError ? <StatusMessage text="기록을 불러오지 못했어요." onRetry={onRetry} /> : rows.length ? (
        rows.map((row) => <HistoryItem key={row.planId} row={row} service={service} />)
      ) : (
        <p className="cal-empty">첫 월급을 나누면 여기에 기록돼요.</p>
      )}
    </section>
  );
}

/** 이력 한 건. 펼칠 때 계획 상세(API-27)를 불러와 항목별 실행 결과를 보여준다. */
function HistoryItem({ row, service }: { row: HistoryRow; service: DashboardService }) {
  const [open, setOpen] = useState(false);
  const detail = useQuery({ queryKey: [...DASHBOARD_KEY, 'plan', row.planId], queryFn: ({ signal }) => service.getPlan(row.planId, signal), enabled: open });
  const [, month, day] = row.salaryDate.split('-').map(Number);
  const lines = detail.data?.latest ?? [];
  const mainLines = lines.filter((line) => line.category !== 'EXTRA_CASH');
  const extraLines = lines.filter((line) => line.category === 'EXTRA_CASH');

  return (
    <details className="history-item" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="history-icon" aria-hidden="true"><Coins size={18} /></span>
        <span className="history-name"><b>{month}월 {day}일 월급</b><small>{HISTORY_STATUS[row.status]}</small></span>
        <strong>{formatWon(row.principalKrw)}</strong>
      </summary>
      <div className="history-detail">
        {detail.isPending ? <StatusMessage text="실행 내역을 불러오는 중이에요…" /> : detail.isError ? <StatusMessage text="실행 내역을 불러오지 못했어요." onRetry={() => detail.refetch()} /> : (
          <>
            {mainLines.map((line) => {
              const status = lineStatus(line, detail.data.executions);
              return (
                <div key={line.lineId} className="history-row">
                  <span className="history-line"><b>{LINE_LABEL[line.category]}</b>{line.targetLabel && <small>{line.targetLabel}</small>}</span>
                  <span className="history-val"><i className={`status-chip ${status.tone}`}>{status.label}</i><b>{formatWon(line.amountKrw)}</b></span>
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
            <p className="history-total">실제 실행 금액 {formatWon(row.actualExecutedKrw)}</p>
          </>
        )}
      </div>
    </details>
  );
}
