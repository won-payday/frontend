import { QuerySkeleton } from '../../components/ui/Skeleton';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { CalendarEntry, DashboardService } from '../../api/dashboard';
import { formatDayLabel, formatDirectedWon } from '../../utils/format';
import './calendar-layout.css';

export const CALENDAR_KEY = ['dashboard', 'calendar'] as const;

export function calendarQueryOptions(service: DashboardService, month: string, asOf: string | null) {
  return { queryKey: [...CALENDAR_KEY, month, asOf], queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const calendar = await service.getCalendar(month, signal);
    if (calendar.month !== month) throw new Error('캘린더 조회 월이 일치하지 않아요.');
    return calendar;
  }, refetchOnMount: 'always' as const, staleTime: 0 };
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n: number) => String(n).padStart(2, '0');
// 서버 state 그대로 실제(POSTED)·예정(SCHEDULED)·추정(ESTIMATED)을 구분해 보여준다. 추정을 예정으로 묶지 않는다.
const STATE_TAG: Record<CalendarEntry['state'], { tag: string | null; cls: string }> = {
  POSTED: { tag: null, cls: '' },
  SCHEDULED: { tag: '예정', cls: ' is-plan' },
  ESTIMATED: { tag: '추정', cls: ' is-estimate' },
};
// 현재 API-25에는 이벤트 종류 필드가 없다. 백엔드가 고정하여 반환하는 급여 라벨만 사용한다.
// 임의의 '급여' 포함 문자열이나 모든 수입을 급여로 분류하지 않는다.
const isSalaryEntry = (entry: CalendarEntry) => entry.direction === 'IN' &&
  ((entry.state === 'POSTED' && entry.label === '급여 입금') ||
   (entry.state === 'ESTIMATED' && entry.label === '급여 입금 예정'));

const STATE_ORDER: Record<CalendarEntry['state'], number> = { POSTED: 0, SCHEDULED: 1, ESTIMATED: 2 };

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

// 칸에 보여줄 줄: 서버가 준 같은 날 항목을 수입/지출 · 실제/예정/추정으로 묶어 표시만 한다.
// 금액은 화면에서 더하지 않는다. 한 건이면 그 금액, 여러 건이면 건수만 보여주고 금액은 아래 날짜별 내역에서 확인한다.
// (서버가 날짜별 합계를 주면 그 값을 쓴다. 백엔드 확인 필요)
function dayLines(entries: CalendarEntry[]) {
  const groups = [
    { key: 'in', direction: 'IN', state: 'POSTED', label: '수입' },
    { key: 'in-plan', direction: 'IN', state: 'SCHEDULED', label: '예정 수입' },
    { key: 'in-est', direction: 'IN', state: 'ESTIMATED', label: '추정 수입' },
    { key: 'out', direction: 'OUT', state: 'POSTED', label: '지출' },
    { key: 'out-plan', direction: 'OUT', state: 'SCHEDULED', label: '예정 지출' },
    { key: 'out-est', direction: 'OUT', state: 'ESTIMATED', label: '추정 지출' },
  ] as const;
  return groups.flatMap((g) => {
    const items = entries.filter((e) => e.direction === g.direction && e.state === g.state);
    if (!items.length) return [];
    if (items.length > 1) return [{ ...g, text: `${items.length}건`, spoken: `${items.length}건` }];
    const amount = items[0].amountKrw;
    // 미확인 금액은 0원으로 보이지 않게 '확인 중'으로 표시한다.
    const formatted = formatDirectedWon(amount, g.direction, true);
    if (formatted === '금액 확인 중') return [{ ...g, text: '확인 중', spoken: formatted }];
    return [{ ...g, text: formatted, spoken: formatted.slice(1) }];
  });
}

/** asOf(서버 기준 시각)가 바뀌면 캘린더도 새로 조회한다. 예: 월급이 들어와 예정 → 실제로 바뀐 경우 */
export function FinancialCalendar({ today, asOf, paydays, service, groupEstimates = false }: { groupEstimates?: boolean; today: string; asOf: string | null; paydays: string[]; service: DashboardService }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const { data, isPending, isFetching, isError, refetch } = useQuery(calendarQueryOptions(service, month, asOf));

  const [y, m] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const trailing = (7 - ((firstWeekday + lastDay) % 7)) % 7;
  const originalDays = data?.days ?? [];
  const salaryDays = new Set(originalDays.filter(day => day.entries.some(isSalaryEntry)).map(day => day.date));
  const byDate = new Map(originalDays.map((d) => [d.date, groupEstimates ? d.entries.map(entry => entry.state === 'ESTIMATED' ? { ...entry, state: 'SCHEDULED' as const } : entry) : d.entries]));

  function moveMonth(delta: number) {
    const next = shiftMonth(month, delta);
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  }

  const selectedEntries = [...(byDate.get(selected) ?? [])].sort(
    (a, b) => Number(b.direction === 'IN') - Number(a.direction === 'IN') || STATE_ORDER[a.state] - STATE_ORDER[b.state],
  );

  return (
    <section className="pd-card cal-card cal-refined" aria-labelledby="calendarTitle">
      <div className="cal-section-head"><h2 id="calendarTitle">금융 캘린더</h2><button className="cal-today-reset" type="button" aria-disabled={month === today.slice(0, 7) && selected === today} onClick={() => { if (month === today.slice(0, 7) && selected === today) return; setMonth(today.slice(0, 7)); setSelected(today); }}>오늘</button></div>
      <div className="cal-month-panel">
      <div className="calhead">
        <button className="cal-nav" onClick={() => moveMonth(-1)} aria-label="이전 달" type="button"><ChevronLeft aria-hidden="true" size={18} /></button>
        <b>{y}년 {m}월</b>
        <button className="cal-nav" onClick={() => moveMonth(1)} aria-label="다음 달" type="button"><ChevronRight aria-hidden="true" size={18} /></button>
      </div>
      <div className="cal-legend" aria-hidden="true">
        <span><i className="lg-in" />수입</span><span><i className="lg-out" />지출</span><span><i className="lg-plan" />예정</span>{!groupEstimates && <span><i className="lg-est" />추정</span>}<span><i className="lg-pay" />월급일</span><span><i className="lg-today" />오늘</span>
      </div>

      {isError ? (
        <div className="cal-status" role="alert">
          <p>캘린더를 불러오지 못했어요.</p>
          <button className="button pd-soft" onClick={() => refetch()} type="button">다시 시도</button>
        </div>
      ) : (
        <div className="days" aria-busy={isPending || isFetching}>
          {WEEKDAYS.map((w, i) => <span key={w} className={`wk${i === 0 ? ' is-sun' : i === 6 ? ' is-sat' : ''}`} aria-hidden="true">{w}</span>)}
          {Array.from({ length: firstWeekday }, (_, i) => <span key={`lead-${i}`} aria-hidden="true" />)}
          {Array.from({ length: lastDay }, (_, i) => {
            const d = i + 1;
            const date = `${month}-${pad(d)}`;
            const wd = (firstWeekday + i) % 7;
            const lines = dayLines(byDate.get(date) ?? []);
            const isPayday = paydays.includes(date) || salaryDays.has(date);
            const words = [formatDayLabel(date), ...lines.map((l) => `${l.label} ${l.spoken}`)];
            if (date === today) words.push('오늘');
            if (isPayday) words.push('월급일');
            const cls = ['cal-day', date === today && 'is-today', date > today && 'is-future', isPayday && 'is-payday', wd === 0 && 'is-sun', wd === 6 && 'is-sat'].filter(Boolean).join(' ');
            return (
              <button key={date} className={cls} aria-pressed={date === selected} aria-label={words.join(', ')} onClick={() => setSelected(date)} type="button">
                <span className="cal-num">{d}</span>
                {isPayday && <span className="cal-pay" aria-hidden="true">월급날</span>}
                {lines.map((l) => <em key={l.key} className={`${l.direction === 'IN' ? 'in' : 'out'}${STATE_TAG[l.state].cls}`} aria-hidden="true">{l.text}</em>)}
              </button>
            );
          })}
          {Array.from({ length: trailing }, (_, i) => <span key={`trail-${i}`} aria-hidden="true" />)}
        </div>
      )}

      </div>
      <div className="cal-list" aria-live="polite">
        <div className="cal-list-head"><div className="cal-list-date"><b>{formatDayLabel(selected)}</b></div>{selected === today && <small>오늘</small>}{!isPending && !isError && <span className="cal-entry-count">{selectedEntries.length}건</span>}</div>
        {isPending ? (
          <QuerySkeleton label="거래 내역을 불러오는 중이에요." />
        ) : isError ? null : selectedEntries.length ? (
          selectedEntries.map((e) => (
            <div key={e.entryId} className="cal-tx">
              <span><b>{e.label}</b><span className="cal-tx-meta"><span className="cal-direction-label">{e.direction === 'IN' ? '수입' : '지출'}</span>{STATE_TAG[e.state].tag && <i className={`tx-tag${STATE_TAG[e.state].cls}`}>{STATE_TAG[e.state].tag}</i>}{e.certainty === 'UNKNOWN' && <i className="tx-tag">확인 필요</i>}{e.certainty === 'CONDITIONAL' && <i className="tx-tag">조건부</i>}</span></span>
              <strong className={e.direction === 'IN' ? 'in' : 'out'}>{formatDirectedWon(e.amountKrw, e.direction)}</strong>
            </div>
          ))
        ) : (
          <p className="cal-empty">거래 내역이 없어요.</p>
        )}
      </div>
    </section>
  );
}
