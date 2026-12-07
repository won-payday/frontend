import { useState } from 'react';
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

export function PaydayShell() {
  const [label,setLabel] = useState<string | null>(null);
  const { pathname, search, state } = useLocation();
  const path = pathname.replace(/\/$/, '').toLowerCase();
  const route = sections[path];
  const section = route.back === '/payday' && search ? { ...route, back: route.back + search } : route;

  return (
    <div className="payday-shell">
      <header className="payday-header">
        <Link to={section.back} state={state} aria-label="뒤로가기"><ChevronLeft size={22} /></Link>
        <img className="won-icon" src="/payday/won_bank.png" alt="" aria-hidden="true" />
        <strong>우리WON 페이데이</strong>
        <span>{label ?? section.label}</span>
        <PaydayHomeLink />
      </header>
      <main className="payday-content"><Outlet context={setLabel} /></main>
    </div>
  );
}
