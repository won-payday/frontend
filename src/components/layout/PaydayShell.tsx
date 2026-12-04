import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { PaydayLogoutButton } from './PaydayLogoutButton';
import { useSession } from '../../app/SessionContext';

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
  const { pathname, state } = useLocation();
  const path = pathname.replace(/\/$/, '').toLowerCase();
  const section = sections[path];
  const { isAuthenticated } = useSession();

  return (
    <div className="payday-shell">
      <header className="payday-header">
        <Link to={section.back} state={state} aria-label="뒤로가기"><ChevronLeft size={22} /></Link>
        <strong>페이데이</strong>
        <span>{label ?? section.label}</span>
        {isAuthenticated && !path.startsWith('/payday') && (
          <PaydayLogoutButton />
        )}
      </header>
      <main className="payday-content"><Outlet context={setLabel} /></main>
    </div>
  );
}
