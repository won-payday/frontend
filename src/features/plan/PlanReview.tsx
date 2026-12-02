import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { formatWon } from '../../utils/format';

export interface PlanLine {
  id: string;
  label: string;
  amount: number;
  account: string;
  date: string;
}
export interface PlanView {
  name: string;
  lines: PlanLine[];
  total: number;
  benefit: string;
  cost: string;
}
export type PreviewResult =
  | { ok: true; plan: PlanView }
  | { ok: false; reason: string };
export function PlanReview({
  plan,
  onPreview,
  onApply,
  onReselect,
}: {
  plan: PlanView;
  onPreview: (lines: PlanLine[]) => PreviewResult;
  onApply: (plan: PlanView) => void;
  onReselect: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'compare'>('view');
  const [draft, setDraft] = useState(plan.lines);
  const [preview, setPreview] = useState<PlanView>();
  const [error, setError] = useState('');
  if (mode === 'edit')
    return (
      <section>
        <h1>이번 월급의 계획 수정</h1>
        <form
          className="plan-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            const result = onPreview(draft);
            if (!result.ok) {
              setError(result.reason);
              return;
            }
            setPreview(result.plan);
            setMode('compare');
          }}
        >
          {draft.map((line, i) => (
            <div className="card" key={line.id}>
              <label>
                {line.label} 금액(원)
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={line.amount}
                  onChange={(e) =>
                    setDraft(
                      draft.map((l, j) =>
                        j === i ? { ...l, amount: Number(e.target.value) } : l,
                      ),
                    )
                  }
                />
              </label>
              {line.id === 'extra' && (
                <label>
                  추가 상환일
                  <input
                    type="date"
                    required
                    value={line.date}
                    onChange={(e) =>
                      setDraft(
                        draft.map((l, j) =>
                          j === i ? { ...l, date: e.target.value } : l,
                        ),
                      )
                    }
                  />
                </label>
              )}
            </div>
          ))}
          {error && <p role="alert">{error}</p>}
          <Button type="submit">수정한 계획 보기</Button>
          <Button variant="secondary" onClick={() => setMode('view')}>
            취소
          </Button>
        </form>
      </section>
    );
  const current = mode === 'compare' && preview ? preview : plan;
  return (
    <section className="payday-with-action">
      <h1>
        {mode === 'compare'
          ? '수정한 계획을 확인해 주세요'
          : '이번 달 월급 계획을 확인해 주세요'}
      </h1>
      <div className="plan-owner">
        <img
          alt=""
          src={
            '/payday/' +
            ({ 푸딩: 'pudding', 위비: 'wibee', 두지: 'dooji' }[plan.name] ??
              'wibee') +
            '.svg'
          }
        />
        <div>
          <b>{plan.name}의 배분안</b>
          <small>{plan.benefit}</small>
        </div>
      </div>
      <Card title="이번에 나눌 월급">
        <strong className="plan-total">{formatWon(current.total)}</strong>
        <div className="plan-stack" aria-hidden="true">
          {current.lines.map((l) => (
            <i
              key={l.id}
              className={'slice-' + l.id}
              style={{ flexGrow: l.amount }}
            />
          ))}
        </div>
        <h3>배분 내역</h3>
        {current.lines.map((l, i) => (
          <div className="plan-detail-row" key={l.id}>
            <span>
              {l.label}
              <small>
                {l.account} · {l.date}
              </small>
            </span>
            <b>
              {mode === 'compare' && l.amount !== plan.lines[i].amount && (
                <small>{formatWon(plan.lines[i].amount)} → </small>
              )}
              {formatWon(l.amount)}
            </b>
          </div>
        ))}
      </Card>
      <Card title="이 안의 장단점">
        <p>{current.benefit}</p>
        <p>{current.cost}</p>
      </Card>
      <Button
        variant="secondary"
        onClick={() => {
          setDraft(current.lines);
          setError('');
          setMode('edit');
        }}
      >
        계획 수정하기
      </Button>
      <Button variant="secondary" onClick={onReselect}>
        다른 안 선택하기
      </Button>
      <div className="payday-action">
        <Button onClick={() => onApply(current)}>이 계획으로 확정하기</Button>
      </div>
    </section>
  );
}
