import { useState, type ReactNode } from 'react';
import { PlanBar } from '../plan/PlanBar';
import './candidate-comparison.css';
import type { Candidate } from '../../api/analysis';
import type { PlanLine } from '../../api/dashboard';
import { formatWon } from '../../utils/format';
import { LINE_LABEL } from '../dashboard/dashboardView';
import './plan-product.css';
import './revision-comparison.css';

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
export function PlanDistribution({ lines, principal, compact = false }: { lines: PlanLine[]; principal?: number; compact?: boolean }) {
  const groups = categories(lines).map(category => ({ category, amount: amountFor(lines, category) }));
  const valid = groups.every(group => group.amount !== null);
  return <div className="plan-distribution">
    {compact ? <div className="candidate-distribution-title">배분 구성</div> : <div className="plan-principal"><small>배분 원금</small><strong>{formatWon(principal ?? null)}</strong></div>}
    {valid && groups.some(group => group.amount! > 0) && <PlanBar lines={groups.map(group => ({ id: group.category, label: LINE_LABEL[group.category], amount: group.amount!, color: colors[group.category] }))} />}
    <div className={"plan-distribution-legend" + (compact ? " is-compact" : "")} aria-label="항목별 배분 구성">{groups.map(group => <span key={group.category}><i style={{ background: colors[group.category] }} aria-hidden="true" />{LINE_LABEL[group.category]} {(!compact || !valid) && <b>{formatWon(group.amount)}</b>}</span>)}</div>
  </div>;
}
export function PlanComparison({ candidates, renderDetail }: { candidates: Candidate[]; renderDetail: (candidate: Candidate, commonPrincipal: boolean) => ReactNode }) {
  const [active, setActive] = useState<string | null>(null);
  const current = candidates.find(candidate => candidate.candidateId === active) ?? candidates[0];
  if (!current) return <p>확인할 배분안이 없어요.</p>;
  const rows = categories(candidates.flatMap(candidate => candidate.lines));
  const common = rows.filter(category => {
    const values = candidates.map(candidate => amountFor(candidate.lines, category));
    return values[0] !== null && values.every(value => value === values[0]);
  });
  const principal = candidates[0].totalNewAllocationKrw;
  const samePrincipal = typeof principal === 'number' && Number.isSafeInteger(principal) && principal >= 0 && candidates.every(candidate => candidate.totalNewAllocationKrw === principal);
  // Only exact, valid and identical required amounts are presented as common.
  const required = (candidate: Candidate, category: PlanLine['category']) => amountFor(candidate.lines.filter(line => line.purpose === 'LIVING_RESERVE' || line.purpose === 'REQUIRED_PAYMENT'), category);
  const commonRequired = rows.flatMap(category => {
    const value = required(candidates[0], category);
    return value !== null && candidates.every(candidate => required(candidate, category) === value) ? [{ category, value }] : [];
  });
  return <section className="plan-product-comparison" aria-label="배분안 비교">
    <header className="candidate-comparison-heading"><h2>어떤 배분안이 좋을까요?</h2><p>세 친구의 배분 금액과 조건을 비교해 보세요.</p></header>
    {(samePrincipal || commonRequired.length > 0) && <section className="candidate-common-summary" aria-label="공통 배분 정보">
      {samePrincipal && <div className="candidate-total"><span>이번 배분 금액</span><strong>{formatWon(principal)}</strong></div>}
      {commonRequired.length > 0 && <div className="candidate-required"><h3>공통 필수 배정</h3>{commonRequired.map(({category,value}) => <div key={category}><span>{LINE_LABEL[category]}</span><b>{formatWon(value)}</b></div>)}</div>}
    </section>}
    <section className="candidate-table-section" aria-label="세 친구 배분안">
      <div className="candidate-table-heading"><h3>배분안 비교</h3><small>단위: 원</small></div>
      <div className="plan-comparison-matrix candidate-column-matrix" role="region" aria-label="항목별 배분 금액 비교" style={{gridTemplateColumns: 'minmax(0,.85fr) repeat(' + candidates.length + ',minmax(0,1fr))', gridTemplateRows: 'auto repeat(' + rows.length + ',auto)'}}>
        <div className="candidate-label-column" style={{gridColumn:1,gridRow:'1 / -1'}}><span className="candidate-label-head">배분 항목</span>{rows.map(category => <div key={category} role="group" aria-label={LINE_LABEL[category]} className={'candidate-label-cell ' + (common.includes(category) ? 'is-common' : 'is-distinct')}>{LINE_LABEL[category]}</div>)}</div>
        {candidates.map((candidate,index) => <button key={candidate.candidateId} type="button" className="candidate-full-column" style={{gridColumn:index+2,gridRow:'1 / -1'}} aria-label={(names[candidate.role] ?? candidate.role) + ' ' + (identities[candidate.role] ?? '') + (candidate.selectable ? '' : ' 상세만 조회 가능')} aria-pressed={current.candidateId === candidate.candidateId} onClick={() => setActive(candidate.candidateId)}>
          <span className="candidate-column-head">
            <span className="candidate-check" aria-hidden="true">{current.candidateId === candidate.candidateId ? '✓' : ''}</span>
            {identities[candidate.role] && <img src={'/payday/' + candidate.role.toLowerCase() + '.svg'} alt="" />}
            <b>{names[candidate.role] ?? candidate.role}</b><small>{identities[candidate.role]}</small>
            {!candidate.selectable && <small className="candidate-unavailable">상세만 조회 가능</small>}
          </span>
          {rows.map(category => {
            const value = amountFor(candidate.lines, category);
            const absent = !candidate.lines.some(line => line.category === category);
            return <span role="group" key={category} className={'candidate-amount-cell ' + (common.includes(category) ? 'is-common' : 'is-distinct')} aria-label={LINE_LABEL[category] + ' · ' + (names[candidate.role] ?? candidate.role) + ' · ' + (absent ? '해당 항목 없음' : formatWon(value))}>{absent ? '—' : value === null ? '확인 필요' : new Intl.NumberFormat('ko-KR').format(value)}</span>;
          })}
        </button>)}
      </div>
      <p className="plan-comparison-caption">— 해당 항목 없음</p>
    </section>
    <div key={current.candidateId} className="plan-comparison-detail candidate-selected-detail">
      {!current.selectable && <p className="candidate-selection-notice" role="status">이 배분안은 상세 내용을 확인할 수 있지만 최종 선택할 수 없어요.</p>}
      {renderDetail(current, samePrincipal)}
    </div>
  </section>;
}
export function PlanChanges({ original, edited }: { original: PlanLine[]; edited: PlanLine[] }) {
  const ids = [...new Set([...original, ...edited].map(line => line.lineId))];
  const rows = ids.flatMap(id => {
    const before = original.find(line => line.lineId === id);
    const after = edited.find(line => line.lineId === id);
    const line = after ?? before;
    if (!line) return [];
    return [{ id, line, before, after, amountChanged: !before || !after || before.amountKrw !== after.amountKrw, dateChanged: !before || !after || before.executionDate !== after.executionDate }];
  });
  const changed = rows.filter(row => row.amountChanged || row.dateChanged);
  const unchanged = rows.filter(row => !row.amountChanged && !row.dateChanged);
  const renderRow = ({ id, line, before, after, amountChanged, dateChanged }: typeof rows[number]) => <section key={id} className="revision-line" aria-label={LINE_LABEL[line.category]}>
    <h4><i aria-hidden="true" style={{ background: colors[line.category] }} />{LINE_LABEL[line.category]}{line.targetLabel && <small>{line.targetLabel}</small>}</h4>
    <div className="revision-values">
      {([['원안', before], ['수정안', after]] as const).map(([label, value]) => <div key={label} className="revision-value" role="group" aria-label={label}>
        <strong className={amountChanged ? 'revision-changed-value' : undefined}>{value ? formatWon(value.amountKrw) : '항목 없음'}</strong>
        <span className={'revision-date' + (dateChanged ? ' revision-changed-date' : '')}><small>실행일</small><span>{value ? value.executionDate ?? '—' : '항목 없음'}</span></span>
      </div>)}
    </div>
    {amountChanged && before && after && Number.isSafeInteger(before.amountKrw) && Number.isSafeInteger(after.amountKrw) && before.amountKrw >= 0 && after.amountKrw >= 0 && Number.isSafeInteger(after.amountKrw - before.amountKrw) && <p className="revision-difference"><span>배분 금액 변화</span><b>{after.amountKrw > before.amountKrw ? '+' : '−'}{formatWon(Math.abs(after.amountKrw - before.amountKrw))}</b></p>}
  </section>;
  const header = <div className="revision-column-head" aria-hidden="true"><span>원안</span><span>수정안</span></div>;
  return <section className="plan-product-changes" aria-label="원안과 수정안의 변경 금액">
    <header className="revision-section-heading"><h3>달라진 배분 항목</h3><span>{changed.length}건</span></header>
    {changed.length ? <div className="revision-matrix">{header}{changed.map(renderRow)}</div> : <p className="revision-empty">금액과 실행일이 같아요.</p>}
    {unchanged.length > 0 && <details className="revision-unchanged"><summary>변경 없는 항목 <span>{unchanged.length}개</span></summary>{header}{unchanged.map(renderRow)}</details>}
    {rows.length > 0 && <p className="revision-caption">— 실행일 없음</p>}
  </section>;
}
