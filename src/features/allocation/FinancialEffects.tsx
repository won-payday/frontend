import type { PlanLine } from '../../api/dashboard';
import { LINE_LABEL } from '../dashboard/dashboardView';
import { formatWon } from '../../utils/format';
import { certaintyLabel, taxBasisLabel } from '../../utils/financialLabels';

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
      <small>{certaintyLabel(e.certainty)}{e.metric !== 'POST_DEPOSIT_SCORE' && ` · ${taxBasisLabel(e.taxBasis)}`} · {e.comparisonEndDate ? `${e.comparisonEndDate} 기준` : '비교일 미확인'}</small>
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

/** Display validated server effects separately, without computing or implying a comparable delta. */
export function RevisionEffectComparison({ original, edited }: { original: PlanLine[]; edited: PlanLine[] }) {
  const ids = [...new Set([...original, ...edited].map(line => line.lineId))];
  const groups = ids.flatMap(id => {
    const before = original.find(line => line.lineId === id);
    const after = edited.find(line => line.lineId === id);
    const line = after ?? before;
    if (!line) return [];
    const oldEffects = (before?.effects ?? []).filter(validEffect).filter(effect => effect.metric !== 'POST_DEPOSIT_SCORE');
    const newEffects = (after?.effects ?? []).filter(validEffect).filter(effect => effect.metric !== 'POST_DEPOSIT_SCORE');
    const keys = [...new Set([...oldEffects, ...newEffects].map(effect => effect.metric))];
    return keys.length ? [{ id, line, keys, oldEffects, newEffects }] : [];
  });
  if (!groups.length) return <p className="revision-empty">비교할 수 있는 금융효과 금액이 없어요.</p>;
  return <div className="revision-matrix revision-effect-matrix">
    <div className="revision-column-head" aria-hidden="true"><span>원안</span><span>수정안</span></div>
    {groups.map(({ id, line, keys, oldEffects, newEffects }) => <section className="revision-line" key={id}>
      <h4>{LINE_LABEL[line.category]}{line.targetLabel && <small>{line.targetLabel}</small>}</h4>
      {keys.map(metric => {
        const before = oldEffects.find(effect => effect.metric === metric);
        const after = newEffects.find(effect => effect.metric === metric);
        return <div className="revision-effect-row" key={metric}>
          <b>{after?.label ?? before?.label}</b>
          <div className="revision-values">
            {([['원안', before], ['수정안', after]] as const).map(([label, effect]) => <div className="revision-value" key={label} role="group" aria-label={label}>
              <strong>{effect ? formatWon(effect.amountKrw) : '확인 필요'}</strong>
              {effect && <><small>{certaintyLabel(effect.certainty)} · {taxBasisLabel(effect.taxBasis)}</small><small>{effect.comparisonEndDate ? effect.comparisonEndDate + ' 기준' : '비교일 미확인'}</small>{effect.evidenceSummary && <details><summary>계산 조건</summary><p>{effect.evidenceSummary}</p></details>}</>}
            </div>)}
          </div>
        </div>;
      })}
    </section>)}
  </div>;
}
