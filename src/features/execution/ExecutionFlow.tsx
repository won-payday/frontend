import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { formatWon } from '../../utils/format';

export interface ExecutionItem {
  id: string;
  name: string;
  account: string;
  amount: number;
  date: string;
  available: boolean;
}
export interface AppliedPlan {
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
export function ExecutionFlow({
  plan,
  onChange,
  onDashboard,
}: {
  plan: AppliedPlan;
  onChange: (p: AppliedPlan) => void;
  onDashboard: () => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const selected = plan.items.find((i) => i.id === active);
  if (!plan.approved)
    return (
      <section className="payday-with-action">
        <h1>
          실행할 항목과 금액을
          <br />
          확인해 주세요
        </h1>
        <Card title="확정한 월급 계획">
          {formatWon(plan.total)} · {plan.name}
        </Card>
        <Card title="직접 실행할 금액">
          {plan.items.map((i) => (
            <p className="plan-detail-row" key={i.id}>
              {i.name}
              <b>{formatWon(i.amount)}</b>
            </p>
          ))}
          <small>자동납입·정기이체분은 제외했어요.</small>
        </Card>
        <div className="payday-action">
          <Button onClick={() => onChange({ ...plan, approved: true })}>
            확인하고 실행 화면 보기
          </Button>
        </div>
      </section>
    );
  if (selected) {
    const done = plan.completed.includes(selected.id);
    return (
      <section className="payday-with-action">
        <h1>
          {done
            ? '모의 실행을 완료했어요'
            : selected.available
              ? '이체 내용을 확인해 주세요'
              : '납부 일정을 확인해 주세요'}
        </h1>
        <Card title={selected.name}>
          <h2>{formatWon(selected.amount)}</h2>
          <p>{selected.account}</p>
          <p>{selected.date}</p>
        </Card>
        <div className="payday-action">
          <Button
            onClick={() => {
              if (!done && selected.available)
                onChange({
                  ...plan,
                  completed: [...plan.completed, selected.id],
                });
              else setActive(null);
            }}
          >
            {done || !selected.available ? '실행 목록으로' : '모의 실행하기'}
          </Button>
        </div>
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
    <section className="execution-overview">
      <Card title={plan.name + '의 응원'}>
        <img
          className="execution-art"
          src={
            '/payday/' +
            ({ 푸딩: 'pudding', 위비: 'wibee', 두지: 'dooji' }[plan.name] ??
              'wibee') +
            '.svg'
          }
          alt=""
        />
        <h1>세운 계획을 하나씩 실천해 봐요!</h1>
        <p>
          실행 완료 {plan.completed.length} / {plan.items.length}건
        </p>
        <progress value={plan.completed.length} max={plan.items.length || 1} />
      </Card>
      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <Card key={g.title} title={g.title + ' ' + g.items.length + '건'}>
            {g.items.map((i) => (
              <div key={i.id} className="plan-detail-row">
                <span>
                  {i.name}
                  <strong>{formatWon(i.amount)}</strong>
                  <small>
                    {i.account} · {i.date}
                  </small>
                </span>
                <Button variant="secondary" onClick={() => setActive(i.id)}>
                  {plan.completed.includes(i.id)
                    ? '결과 보기'
                    : i.available
                      ? '실행하기'
                      : '일정 보기'}
                </Button>
              </div>
            ))}
          </Card>
        ))}
      <Button variant="secondary" onClick={onDashboard}>
        대시보드 보기
      </Button>
    </section>
  );
}
