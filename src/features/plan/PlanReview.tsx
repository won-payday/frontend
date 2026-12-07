import { PaydayActions } from '../../components/layout/PaydayActions';
import { RequestIndicator } from '../../components/ui/RequestIndicator';
import { changePaydayScreen } from '../allocation/transition';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { AmountInput } from '../../components/ui/AmountInput';
import { PlanBar } from './PlanBar';
import { usePaydayLabel } from '../../components/layout/usePaydayLabel';
import { Card } from '../../components/ui/Card';
import { formatWon } from '../../utils/format';
import { CircleCheck, Info } from 'lucide-react';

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
  onPreview: (lines: PlanLine[], signal: AbortSignal) => Promise<PreviewResult>;
  onApply: (plan: PlanView) => void;
  onReselect: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'compare'>('view');
  const [draft, setDraft] = useState(plan.lines);
  const [amountText, setAmountText] = useState(
    plan.lines.map((l) => String(l.amount)),
  );
  const [preview, setPreview] = useState<PlanView>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  usePaydayLabel(
    mode === 'edit'
      ? '계획 수정'
      : mode === 'compare'
        ? '수정안 비교'
        : '선택한 월급 계획',
  );
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mode]);
  function cancelEdit() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setMode('view');
  }
  const difference =
    plan.total - amountText.reduce((sum, value) => sum + Number(value), 0);
  const complete = amountText.every((value) => value !== '');
  if (mode === 'edit')
    return (
      <section className="plan-editor payday-with-action">
        {pending && <RequestIndicator onCancel={cancelEdit} />}
        <small>이번 월급에만 적용</small>
        <h1>{formatWon(plan.total)}</h1>
        <form
          className="plan-edit-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (amountText.some((value) => value === '')) {
              setError('각 항목의 금액을 입력해 주세요.');
              return;
            }
            if (request.current) return;
            const controller = new AbortController();
            request.current = controller;
            setPending(true);
            try {
              const result = await onPreview(
                draft.map((line, i) => ({
                  ...line,
                  amount: Number(amountText[i]),
                })),
                controller.signal,
              );
              if (controller.signal.aborted) return;
              if (!result.ok) {
                setError(result.reason);
                return;
              }
              setPreview(result.plan);
              setMode('compare');
            } catch {
              if (!controller.signal.aborted)
                setError('수정안을 불러오지 못했어요. 다시 시도해 주세요.');
            } finally {
              if (request.current === controller) request.current = null;
              if (!controller.signal.aborted) setPending(false);
            }
          }}
        >
          <Card title="금액과 일정을 바꿔 보세요">
            {draft.map((line, i) => (
              <div className="edit-field" key={line.id}>
                <AmountInput
                  label={line.label}
                  value={amountText[i]}
                  onChange={(value) => {
                    setError('');
                    setAmountText((prev) =>
                      prev.map((t, j) => (j === i ? value : t)),
                    );
                  }}
                />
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
          </Card>
          <PaydayActions
            notice={
              <>
                <p role="status" className="plan-balance">
                  {!complete
                    ? '빈 칸에 금액을 입력해 주세요.'
                    : difference === 0
                      ? '월급 금액과 맞아요.'
                      : difference > 0
                        ? formatWon(difference) + '을 더 나눠 주세요.'
                        : formatWon(-difference) + '을 줄여 주세요.'}
                </p>
                {error && <p role="alert">{error}</p>}
              </>
            }
          >
            <Button variant="secondary" onClick={cancelEdit}>
              취소
            </Button>
            <Button
              type="submit"
              disabled={pending || !complete || difference !== 0}
            >
              수정한 계획 보기
            </Button>
          </PaydayActions>
        </form>
      </section>
    );
  const person = {
    푸딩: ['pudding', '안전'],
    위비: ['wibee', '효율'],
    두지: ['dooji', '성장'],
  }[plan.name] ?? ['wibee', '효율'];
  function edit(lines: PlanLine[]) {
    setDraft(lines);
    setAmountText(lines.map((l) => String(l.amount)));
    setError('');
    changePaydayScreen(() => setMode('edit'));
  }
  if (mode === 'compare' && preview) {
    const changed = preview.lines.filter(
      (l, i) =>
        l.amount !== plan.lines[i].amount || l.date !== plan.lines[i].date,
    );
    return (
      <section className="plan-compare payday-with-action">
        <small>선택한 원안과 비교</small>
        <h1>어떻게 달라질까요?</h1>
        <Card title="금액 비교">
          <b>{plan.name}의 원안</b>
          <PlanBar lines={plan.lines} />
          <b>내 수정안</b>
          <PlanBar lines={preview.lines} />
          {preview.lines.map((l, i) => (
            <div key={l.id} className="plan-detail-row">
              <span>{l.label}</span>
              <b>
                {formatWon(plan.lines[i].amount)} → {formatWon(l.amount)}
              </b>
            </div>
          ))}
        </Card>
        <Card title="달라진 점">
          {changed.length
            ? changed.map((l) => (
                <p key={l.id}>
                  {l.label} · {formatWon(l.amount)} · {l.date}
                </p>
              ))
            : '금액과 실행일이 같아요.'}
        </Card>
        <p className="plan-benefit">＋ {preview.benefit}</p>
        <p className="plan-cost">△ {preview.cost}</p>
        <button className="plan-link" onClick={() => setMode('view')}>
          원안으로 돌아가기
        </button>
        <button className="plan-link" onClick={onReselect}>
          다른 안 선택하기
        </button>
        <PaydayActions>
          <Button variant="secondary" onClick={() => edit(preview.lines)}>
            다시 수정하기
          </Button>
          <Button onClick={() => onApply(preview)}>이 계획으로 확정하기</Button>
        </PaydayActions>
      </section>
    );
  }
  return (
    <section className={'proposal payday-with-action tone-' + person[0]}>
      <h1>
        이번 달 월급 계획을
        <br />
        확인해 주세요
      </h1>
      <div className="plan-owner">
        <img alt="" src={'/payday/' + person[0] + '.svg'} />
        <div>
          <b>
            {plan.name}의 안 · {person[1]}
          </b>
          <small>{plan.benefit}</small>
        </div>
      </div>
      <section className="plan-split">
        <small>이번에 나눌 월급</small>
        <strong className="plan-total">{formatWon(plan.total)}</strong>
        <PlanBar lines={plan.lines} />
        <div className="proposal-head">
          <h3>배분 내역</h3>
          <button className="plan-link" onClick={() => edit(plan.lines)}>
            계획 수정하기
          </button>
        </div>
        {plan.lines.map((l) => (
          <div className="plan-detail-row" key={l.id}>
            <i className={'plan-dot slice-' + l.id} />
            <span>
              {l.label}
              <small>
                {l.account} · {l.id === 'living' ? '통장에 보관' : l.date}
              </small>
            </span>
            <b>{formatWon(l.amount)}</b>
          </div>
        ))}
      </section>
      <Card title="이 계획을 선택하면">
        <div className="plan-tradeoff is-good">
          <b><CircleCheck aria-hidden="true" size={16} />좋은 점</b>
          <p>{plan.benefit}</p>
        </div>
        <div className="plan-tradeoff is-cost">
          <b><Info aria-hidden="true" size={16} />고려할 점</b>
          <p>{plan.cost}</p>
        </div>
      </Card>
      <PaydayActions>
        <Button variant="secondary" onClick={onReselect}>
          다른 안 보기
        </Button>
        <Button onClick={() => onApply(plan)}>이 계획으로 확정하기</Button>
      </PaydayActions>
    </section>
  );
}
