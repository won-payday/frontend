import { ChevronLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';

// Direct entry and the in-app back control use the same stable destinations.
const sections: Record<string, { label: string; back: string }> = {
  '/payday/intro': { label: '서비스 소개', back: '/menu' },
  '/payday/consent': { label: '약관 동의', back: '/payday/intro' },
  '/onboarding': { label: '첫 이용 설정', back: '/payday/consent' },
  '/dashboard': { label: '대시보드', back: '/' },
  '/payday': { label: '월급 배분', back: '/dashboard' },
  '/allocation': { label: '배분안', back: '/payday' },
  '/execution': { label: '계획 실행', back: '/dashboard' },
};

export function PaydayShell() {
  const { pathname } = useLocation();
  const section = sections[pathname.replace(/\/$/, '')] ?? { label: '약관 상세', back: '/payday/consent' };

  return (
    <div className="payday-shell">
      <header className="payday-header">
        <Link to={section.back} aria-label="뒤로가기"><ChevronLeft size={22} /></Link>
        <strong>페이데이</strong>
        <span>{section.label}</span>
      </header>
      <main className="payday-content"><Outlet /></main>
    </div>
  );
}
