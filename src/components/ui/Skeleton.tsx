import type { CSSProperties } from 'react';
import './skeleton.css';

export function SkeletonBlock({ width = '100%', height = 16, round = false }: { width?: string | number; height?: number; round?: boolean }) {
  return <span aria-hidden="true" className="query-skeleton-block" style={{ width, height, borderRadius: round ? '50%' : undefined } as CSSProperties} />;
}

export function QuerySkeleton({ label, variant = 'list' }: { label: string; variant?: 'list' | 'card' | 'page' | 'calendar' }) {
  return (
    <div className={'query-skeleton query-skeleton--' + variant} role="status" aria-label={label}>
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true" className="query-skeleton-body">
        {variant === 'calendar' ? (
          <div className="query-skeleton-calendar">{Array.from({ length: 35 }, (_, i) => <SkeletonBlock key={i} height={22} />)}</div>
        ) : (
          <>
            {variant !== 'list' && <><SkeletonBlock width="42%" height={18} /><SkeletonBlock width="64%" height={28} /></>}
            {Array.from({ length: variant === 'page' ? 4 : 2 }, (_, i) => (
              <div className="query-skeleton-row" key={i}>
                <SkeletonBlock width="46%" height={16} /><SkeletonBlock width="28%" height={16} />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
