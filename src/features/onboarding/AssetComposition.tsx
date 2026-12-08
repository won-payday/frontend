import { useRef, useState } from 'react';
import type { AssetGroupKind, Assets } from '../../api/onboarding';
import { formatWon } from '../../utils/format';
import { formatRatio, GROUP_VIEWS } from './onboardingView';
import './asset-chart.css';

/** Display server-provided amounts and ratios without changing financial calculations. */
export function AssetComposition({ assets, groups }: { assets: Assets; groups: Assets['groups'] }) {
  const legendRefs = useRef<Partial<Record<AssetGroupKind, HTMLButtonElement | null>>>({});
  const [selected, setSelected] = useState<AssetGroupKind | null>(null);
  const [hovered, setHovered] = useState<AssetGroupKind | null>(null);
  const [focused, setFocused] = useState<AssetGroupKind | null>(null);
  const active = groups.find(group => group.kind === (hovered ?? focused ?? selected));
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const drawable = groups.every(group => group.ratio != null);
  const gap = groups.length > 1 ? 3 : 0;
  const lengths = groups.map(group => (group.ratio ?? 0) * circumference);
  const starts = lengths.map((_, index) => lengths.slice(0, index).reduce((total, length) => total + length, 0));
  const label = `순금융자산 ${formatWon(assets.netAssetsKrw)}. ${groups.map(group => `${GROUP_VIEWS[group.kind].label} ${formatRatio(group.ratio)}`).join(', ')}`;

  function toggle(kind: AssetGroupKind) {
    if (selected === kind) {
      setSelected(null);
      setHovered(null);
      setFocused(null);
    } else {
      setSelected(kind);
    }
  }

  return (
    <div className="ob-asset-composition" onKeyDown={event => {
      if (event.key === 'Escape') { setSelected(null); setHovered(null); setFocused(null); }
    }}>
      <div className="ob-net-summary">
        <span>순금융자산</span>
        <strong>{formatWon(assets.netAssetsKrw)}</strong>
        <dl>
          <div><dt>금융자산</dt><dd>{formatWon(assets.financialAssetsKrw)}</dd></div>
          <div><dt>총 대출</dt><dd>{formatWon(assets.debtKrw)}</dd></div>
        </dl>
      </div>
      <div className="ob-chart-section">
        <div className="ob-chart-heading"><h2>금융자산 구성</h2><p>항목을 선택하면 금액과 비중을 확인할 수 있어요.</p></div>
      <div className="ob-donut" role="img" aria-label={label}>
        <svg aria-hidden="true" viewBox="0 0 160 160">
          <g transform="rotate(-90 80 80)">
            <circle cx="80" cy="80" fill="none" r={radius} stroke="var(--ob-track)" strokeWidth="22" />
            {drawable && groups.map((group, index) => {
              const segment = Math.max(0, lengths[index] - Math.min(lengths[index] / 2, gap));
              return <circle cx="80" cy="80" data-group={group.kind} data-highlighted={active?.kind === group.kind}
                className={segment > 0 ? 'ob-donut-segment' : undefined} fill="none" key={group.kind} r={radius}
                stroke={GROUP_VIEWS[group.kind].color} strokeDasharray={`${segment} ${circumference - segment}`}
                strokeDashoffset={-starts[index]} strokeWidth="22"
                pointerEvents={segment > 0 ? 'visibleStroke' : 'none'}
                onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(group.kind); }}
                onPointerLeave={() => setHovered(null)}
                onClick={() => {
                  legendRefs.current[group.kind]?.focus();
                  toggle(group.kind);
                }} />;
            })}
          </g>
        </svg>
        <div className="ob-donut-center" aria-hidden="true">
          <small>{active ? GROUP_VIEWS[active.kind].label : '자산 구성'}</small>
          <strong>{active ? formatRatio(active.ratio) : drawable ? '비중' : '확인 필요'}</strong>
        </div>
      </div>
      <div className="ob-chart-readout" aria-hidden="true">
        {active ? <div className="ob-donut-tooltip" data-testid="asset-chart-tooltip">
          <small>{GROUP_VIEWS[active.kind].label}</small><strong>{formatWon(active.amountKrw)}</strong><span>{formatRatio(active.ratio)}</span>
        </div> : <span>금융자산과 대출의 항목별 비중</span>}
      </div>
      <div className="ob-legend">
        <div className="ob-legend-heading" aria-hidden="true"><span>구분</span><span>금액</span><span>비중</span></div>
        {groups.map(group => (
          <button type="button" className={`ob-legend-row${group.kind === 'DEBT' ? ' is-debt' : ''}`}
            key={group.kind} ref={node => { legendRefs.current[group.kind] = node; }} aria-pressed={selected === group.kind} data-highlighted={active?.kind === group.kind}
            onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(group.kind); }}
            onPointerLeave={() => setHovered(null)}
            onFocus={event => {
              const keyboardFocus = event.currentTarget.matches(':focus-visible');
              setFocused(keyboardFocus ? group.kind : null);
              if (keyboardFocus) setHovered(null);
            }}
            onBlur={() => setFocused(null)} onClick={() => toggle(group.kind)}>
            <span><i className="ob-swatch" style={{ background: GROUP_VIEWS[group.kind].color }} />{GROUP_VIEWS[group.kind].label}</span>
            <b>{formatWon(group.amountKrw)}</b>
            <em>{formatRatio(group.ratio)}</em>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}
