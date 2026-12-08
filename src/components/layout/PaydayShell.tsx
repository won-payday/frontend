import type { Ref } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { PaydayHomeLink } from './PaydayHomeLink';

// Direct entry and the in-app back control use the same stable destinations.
const sections: Record<string, { back: string }> = {
  '/payday/intro': { back: '/menu' },
  '/onboarding': { back: '/payday/consent' },
  '/dashboard': { back: '/' },
  '/payday': { back: '/dashboard' },
  '/allocation': { back: '/payday' },
  '/allocation/meeting': { back: '/payday' },
  '/allocation/plan': { back: '/allocation/meeting' },
  '/execution': { back: '/dashboard' },
};

export function PaydayShell({ pushSettingsRef }: { pushSettingsRef?: Ref<HTMLDivElement> } = {}) {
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
        <img className="won-icon" src="/payday/won_bank.png" alt="" aria-hidden="true" />
        <strong>우리WON 페이데이</strong>
        <PaydayHomeLink />
      </header>
      <main className="payday-content"><Outlet />{path === '/dashboard' && <div id="payday-device-settings" ref={pushSettingsRef} />}</main>
    </div>
  );
}
