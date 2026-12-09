import { useEffect, useState } from 'react';
import './loading-state.css';

/** 빠른 응답은 빈 공간을 유지하고 지연된 요청에만 공통 표시를 노출한다. */
export function LoadingState({ label = '불러오는 중', fullscreen = false, transition = false, delayMs = 180 }: { label?: string; fullscreen?: boolean; transition?: boolean; delayMs?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);
  return (
    <div className={`app-loading-state${fullscreen ? ' app-loading-state--screen' : transition ? ' app-loading-state--transition' : ''}`} role="status" aria-label={label}>
      <span className="app-loading-sr">{label}</span>{transition && <div className={"app-loading-transition-brand" + (visible ? " is-visible" : "")} aria-hidden="true"><img className="won-icon" src="/payday/won_bank.png" alt="" /><strong>우리WON 페이데이</strong></div>}{fullscreen && <img className="won-icon app-loading-brand" src="/payday/won_bank.png" alt="" aria-hidden="true" />}<span className={`app-loading-dots${visible ? ' is-visible' : ''}`} aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
