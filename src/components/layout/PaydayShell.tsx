import { PaydayLogo } from '../brand/PaydayLogo';
import { useState, type Ref } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { PaydayHomeLink } from './PaydayHomeLink';

// Direct entry and the in-app back control use the same stable destinations.
const sections: Record<string, { label: string; back: string }> = {
  '/payday/intro': { label: '서비스 소개', back: '/menu' },
  '/onboarding': { label: '첫 이용 설정', back: '/payday/consent' },
  '/dashboard': { label: '대시보드', back: '/' },
  '/payday': { label: '월급 배분', back: '/dashboard' },
  '/allocation': { label: '배분안', back: '/payday' },
  '/allocation/meeting': { label: '세 친구의 회의', back: '/payday' },
  '/allocation/plan': { label: '선택한 월급 계획', back: '/allocation/meeting' },
  '/execution': { label: '계획 실행', back: '/dashboard' },
};

export function PaydayShell({ pushSettingsRef }: { pushSettingsRef?: Ref<HTMLDivElement> } = {}) {
  const [, setLabel] = useState<string | null>(null);
  const { pathname, search, state } = useLocation();
  const path = pathname.replace(/\/$/, '').toLowerCase();
  const route = sections[path];
  const section = route.back === '/payday' && search ? { ...route, back: route.back + search } : route;
  const analysisBack = path === '/allocation' && new URLSearchParams(search).has('runId');

  return (
    <div className="payday-shell">
      <header className="payday-header">
        <Link to={section.back} state={state} aria-label="뒤로가기" onClick={event => {
          if (!analysisBack || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
          const request = new Event('payday-analysis-back', { cancelable: true });
          if (!window.dispatchEvent(request)) event.preventDefault();
        }}><ChevronLeft size={22} /></Link>
        <PaydayLogo variant="symbol" decorative />
        <strong>우리WON 페이데이</strong>
        <PaydayHomeLink />
      </header>
      <main className="payday-content"><Outlet context={setLabel} />{path === '/dashboard' && <div id="payday-device-settings" ref={pushSettingsRef} />}</main>
    </div>
  );
}
