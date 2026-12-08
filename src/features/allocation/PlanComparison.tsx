import { useState, type ReactNode } from 'react';
import { PlanBar } from '../plan/PlanBar';
import './candidate-comparison.css';
import type { Candidate } from '../../api/analysis';
import type { PlanLine } from '../../api/dashboard';
import { formatWon } from '../../utils/format';
import { LINE_LABEL } from '../dashboard/dashboardView';
import './plan-product.css';

const names: Record<string, string> = { PUDDING: '푸딩', WIBEE: '위비', DOOJI: '두지' };
const identities: Record<string, string> = { PUDDING: '안전', WIBEE: '효율', DOOJI: '성장' };
const colors: Record<PlanLine['category'], string> = { LIVING: 'var(--viz-living)', EXTRA_CASH: 'var(--viz-reserve)', REQUIRED_DEBT: 'var(--viz-loan)', EXTRA_DEBT: 'var(--viz-loan-extra)', SAVING: 'var(--viz-saving)', INVESTMENT: 'var(--viz-invest)' };

function categories(lines: PlanLine[]) {
  return [...new Set(lines.map(line => line.category))];
}
function amountFor(lines: PlanLine[], category: PlanLine['category']) {
  const group = lines.filter(line => line.category === category);
  if (!group.length) return null;
  const total = group.reduce((sum, line) => sum + line.amountKrw, 0);
  return group.every(line => Number.isSafeInteger(line.amountKrw) && line.amountKrw >= 0) && Number.isSafeInteger(total) ? total : null;
}
export function PlanDistribution({ lines, principal }: { lines: PlanLine[]; principal?: number }) {
  const groups = categories(lines).map(category => ({ category, amount: amountFor(lines, category) }));
  const valid = groups.every(group => group.amount !== null);
  return <div className="plan-distribution">
    <div className="plan-principal"><small>배분 원금</small><strong>{formatWon(principal ?? null)}</strong></div>
    {valid && groups.some(group => group.amount! > 0) && <PlanBar lines={groups.map(group => ({ id: group.category, label: LINE_LABEL[group.category], amount: group.amount!, color: colors[group.category] }))} />}
    <div className="plan-distribution-legend" aria-label="항목별 배분 구성">{groups.map(group => <span key={group.category}><i style={{ background: colors[group.category] }} aria-hidden="true" />{LINE_LABEL[group.category]} <b>{formatWon(group.amount)}</b></span>)}</div>
  </div>;
}
export function PlanComparison({ candidates, renderDetail }: { candidates: Candidate[]; renderDetail: (candidate: Candidate) => ReactNode }) {
  const [active, setActive] = useState<string | null>(null);
  const [showCommon, setShowCommon] = useState(false);
  const current = candidates.find(candidate => candidate.candidateId === active) ?? candidates[0];
  if (!current) return <p>확인할 배분안이 없어요.</p>;
  const rows = categories(candidates.flatMap(candidate => candidate.lines));
  const common = rows.filter(category => {
    const values = candidates.map(candidate => amountFor(candidate.lines, category));
    return values[0] !== null && values.every(value => value === values[0]);
  });
  const distinct = rows.filter(category => !common.includes(category));
  const renderRow = (category: PlanLine['category']) => (
    <div className="plan-matrix-row" role="group" aria-label={LINE_LABEL[category]} key={category}>
      <div className="plan-matrix-category"><span><i aria-hidden="true" style={{ background: colors[category] }} />{LINE_LABEL[category]}</span></div>
      <div className="plan-matrix-values">{candidates.map(candidate => {
        const value = amountFor(candidate.lines, category);
        const absent = !candidate.lines.some(line => line.category === category);
        return <div role="group" key={candidate.candidateId} className={current.candidateId === candidate.candidateId ? 'is-current' : undefined} aria-label={LINE_LABEL[category] + ' · ' + (names[candidate.role] ?? candidate.role) + ' · ' + (absent ? '해당 항목 없음' : formatWon(value))}>{absent ? '—' : value === null ? '확인 필요' : new Intl.NumberFormat('ko-KR').format(value)}</div>;
      })}</div>
    </div>
  );
  return <section className="plan-product-comparison" aria-label="배분안 비교">
    <header className="candidate-comparison-heading"><h2>어떤 배분안이 좋을까요?</h2><p>단위: 원</p></header>
    <div className="plan-comparison-matrix" role="region" aria-label="항목별 배분 금액 비교">
      <div className="plan-character-switch plan-matrix-columns" role="group" aria-label="상세 확인할 배분안">
        {candidates.map(candidate => <button key={candidate.candidateId} type="button" aria-pressed={current.candidateId === candidate.candidateId} onClick={() => setActive(candidate.candidateId)}>
          {identities[candidate.role] && <img src={'/payday/' + candidate.role.toLowerCase() + '.svg'} alt="" />}
          <b>{names[candidate.role] ?? candidate.role}</b><small>{identities[candidate.role]}</small>
          {!candidate.selectable && <small className="candidate-unavailable">선택 불가</small>}
        </button>)}
      </div>
      {distinct.length > 0 && <><h3 className="candidate-group-title">금액이 다른 항목</h3>{distinct.map(renderRow)}</>}
      {common.length > 0 && <div className="candidate-common">
        <button type="button" className="candidate-common-toggle" aria-expanded={showCommon || distinct.length === 0} onClick={() => setShowCommon(value => !value)} disabled={distinct.length === 0}>금액이 같은 항목 <span>{common.length}개 {distinct.length > 0 && (showCommon ? '−' : '+')}</span></button>
        {(showCommon || distinct.length === 0) && common.map(renderRow)}
      </div>}
    </div>
    <p className="plan-comparison-caption">— 해당 항목 없음</p>
    <div key={current.candidateId} className="plan-comparison-detail candidate-selected-detail">{renderDetail(current)}</div>
  </section>;
}
export function PlanChanges({ original, edited }: { original: PlanLine[]; edited: PlanLine[] }) {
  const ids = [...new Set([...original, ...edited].map(line => line.lineId))];
  const changes = ids.flatMap(id => {
    const before = original.find(line => line.lineId === id), after = edited.find(line => line.lineId === id);
    if (before && after && before.amountKrw === after.amountKrw && before.executionDate === after.executionDate) return [];
    const line = after ?? before;
    return line ? [{ id, line, before, after }] : [];
  });
  return <section className="plan-product-changes" aria-label="원안과 수정안의 변경 금액">
    <header className="revision-section-heading"><h3>달라진 배분 항목</h3><span>{changes.length}건</span></header>
    {changes.length ? <div className="revision-matrix">
      <div className="revision-column-head" aria-hidden="true"><span>원안</span><span>수정안</span></div>
      {changes.map(({ id, line, before, after }) => <section key={id} className="revision-line" aria-label={LINE_LABEL[line.category]}>
        <h4><i aria-hidden="true" style={{ background: colors[line.category] }} />{LINE_LABEL[line.category]}{line.targetLabel && <small>{line.targetLabel}</small>}</h4>
        <div className="revision-values">
          {([['원안', before], ['수정안', after]] as const).map(([label, value]) => <div key={label} className="revision-value" role="group" aria-label={label}>
            <small>배분 금액</small><strong>{value ? formatWon(value.amountKrw) : '항목 없음'}</strong>
            <small>실행일</small><span>{value ? value.executionDate ?? '—' : '항목 없음'}</span>
          </div>)}
        </div>
      </section>)}
      <p className="revision-caption">— 는 실행일이 없는 항목이에요.</p>
    </div> : <p className="revision-empty">금액과 실행일이 같아요.</p>}
  </section>;
}
