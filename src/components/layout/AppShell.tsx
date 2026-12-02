import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Bot, ChartNoAxesCombined, ChartPie, ChevronLeft, House, IdCard, Menu, Search, Settings, ShoppingBag, Smile } from 'lucide-react';
import { useSession } from '../../app/SessionContext';

export function AppShell() {
  const { isAuthenticated, signOut } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  const isBankArea = pathname === '/' || pathname.startsWith('/menu');
  const isMenuHome = pathname === '/menu';
  const isPaydayArea = pathname.startsWith('/payday') || pathname.startsWith('/onboarding') || pathname === '/dashboard';
  const title = isPaydayArea ? '우리WON 페이데이' : '우리WON뱅킹';

  function goBack() {
    if (pathname === '/menu/search') navigate('/menu');
    else if (pathname.startsWith('/payday/consent/')) navigate('/payday/consent');
    else if (pathname === '/payday/consent') navigate('/payday/tour');
    else if (pathname === '/payday/tour') navigate('/payday/intro');
    else if (pathname === '/payday/connect') navigate('/payday/consent');
    else if (pathname === '/onboarding') navigate('/payday/connect');
    else if (pathname === '/onboarding/setup') navigate('/onboarding');
    else if (pathname === '/dashboard') navigate('/menu');
    else if (pathname === '/payday/intro') navigate('/menu');
    else navigate('/');
  }

  return (
    <div className="app-shell">
      <header className={pathname === '/' ? 'app-header app-header--home' : 'app-header'}>
        {pathname === '/' ? (
          <div className="bank-home-header">
            <div className="home-mode-toggle" aria-label="화면 모드">
              <span>일반</span>
              <button disabled type="button">쉬운홈</button>
            </div>
            <div className="header-actions">
              <button className="header-icon" aria-label="모바일 신분증" disabled type="button"><IdCard aria-hidden="true" size={22} strokeWidth={2} /></button>
              <button className="header-icon" aria-label="AI 챗봇" disabled type="button"><Bot aria-hidden="true" size={22} strokeWidth={2} /></button>
              <button className="header-icon" aria-label="알림" disabled type="button"><Bell aria-hidden="true" size={22} strokeWidth={2} /></button>
              <Link className="header-icon" aria-label="전체 메뉴" to="/menu"><Menu aria-hidden="true" size={24} strokeWidth={2} /></Link>
            </div>
          </div>
        ) : isMenuHome ? (
          <div className="menu-shell-header">
            <div className="header-leading">
              <Link className="header-icon" aria-label="홈으로" to="/"><ChevronLeft aria-hidden="true" size={23} /></Link>
              <span className="menu-shell-user">고객님</span>
              <button className="menu-shell-logout" onClick={() => { signOut(); navigate('/login', { replace: true }); }} type="button">로그아웃</button>
            </div>
            <div className="header-actions">
              <button className="header-icon" aria-label="설정" disabled type="button"><Settings aria-hidden="true" size={20} /></button>
            </div>
          </div>
        ) : (
          <>
            <div className="header-leading">
              {!isBankArea && <button className="header-icon" aria-label="뒤로가기" onClick={goBack} type="button"><span aria-hidden="true">‹</span></button>}
              <Link className="app-brand" to="/" aria-label="우리WON뱅킹 홈으로">
                <span className="woori-symbol" aria-hidden="true">W</span><span>{title}</span>
              </Link>
            </div>
            <div className="header-actions">
              {isBankArea && <>
                <Link className="header-icon" aria-label="메뉴 검색" to="/menu/search"><Search aria-hidden="true" size={21} /></Link>
                <button className="header-icon" aria-label="알림" disabled type="button"><Bell aria-hidden="true" size={21} /></button>
                <Link className="header-icon" aria-label="전체 메뉴" to="/menu"><Menu aria-hidden="true" size={24} /></Link>
              </>}
              {!isBankArea && isPaydayArea && (
                <button className="header-icon" aria-label="닫기" onClick={goBack} type="button"><span aria-hidden="true">×</span></button>
              )}
              {!isBankArea && !isPaydayArea && (
                <button className="header-icon" aria-label="로그아웃" onClick={() => { signOut(); navigate('/login', { replace: true }); }} type="button"><span aria-hidden="true">↪</span></button>
              )}
            </div>
          </>
        )}
      </header>
      <main className={pathname === '/' ? 'app-main app-main--home' : isMenuHome ? 'app-main app-main--menu' : isBankArea ? 'app-main app-main--bank' : pathname === '/payday/intro' ? 'app-main app-main--brand' : 'app-main app-main--flow'}><Outlet /></main>
      {pathname === '/' && (
        <nav className="app-nav" aria-label="주 메뉴">
          <button disabled type="button"><ShoppingBag aria-hidden="true" size={24} strokeWidth={2} />상품</button>
          <button disabled type="button"><ChartPie aria-hidden="true" size={24} strokeWidth={2} />자산·소비</button>
          <Link className={pathname === '/' ? 'active' : ''} to="/" aria-current={pathname === '/' ? 'page' : undefined}><House aria-hidden="true" fill={pathname === '/' ? 'currentColor' : 'none'} size={24} strokeWidth={2} />홈</Link>
          <button disabled type="button"><ChartNoAxesCombined aria-hidden="true" size={24} strokeWidth={2} />주식</button>
          <button disabled type="button"><Smile aria-hidden="true" size={24} strokeWidth={2} />혜택</button>
        </nav>
      )}
    </div>
  );
}
