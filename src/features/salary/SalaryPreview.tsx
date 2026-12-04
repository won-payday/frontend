import { nextDemoPayday } from '../onboarding/demoSchedule';
import { daysBetween } from '../../utils/format';
import { demoMaturity } from '../onboarding/demoMaturity';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AppliedPlan } from '../execution/ExecutionFlow';
import { formatWon } from '../../utils/format';
import { Link, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PaydayShell } from '../../components/layout/PaydayShell';
import { Card } from '../../components/ui/Card';
import { defaultFixedLiving, salary, demoAutoTransfers } from '../allocation/demo';
import { SalaryJourney } from '../allocation/SalaryJourney';
import {
  SalaryArrival,
  useSalaryEvent,
  type SubscribeSalary,
} from './SalaryArrival';
import './preview.css';

// Only this development entry simulates a matched salary deposit.
const simulateDeposit: SubscribeSalary = (receive) => {
  const timer = window.setTimeout(
    () => receive({ id: 'salary-2026-11-25', salary }),
    4000,
  );
  return () => clearTimeout(timer);
};

// Display-ready calendar rows from the MVP's November demo ledger.
type DayDetail = { label: string; amount: string };
const dailyPurchases: DayDetail[] = [
  { label: '편의점', amount: '−0.7만' },
  { label: '동네식당', amount: '−1.3만' },
  { label: '생활용품점', amount: '−2.1만' },
  { label: '동네마트', amount: '−2.3만' },
  { label: '구내식당', amount: '−1.1만' },
];
function calendarDay(
  month: number,
  day: number,
  arrived: boolean,
  plan: AppliedPlan | null,
  nextPayday: string,
) {
  const rows: DayDetail[] = [];
  let total = '';
  if (month === 10 && day <= 23) {
    const purchase = dailyPurchases[(day - 1) % 5];
    rows.push(purchase);
    total = purchase.amount;
    if (day === 5) {
      rows.push({ label: '월세 · 김민서', amount: '−55만' });
      total = '−56.1만';
    }
    if (day === 20) {
      rows.push({ label: '도시가스 · 서울도시가스', amount: '−4.2만' });
      total = '−5.3만';
    }
  }
  if ((month === 9 || month === 10) && day === 25) {
    total = '+' + salary.amount / 10000 + '만';
    rows.push({
      label:
        salary.employer +
        (month === 10 && !arrived ? ' · 월급 예정' : ' · 월급 입금'),
      amount: total,
    });
  }
  const calendarDate = new Date(Date.UTC(2026, month, day)).toISOString().slice(0, 10);
  if (calendarDate === nextPayday) {
    total = '+' + salary.amount / 10000 + '만';
    rows.push({ label: salary.employer + ' · 월급 예정', amount: total });
  }
  if (calendarDate === demoMaturity.date) {
    total = '+' + demoMaturity.amount / 10000 + '만';
    rows.push({ label: demoMaturity.label, amount: total });
  }
  if (month === 11) {
    const scheduled: Record<number, DayDetail> = {
      5: { label: '월세 · 예정', amount: '−55만' },
      20: { label: '도시가스 · 예정', amount: '−4.2만' },
      23: { label: '우리카드 청구액 · 예정', amount: '−60만' },
    };
    if (scheduled[day]) {
      rows.push(scheduled[day]);
      total = scheduled[day].amount;
    }
  }
  if (month === 10 && day === 25)
    rows.push({ label: '우리카드 미납금 · 예정', amount: '−4만' });
  if (plan) {
    const date = new Date(Date.UTC(2026, month, day))
      .toISOString()
      .slice(0, 10);
    for (const item of plan.items.filter((i) => i.date === date)) {
      const amount = '−' + (item.amount / 10000).toLocaleString('ko-KR') + '만';
      rows.push({
        label:
          item.name +
          (plan.completed.includes(item.id) ? ' · 실행 완료' : ' · 예정'),
        amount,
      });
      if (!total) total = amount;
    }
    const transfer = demoAutoTransfers.find((item) => item.day === day);
    if (month === 10 && transfer) {
      const entry = {
        label: transfer.name + ' · 예정',
        amount: '−' + transfer.amount / 10000 + '만',
      };
      rows.push(entry);
      if (!total) total = entry.amount;
    }
  }
  return { rows, total };
}

function PreviewCalendar({
  nextPayday,
  arrived,
  plan,
}: {
  arrived: boolean;
  nextPayday: string;
  plan: AppliedPlan | null;
}) {
  const [month, setMonth] = useState(10);
  const [selected, setSelected] = useState<number>();
  const date = new Date(2026, month, 1);
  const today = arrived ? 25 : 24;
  const active = selected ?? (month === 10 ? today : 1);
  const details = calendarDay(month, active, arrived, plan, nextPayday).rows;
  function move(delta: number) {
    setSelected(undefined);
    setMonth(month + delta);
  }
  const days = new Date(2026, month + 1, 0).getDate();
  return (
    <section className="card cal-card">
      <h3>금융 캘린더</h3>
      <div className="calhead">
        <button
          className="cal-nav"
          aria-label="이전 달"
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <b>
          {date.getFullYear()}년 {date.getMonth() + 1}월
        </b>
        <button
          className="cal-nav"
          aria-label="다음 달"
          onClick={() => move(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="cal-legend">
        {['수입', '지출', '예정', '월급일', '오늘'].map((label, i) => (
          <span key={label}>
            <i className={'lg-' + ['in', 'out', 'plan', 'pay', 'today'][i]} />
            {label}
          </span>
        ))}
      </div>
      <div className="days">
        {[...'일월화수목금토'].map((day, i) => (
          <span
            className={'wk ' + (i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : '')}
            key={day}
          >
            {day}
          </span>
        ))}
        {Array.from({ length: date.getDay() }, (_, i) => (
          <span aria-hidden key={'before' + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1,
            weekday = (date.getDay() + i) % 7,
            payday = (day === 25 && month === 10) || new Date(Date.UTC(2026, month, day)).toISOString().slice(0, 10) === nextPayday;
          const groups = new Map<string, number>();
          for (const row of calendarDay(month, day, arrived, plan, nextPayday).rows) {
            const type =
              (row.amount.startsWith('+') ? 'in' : 'out') +
              (row.label.includes('예정') ? ' is-plan' : '');
            const won = Math.round(
              parseFloat(row.amount.slice(1).replaceAll(',', '')) * 10000,
            );
            groups.set(type, (groups.get(type) ?? 0) + won);
          }
          return (
            <button
              type="button"
              key={day}
              aria-pressed={day === active}
              aria-label={day + '일' + (payday ? ' 월급날' : '')}
              onClick={() => setSelected(day)}
              className={[
                'cal-day',
                month === 10 && day === today ? 'is-today' : '',
                month > 10 || (month === 10 && day > today) ? 'is-future' : '',
                payday ? 'is-payday' : '',
                weekday === 0 ? 'is-sun' : weekday === 6 ? 'is-sat' : '',
              ].join(' ')}
            >
              <span className="cal-num">{day}</span>
              {payday && <span className="cal-pay">월급날</span>}
              {Array.from(groups, ([type, won]) => (
                <em key={type} className={type}>
                  {type.startsWith('in') ? '+' : '−'}
                  {(won / 10000).toLocaleString('ko-KR', {
                    maximumFractionDigits: 4,
                  })}
                  만
                </em>
              ))}
            </button>
          );
        })}
        {Array.from(
          { length: (7 - ((date.getDay() + days) % 7)) % 7 },
          (_, i) => (
            <span aria-hidden key={'after' + i} />
          ),
        )}
      </div>
      <div className="cal-list" aria-live="polite">
        <div className="cal-list-head">
          <b>
            {date.getMonth() + 1}월 {active}일{' '}
            {'일월화수목금토'[new Date(2026, month, active).getDay()]}요일
          </b>
          {month === 10 && active === today && <small>오늘</small>}
        </div>
        {details.length ? (
          details.map((row) => (
            <div className="cal-tx" key={row.label}>
              <span>
                <b>
                  {row.label
                    .replace(' · 예정', '')
                    .replace(' · 월급 예정', ' 월급')}
                </b>
                {row.label.includes('예정') && <i className="tx-tag">예정</i>}
              </span>
              <strong className={row.amount.startsWith('+') ? 'in' : 'out'}>
                {row.amount}
              </strong>
            </div>
          ))
        ) : (
          <p className="cal-empty">거래 내역이 없어요.</p>
        )}
      </div>
    </section>
  );
}

function LivingAndPending({ plan }: { plan: AppliedPlan }) {
  const pending = plan.items.filter(
    (item) => !plan.completed.includes(item.id),
  );
  const total =
    (plan.lines.find((l) => l.id === 'living')?.amount ?? 0);
  const scheduled = plan.scheduledLiving ?? defaultFixedLiving,
    available = Math.max(0, total - scheduled);
  return (
    <>
      <section className="card living-card">
        <div className="living-head">
          <h3>이번 달 생활비</h3>
          <small>급여통장 · 4821</small>
        </div>
        <span className="living-label">남은 생활비</span>
        <strong className="living-amount">{formatWon(available)}</strong>
        <small>이번 달 생활비 {formatWon(total)} 중</small>
        <div className="living-track">
          <i
            style={{ width: Math.min(100, (scheduled / total) * 100) + '%' }}
          />
        </div>
        {[
          ['예정 지출', scheduled],
          ['남은 생활비', available],
          ['사용한 생활비', 0],
        ].map(([label, value]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <b>{formatWon(Number(value))}</b>
          </div>
        ))}
      </section>
      <section className="card">
        <div className="todo-head">
          <h3>미실행 항목</h3>
          <b className="count-badge">{pending.length}건</b>
        </div>
        {pending.length === 0 && <p>모든 항목을 실행했어요.</p>}
        {pending.map((item) => (
          <div key={item.id} className="todo-row">
            <div>
              <b>{item.name}</b>
              <span className="todo-amt">{formatWon(item.amount)}</span>
              <small>
                {item.account} · {item.date}
              </small>
            </div>
            <Link to="/execution" state={{ itemId: item.id }}>
              {plan.approved
                ? item.available
                  ? '이어서 실행'
                  : '일정 보기'
                : '계획 승인하기'}
            </Link>
          </div>
        ))}
        <Link to="/execution">실행 목록 보기</Link>
      </section>
    </>
  );
}
function History({ plan }: { plan: AppliedPlan }) {
  return (
    <section className="card history-card">
      <h3>월급 배분 기록</h3>
      <details className="history-item">
        <summary>
          <span className="history-icon" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="M8.5 9.5 10 15l2-4.5 2 4.5 1.5-5.5" />
            </svg>
          </span>
          <span className="history-name">
            <b>11월 25일 월급</b>
            <small>{plan.name}의 안을 확정했어요.</small>
          </span>
          <strong>{formatWon(plan.total)}</strong>
        </summary>
        <div className="history-detail">
          <div className="row">
            <span>실제 실행 금액</span>
            <b>
              {formatWon(
                plan.items.reduce(
                  (sum, item) =>
                    sum + (plan.completed.includes(item.id) ? item.amount : 0),
                  0,
                ),
              )}
            </b>
          </div>
          {plan.lines
            .filter((l) => l.amount > 0)
            .map((l) => (
              <div className="row" key={l.id}>
                <span>
                  <i className={'swatch slice-' + l.id} />
                  {l.label}
                </span>
                <span className="history-val">
                  <i
                    className={
                      'status-chip ' +
                      (plan.completed.includes(l.id)
                        ? 'is-done'
                        : plan.items.some((item) => item.id === l.id)
                          ? 'is-todo'
                          : '')
                    }
                  >
                    {plan.completed.includes(l.id)
                      ? '완료'
                      : plan.items.some((item) => item.id === l.id)
                        ? '미실행'
                        : l.id === 'living'
                          ? '통장에 유지'
                          : '자동 이체'}
                  </i>
                  <b>{formatWon(l.amount)}</b>
                </span>
              </div>
            ))}
        </div>
      </details>
    </section>
  );
}
export function SalaryDashboard({
  nextPayday = nextDemoPayday('2026-11-25'),
  event,
  plan,
}: {
  nextPayday?: string;
  event: ReturnType<typeof useSalaryEvent>;
  plan: AppliedPlan | null;
}) {
  const daysLeft = daysBetween('2026-11-25', nextPayday);
  return (
    <div className="salary-preview">
      {plan ? (
        <section className="salary-countdown">
          <small>다음 월급날까지</small>
          <h2>월급날까지 {daysLeft}일 남았어요</h2>
          <b>D-{daysLeft}</b>
        </section>
      ) : (
        <SalaryArrival event={event}>
          <section className="salary-countdown">
            <small>다음 월급날까지</small>
            <h2>내일은 월급날이에요!</h2>
            <b>D-1</b>
          </section>
        </SalaryArrival>
      )}
      {plan && <LivingAndPending plan={plan} />}
      <PreviewCalendar nextPayday={nextPayday} arrived={!!event} plan={plan} />
      {plan ? (
        <History plan={plan} />
      ) : (
        <Card>
          {[
            ['생활비 전망', '월급을 나누면 이번 달 생활비 전망을 보여드려요.'],
            ['미실행 항목', '아직 실행할 항목이 없어요.'],
            ['월급 배분 기록', '첫 월급을 나누면 여기에 기록돼요.'],
          ].map(([title, detail]) => (
            <section key={title} className="preview-summary">
              <h3>{title}</h3>
              <p>{detail}</p>
            </section>
          ))}
        </Card>
      )}
    </div>
  );
}
export default function SalaryPreview() {
  const event = useSalaryEvent(simulateDeposit);
  const [plan, setPlan] = useState<AppliedPlan | null>(null);
  return (
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route element={<PaydayShell />}>
          <Route
            path="/dashboard"
            element={<SalaryDashboard event={event} plan={plan} />}
          />
          <Route
            path="*"
            element={
              <SalaryJourney
                key={event?.id}
                event={event}
                preview
                previewPlan={plan}
                onPreviewSave={setPlan}
              />
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}
