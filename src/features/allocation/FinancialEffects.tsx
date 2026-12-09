import { formatWon } from '../../utils/format';

type Effect = {
  metric: string;
  label: string;
  amountKrw: number | null;
  score: number | null;
  certainty: string;
  comparisonEndDate: string | null;
  taxBasis: string;
  evidenceSummary: string | null;
};
function validEffect(value: unknown): value is Effect {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<Effect>;
  return typeof e.metric === 'string' && typeof e.label === 'string' &&
    ['CONFIRMED', 'CONDITIONAL', 'ESTIMATED', 'UNKNOWN'].includes(e.certainty ?? '') &&
    (e.comparisonEndDate === null || typeof e.comparisonEndDate === 'string') && (e.evidenceSummary === null || typeof e.evidenceSummary === 'string') &&
    ['PRE_TAX', 'AFTER_TAX', 'UNKNOWN'].includes(e.taxBasis ?? '') &&
    (e.metric === 'POST_DEPOSIT_SCORE'
      ? typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 1 && e.score <= 6 && e.amountKrw === null
      : ['FEE', 'WAIT_COST_ADVANTAGE', 'GENERAL_INTEREST', 'BONUS_INTEREST', 'OTHER'].includes(e.metric) &&
        typeof e.amountKrw === 'number' && Number.isSafeInteger(e.amountKrw) && e.score === null);
}
const known = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 6;
const taxText: Record<string, string> = { PRE_TAX: '세전', AFTER_TAX: '세후', UNKNOWN: '세금 기준 미확인' };
const certaintyText: Record<string, string> = { CONFIRMED: '확인', CONDITIONAL: '조건부', ESTIMATED: '추정', UNKNOWN: '미확인' };
function ScorePosition({ score }: { score?: number | null }) {
  if (!known(score)) return <span>확인 필요</span>;
  return <span style={{ display: 'grid', gap: 4 }}>
    <span role="meter" aria-label="안정적인 구성과 공격적인 구성 사이의 예상 위치" aria-valuemin={1} aria-valuemax={6} aria-valuenow={score} style={{ position: 'relative', display: 'block', margin: '6px 5px', height: 8, borderRadius: 8, background: 'linear-gradient(90deg, #b9dbef, #e0e6ee, #f3c7ac)' }}>
      <span style={{ position: 'absolute', left: `${(score - 1) / 5 * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 12, height: 12, borderRadius: '50%', background: '#34465a', border: '2px solid white' }} />
    </span>
    <small style={{ display: 'flex', justifyContent: 'space-between' }}><span>안정적</span><span>공격적</span></small>
  </span>;
}
export function FinancialEffects({ effects }: { effects: unknown[] }) {
  const rows = Array.isArray(effects) ? effects.filter(validEffect) : [];
  if (!rows.length) return null;
  return <div className="live-effects">
    <b>예상 금융효과</b>
    {rows.map(e => <div key={e.metric} className="live-effect">
      <span>{e.label}</span>
      {e.metric === 'POST_DEPOSIT_SCORE' ? <ScorePosition score={e.score} /> : <strong>{formatWon(e.amountKrw)}</strong>}
      <small>{certaintyText[e.certainty]}{e.metric !== 'POST_DEPOSIT_SCORE' && ` · ${taxText[e.taxBasis]}`} · {e.comparisonEndDate ? `${e.comparisonEndDate} 기준` : '비교일 미확인'}</small>
      {e.evidenceSummary && <details><summary>계산 조건</summary><p>{e.evidenceSummary}</p></details>}
    </div>)}
  </div>;
}
export function ScoreComparison({ original, edited }: { original?: number | null; edited?: number | null }) {
  if (!known(original) && !known(edited)) return null;
  return <div className="live-effects">
    <b>증권 입금 직후 예상 구성 점수</b>
    <div>원안 <ScorePosition score={original} /></div>
    <div>수정안 <ScorePosition score={edited} /></div>
    {known(original) && known(edited) && <p>{edited > original ? '공격적인 구성 방향으로 이동' : edited < original ? '안정적인 구성 방향으로 이동' : '구성 위치 유지'}</p>}
    <small>예수금 입금만 가정 · 실제 매수 및 다른 거래 미반영</small>
  </div>;
}
