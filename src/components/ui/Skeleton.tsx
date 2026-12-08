import type { CSSProperties } from 'react';
import './skeleton.css';

export function SkeletonBlock({ width = '100%', height = 16, round = false }: { width?: string | number; height?: number; round?: boolean }) {
  return <span aria-hidden="true" className="query-skeleton-block" style={{ width, height, borderRadius: round ? '50%' : undefined } as CSSProperties} />;
}

export function QuerySkeleton({ label, variant = 'list' }: { label: string; variant?: 'list' | 'card' | 'page' | 'calendar' | 'dashboard' | 'assets' | 'payroll' }) {
  return (
    <div className={'query-skeleton query-skeleton--' + variant} role="status" aria-label={label}>
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true" className="query-skeleton-body">
        {variant === 'dashboard' ? (
          <>
            <div className="query-skeleton-surface query-skeleton-hero"><SkeletonBlock width="42%" /><SkeletonBlock width="68%" height={32} /><SkeletonBlock height={48} /></div>
            <div className="query-skeleton-surface"><SkeletonBlock width="44%" height={20} /><SkeletonBlock width="60%" height={26} /><SkeletonBlock height={10} /></div>
            <div className="query-skeleton-surface"><SkeletonBlock width="38%" height={20} /><div className="query-skeleton-calendar">{Array.from({length: 35}, (_, i) => <SkeletonBlock key={i} height={22} />)}</div></div>
          </>
        ) : variant === 'assets' ? (
          <div className="query-skeleton-surface"><div className="query-skeleton-donut"><SkeletonBlock width={150} height={150} round /><div><SkeletonBlock width="64%" /><SkeletonBlock width="90%" height={24} /></div></div>{Array.from({length: 4}, (_, i) => <div className="query-skeleton-row" key={i}><SkeletonBlock width="40%" /><SkeletonBlock width="30%" /></div>)}</div>
        ) : variant === 'payroll' ? (
          <><SkeletonBlock width="32%" height={20} /><div className="query-skeleton-surface">{Array.from({length: 4}, (_, i) => <div className="query-skeleton-row" key={i}><SkeletonBlock width="36%" /><SkeletonBlock width="44%" /></div>)}</div><div className="query-skeleton-surface"><SkeletonBlock width="48%" /><SkeletonBlock width="82%" /></div></>
        ) : variant === 'calendar' ? (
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
