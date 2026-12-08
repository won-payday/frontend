import { useEffect, useState } from 'react';
import './loading-state.css';

/** 빠른 응답은 빈 공간을 유지하고 지연된 요청에만 공통 표시를 노출한다. */
export function LoadingState({ label = '불러오는 중', fullscreen = false }: { label?: string; fullscreen?: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className={`app-loading-state${fullscreen ? ' app-loading-state--screen' : ''}`} role="status" aria-label={label}>
      <span className="app-loading-sr">{label}</span>{fullscreen && <img className="won-icon app-loading-brand" src="/payday/won_bank.png" alt="" aria-hidden="true" />}<span className={`app-loading-dots${visible ? ' is-visible' : ''}`} aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
