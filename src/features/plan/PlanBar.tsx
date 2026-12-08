import { useLayoutEffect, useRef, useState } from 'react';
import { formatWon } from '../../utils/format';
export function PlanBar({
  lines,
}: {
  lines: readonly { id: string; label: string; amount: number; color?: string }[];
}) {
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const active = hovered ?? focused ?? selected;
  const visible = lines.filter(l => Number.isFinite(l.amount) && l.amount > 0);
  const total = visible.reduce((sum, l) => sum + l.amount, 0);
  const ratio = (amount: number) => Number.isFinite(total) && total > 0 ? `${(amount / total * 100).toFixed(1)}%` : '';
  const graph = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const line = visible.find((l) => l.id === active);
  useLayoutEffect(() => {
    const container = graph.current,
      bubble = tip.current;
    const segment = container?.querySelector<HTMLButtonElement>(
      'button[data-active="true"]',
    );
    if (!container || !bubble || !segment) return;
    function place() {
      if (!container || !bubble || !segment) return;
      const rect = container.getBoundingClientRect(),
        part = segment.getBoundingClientRect();
      const center = part.left - rect.left + part.width / 2;
      const left = Math.max(
        0,
        Math.min(
          center - bubble.offsetWidth / 2,
          rect.width - bubble.offsetWidth,
        ),
      );
      bubble.style.left = left + 'px';
    }
    place();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', place);
      return () => window.removeEventListener('resize', place);
    }
    const observer = new ResizeObserver(place);
    [container, segment, bubble].forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [active, lines]);
  return (
    <div
      ref={graph}
      className="plan-graph"
      onPointerLeave={() => setHovered(undefined)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { setSelected(undefined); setHovered(undefined); setFocused(undefined); }
      }}
    >
      <div className="plan-stack">
        {visible
          .map((l) => (
            <button
              type="button"
              key={l.id}
              data-active={active === l.id}
              className={'slice-' + l.id}
              style={{ flexGrow: l.amount, backgroundColor: l.color }}
              aria-label={[l.label, formatWon(l.amount), ratio(l.amount)].filter(Boolean).join(' ')}
              aria-pressed={selected === l.id}
              onFocus={e => setFocused(e.currentTarget.matches(':focus-visible') ? l.id : undefined)}
              onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(l.id); }}
              onClick={() => setSelected(previous => previous === l.id ? undefined : l.id)}
            />
          ))}
      </div>
      {line && (
        <div ref={tip} className="plan-tip" role="tooltip">
          {line.label} · {formatWon(line.amount)}{ratio(line.amount) && ` · ${ratio(line.amount)}`}
        </div>
      )}
    </div>
  );
}
