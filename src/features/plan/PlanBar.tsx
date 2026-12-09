import { useLayoutEffect, useRef, useState } from 'react';
import { formatWon } from '../../utils/format';
export function PlanBar({
  lines,
}: {
  lines: readonly { id: string; label: string; amount: number }[];
}) {
  const [active, setActive] = useState<string>();
  const graph = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const line = lines.find((l) => l.id === active);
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
    const observer = new ResizeObserver(place);
    [container, segment, bubble].forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [active, lines]);
  return (
    <div
      ref={graph}
      className="plan-graph"
      onPointerLeave={() => setActive(undefined)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setActive(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setActive(undefined);
      }}
    >
      <div className="plan-stack">
        {lines
          .filter((l) => l.amount > 0)
          .map((l) => (
            <button
              type="button"
              key={l.id}
              data-active={active === l.id}
              className={'slice-' + l.id}
              style={{ flexGrow: l.amount }}
              aria-label={l.label + ' ' + formatWon(l.amount)}
              onFocus={() => setActive(l.id)}
              onPointerEnter={() => setActive(l.id)}
              onClick={() => setActive(l.id)}
            />
          ))}
      </div>
      {line && (
        <div ref={tip} className="plan-tip" role="tooltip">
          {line.label} · {formatWon(line.amount)}
        </div>
      )}
    </div>
  );
}
