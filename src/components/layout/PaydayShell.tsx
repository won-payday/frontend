import { useState } from 'react';
import { ChevronLeft, LogOut } from 'lucide-react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';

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
  const { signOut, isAuthenticated } = useSession();
  const navigate = useNavigate();

  return (
    <div className="payday-shell">
      <header className="payday-header">
        <Link to={section.back} state={state} aria-label="뒤로가기"><ChevronLeft size={22} /></Link>
        <strong>페이데이</strong>
        <span>{label ?? section.label}</span>
        {isAuthenticated && !path.startsWith('/payday') && (
          <button type="button" aria-label="로그아웃" onClick={() => { signOut(); navigate('/login', { replace: true }); }}>
            <LogOut size={22} aria-hidden="true" />
          </button>
        )}
      </header>
      <main className="payday-content"><Outlet context={setLabel} /></main>
    </div>
  );
}
