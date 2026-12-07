import { formatWon } from '../../utils/format';

type Effect = {
  metric: string;
  label: string;
  amountKrw: number | null;
  score: number | null;
  certainty: string;
  comparisonEndDate: string;
  taxBasis: string;
  evidenceSummary: string;
};
function validEffect(value: unknown): value is Effect {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<Effect>;
  return typeof e.metric === 'string' && typeof e.label === 'string' &&
    ['CONDITIONAL', 'ESTIMATED'].includes(e.certainty ?? '') &&
    typeof e.comparisonEndDate === 'string' && typeof e.evidenceSummary === 'string' &&
    (e.metric === 'POST_DEPOSIT_SCORE'
      ? typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 1 && e.score <= 6 && e.amountKrw === null
      : ['FEE', 'WAIT_COST_ADVANTAGE', 'GENERAL_INTEREST', 'BONUS_INTEREST', 'OTHER'].includes(e.metric) &&
        typeof e.amountKrw === 'number' && Number.isSafeInteger(e.amountKrw) && e.score === null);
}
const scoreText = (score: number) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(score);
export function FinancialEffects({ effects }: { effects: unknown[] }) {
  const rows = Array.isArray(effects) ? effects.filter(validEffect) : [];
  if (!rows.length) return null;
  return <div className="live-effects">
    <b>예상 금융효과</b>
    {rows.map(e => <div key={e.metric} className="live-effect">
      <span>{e.label}</span>
      <strong>{e.metric === 'POST_DEPOSIT_SCORE' ? scoreText(e.score!) : formatWon(e.amountKrw)}</strong>
      <small>{e.certainty === 'CONDITIONAL' ? '조건부' : '추정'} · {e.comparisonEndDate} 기준</small>
      <details><summary>계산 조건</summary><p>{e.evidenceSummary}</p></details>
    </div>)}
  </div>;
}
export function ScoreComparison({ original, edited }: { original?: number | null; edited?: number | null }) {
  const known = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 6;
  if (!known(original) && !known(edited)) return null;
  return <div className="live-effects">
    <b>증권 입금 직후 예상 구성 점수</b>
    <p>원안 {known(original) ? scoreText(original) : '확인 필요'} → 수정안 {known(edited) ? scoreText(edited) : '확인 필요'}</p>
    <small>예수금 입금만 가정 · 실제 매수 및 다른 거래 미반영</small>
  </div>;
}
