import { PaydayActions } from '../../components/layout/PaydayActions';
import { TransferSchedule } from '../../components/payday/TransferSchedule';
import { mockResponse } from '../allocation/mockResponse';
import { useEffect, useRef, useState } from 'react';
import {
  Info,
  ArrowDown,
  CalendarDays,
  Check,
  Clock,
  Landmark,
  PiggyBank,
  TrendingUp,
} from 'lucide-react';
import { changePaydayScreen } from '../allocation/transition';
import { useLocation } from 'react-router-dom';
import { demoAutoTransfers } from '../allocation/demo';
import { usePaydayLabel } from '../../components/layout/usePaydayLabel';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { formatKoreanDate, formatWon } from '../../utils/format';

export interface ExecutionItem {
  id: string;
  name: string;
  account: string;
  amount: number;
  date: string;
  available: boolean;
}
export interface AppliedPlan {
  scheduledLiving?: number;
  name: string;
  total: number;
  lines: readonly {
    id: string;
    label: string;
    amount: number;
    account: string;
    date: string;
  }[];
  items: ExecutionItem[];
  approved: boolean;
  completed: string[];
}
function ScheduledSummary({ item }: { item: ExecutionItem }) {
  return (
    <dl className="txn-scheduled">
      <dt>예정 금액</dt>
      <dd className="txn-scheduled-amount">{formatWon(item.amount)}</dd>
      <dt className="visually-hidden">예정일</dt>
      <dd className="txn-scheduled-date">
        <CalendarDays size={16} aria-hidden="true" />
        <time dateTime={item.date}>{formatKoreanDate(item.date)}</time>
      </dd>
    </dl>
  );
}

function ExecutionSuccess({ amount }: { amount: number }) {
  return (
    <div className="txn-done">
      <span>
        <Check aria-hidden="true" />
      </span>
      <h1>실행 완료했습니다.</h1>
      <strong>{formatWon(amount)}</strong>
    </div>
  );
}

export function ExecutionFlow({
  plan,
  onChange,
  onDashboard,
}: {
  plan: AppliedPlan;
  onChange: (p: AppliedPlan) => void;
  onDashboard: () => void;
}) {
  const location = useLocation();
  const [active, setActive] = useState<string | null>(
    location.state?.itemId ?? location.state?.lineId ?? null,
  );
  const pendingDetail = useRef<AbortController | null>(null);
  const [fetchingItem, setFetchingItem] = useState<string | null>(null);
  useEffect(() => () => pendingDetail.current?.abort(), []);
  async function openItem(id: string) {
    if (pendingDetail.current) return;
    const controller = new AbortController();
    pendingDetail.current = controller;
    setFetchingItem(id);
    try {
      await mockResponse(id, 450, controller.signal);
      if (!controller.signal.aborted) setActive(id);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      pendingDetail.current = null;
      if (!controller.signal.aborted) setFetchingItem(null);
    }
  }
  const selected = plan.items.find((i) => i.id === active);
  const done = !!selected && plan.completed.includes(selected.id);
  const label = !plan.approved
    ? '계획 승인'
    : selected
      ? done
        ? '이체 결과'
        : selected.available
          ? '이체 확인'
          : '납부 일정'
      : '계좌별 실행';
  usePaydayLabel(label);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [label, active]);
  const person =
    { 푸딩: 'pudding', 위비: 'wibee', 두지: 'dooji' }[plan.name] ?? 'wibee';
  if (!plan.approved)
    return (
      <section className="txn-screen approval payday-with-action">
        <h1>
          실행할 항목과 금액을
          <br />
          확인해 주세요
        </h1>
        <Card title="직접 실행할 계획">
          {plan.items.map((i) => (
            <div key={i.id} className="plan-detail-row">
              <span>
                {i.name}
                <small>
                  {i.account} · {i.date}
                </small>
              </span>
              <b>{formatWon(i.amount)}</b>
            </div>
          ))}
        </Card>
        <aside
          className="auto-transfer-note"
          aria-label="자동납입·정기이체 유의사항"
        >
          <strong>
            <Info size={17} /> 유의사항
          </strong>
          <p>
            자동납입·정기이체분은 제외했어요.
            <br />
            추가 금액만 직접 실행해 주세요.
          </p>
          <TransferSchedule rows={demoAutoTransfers} />
        </aside>
        <PaydayActions>
          <Button variant="secondary" onClick={onDashboard}>
            나중에 하기
          </Button>
          <Button onClick={() => onChange({ ...plan, approved: true })}>
            바로 실행하기
          </Button>
        </PaydayActions>
      </section>
    );
  if (selected) {
    const later = !selected.available;
    return (
      <section className={'txn-screen payday-with-action' + (later && !done ? ' is-scheduled' : '')}>
        {done ? (
          <ExecutionSuccess amount={selected.amount} />
        ) : (
          <>
            {later ? (
              <h1>{selected.name} 납부 일정</h1>
            ) : (
              <h1>
                {selected.name} 내용을
                <br />
                확인해 주세요
              </h1>
            )}
            <div className="txn-card">
              {later ? (
                <ScheduledSummary item={selected} />
              ) : (
                <>
                  <div className="txn-account">
                    <Landmark />
                    <span>
                      <small>출금 계좌</small>
                      <b>
                        {plan.lines.find((l) => l.id === 'living')?.account}
                      </b>
                    </span>
                  </div>
                  <ArrowDown size={18} />
                  <div className="txn-account">
                    <Landmark />
                    <span>
                      <small>대상 계좌</small>
                      <b>{selected.account}</b>
                    </span>
                  </div>
                  <div className="txn-foot">
                    거래 금액<strong>{formatWon(selected.amount)}</strong>
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {!done && <h2>거래 상세정보</h2>}
        <dl className={done ? 'txn-rows txn-receipt' : 'txn-rows'}>
          {[
            ['거래 종류', selected.name],
            ...(done
              ? [
                  [
                    '출금 계좌',
                    plan.lines.find((l) => l.id === 'living')?.account,
                  ],
                  ['거래 금액', formatWon(selected.amount)],
                ]
              : []),
            ['대상 계좌', selected.account],
            ...(later ? [] : [[done ? '처리일' : '실행일', selected.date]]),
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {done && selected.id === 'invest' && (
          <p className="txn-note">
            증권계좌에 원화 예수금으로 입금했어요. 투자상품 매수는 별도로
            진행해요.
          </p>
        )}
        <PaydayActions>
          <Button variant="secondary" onClick={onDashboard}>
            대시보드 보기
          </Button>
          <Button
            onClick={() => {
              if (!done && !later)
                onChange({
                  ...plan,
                  completed: [...plan.completed, selected.id],
                });
              else changePaydayScreen(() => setActive(null));
            }}
          >
            {done || later ? '실행 목록으로' : '바로 실행하기'}
          </Button>
        </PaydayActions>
      </section>
    );
  }
  const groups = [
    {
      title: '지금 실행할 항목',
      items: plan.items.filter(
        (i) => i.available && !plan.completed.includes(i.id),
      ),
    },
    {
      title: '실행 예정 항목',
      items: plan.items.filter(
        (i) => !i.available && !plan.completed.includes(i.id),
      ),
    },
    {
      title: '실행 완료',
      items: plan.items.filter((i) => plan.completed.includes(i.id)),
    },
  ];
  return (
    <section className={'execution-overview payday-with-action tone-' + person}>
      <p className="app-loading-sr" role="status" aria-live="polite">
        {fetchingItem ? '실행 항목 상세 정보를 불러오는 중입니다.' : ''}
      </p>
      <div className="exec-cheer">
        <div className="exec-cheer-top">
          <div>
            <small>{plan.name}의 응원</small>
            <h1>
              {
                {
                  pudding: '차근차근 하나씩 실행해 봐요.',
                  wibee: '세운 계획을 하나씩 실천해 봐요!',
                  dooji: '미래를 위한 첫걸음을 시작해요!',
                }[person]
              }
            </h1>
          </div>
          <img src={'/payday/' + person + '.svg'} alt={plan.name} />
        </div>
        <div className="exec-progress">
          <small>이번 달 실행 현황</small>
          <p>
            실행 완료 <b>{plan.completed.length}</b> / {plan.items.length}건
          </p>
          <progress
            aria-label="실행 완료 비율"
            value={plan.completed.length}
            max={plan.items.length || 1}
          />
          <small>
            지금 실행할 항목 {groups[0].items.length}건 · 실행 예정 항목{' '}
            {groups[1].items.length}건
          </small>
        </div>
      </div>
      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <section className="exec-group" key={g.title}>
            <h2>
              {g.title} <em>{g.items.length}건</em>
            </h2>
            {g === groups[1] && (
              <small>
                <Clock size={14} /> 예약된 거래가 아니에요. 예정일에 직접 실행해
                주세요.
              </small>
            )}
            {g.items.map((i) => (
              <div className="plan-detail-row" key={i.id}>
                <i>
                  {i.id === 'invest' ? (
                    <TrendingUp />
                  ) : i.id === 'saving' ? (
                    <PiggyBank />
                  ) : (
                    <Landmark />
                  )}
                </i>
                <span>
                  {i.name}
                  <strong>{formatWon(i.amount)}</strong>
                  <small>{i.account}</small>
                  <small>
                    {i.date} ·{' '}
                    {plan.completed.includes(i.id)
                      ? '실행 완료'
                      : i.available
                        ? '실행 가능'
                        : '실행 예정'}
                  </small>
                </span>
                <Button
                  variant="secondary"
                  disabled={fetchingItem !== null}
                  aria-busy={fetchingItem === i.id}
                  onClick={() => openItem(i.id)}
                >
                  {fetchingItem === i.id
                    ? '불러오는 중…'
                    : plan.completed.includes(i.id)
                      ? '결과 보기'
                      : i.available
                        ? '실행하기'
                        : '일정 보기'}
                </Button>
              </div>
            ))}
          </section>
        ))}
      <PaydayActions>
        <Button onClick={onDashboard}>대시보드 보기</Button>
      </PaydayActions>
    </section>
  );
}
