import { PaydayLogo } from '../brand/PaydayLogo';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Bot, ChartPie, ChevronLeft, House, IdCard, Menu, Search, Settings, ShoppingBag } from 'lucide-react';
import { PaydayHomeLink } from './PaydayHomeLink';
import { useSession } from '../../app/SessionContext';
import { MenuUserLabel } from './MenuUserLabel';
import { DemoExperienceSettings } from '../../app/DemoModeNotice';

/** 하단 탭 '주식' 아이콘: 둥근 사각형 안의 상승 꺾은선 (lucide와 같은 24px·선 2px·currentColor) */
function StockTabIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M7 15.5l3.5-3.5 3 2.5L17 9" />
    </svg>
  );
}

/** 하단 탭 '혜택' 아이콘: 짧은 더듬이 두 개가 달린 웃는 캐릭터 얼굴 */
function BenefitTabIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 21v-6a8 8 0 0 1 16 0v6" />
      <path d="M9 7.6 8.2 4.4M15 7.6l.8-3.2" />
      <circle cx="8" cy="3.4" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="16" cy="3.4" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9.3" cy="14.2" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="14.2" r="1.15" fill="currentColor" stroke="none" />
      <path d="M10 17.4c1.2 1 2.8 1 4 0" />
    </svg>
  );
}

export function AppShell() {
  const { signOut, publicDemo } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  const isBankArea = pathname === '/' || pathname.startsWith('/menu');
  const isMenuHome = pathname === '/menu';
  const isMenuSearch = pathname === '/menu/search';
  const isPaydayArea = pathname.startsWith('/payday') || pathname.startsWith('/onboarding') || pathname === '/dashboard';
  const title = isPaydayArea ? '우리WON 페이데이' : '우리WON뱅킹';

  function goBack() {
    if (pathname === '/menu/search') navigate('/menu');
    else if (pathname.startsWith('/payday/consent/')) navigate('/payday/consent');
    else if (pathname === '/payday/consent' || pathname === '/payday/entry') navigate('/payday/tour');
    else if (pathname === '/payday/tour') navigate('/payday/intro');
    else if (pathname === '/payday/connect') navigate('/payday/consent');
    else if (pathname === '/onboarding') navigate('/payday/connect');
    else if (pathname === '/onboarding/setup') navigate('/onboarding');
    else if (pathname === '/dashboard') navigate('/menu');
    else if (pathname === '/payday/intro') navigate('/menu');
    else navigate('/');
  }

  return (
    <div className={isMenuSearch ? "app-shell app-shell--search" : "app-shell"}>
      {!isMenuSearch && <header className={pathname === '/' ? 'app-header app-header--home' : isPaydayArea ? 'app-header app-header--payday' : 'app-header'}>
        {pathname === '/' ? (
          <div className="bank-home-header">
            <div className="home-mode-toggle" aria-label="화면 모드">
              <span>일반홈</span>
              <button disabled type="button">쉬운</button>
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
              <MenuUserLabel />
              {!publicDemo && <button className="menu-shell-logout" onClick={() => { signOut(); navigate('/login', { replace: true }); }} type="button">로그아웃</button>}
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
                {isPaydayArea ? <PaydayLogo variant="symbol" decorative /> : <span className="woori-symbol" aria-hidden="true">W</span>}<span>{title}</span>
              </Link>
            </div>
            <div className="header-actions">
              {isBankArea && <>
                <Link className="header-icon" aria-label="메뉴 검색" to="/menu/search"><Search aria-hidden="true" size={21} /></Link>
                <button className="header-icon" aria-label="알림" disabled type="button"><Bell aria-hidden="true" size={21} /></button>
                <Link className="header-icon" aria-label="전체 메뉴" to="/menu"><Menu aria-hidden="true" size={24} /></Link>
              </>}
              {!isBankArea && isPaydayArea && (
                <PaydayHomeLink />
              )}
              {!publicDemo && !isBankArea && !isPaydayArea && (
                <button className="header-icon" aria-label="로그아웃" onClick={() => { signOut(); navigate('/login', { replace: true }); }} type="button"><span aria-hidden="true">↪</span></button>
              )}
            </div>
          </>
        )}
      </header>}
      <main className={pathname === '/' ? 'app-main app-main--home' : isMenuHome ? 'app-main app-main--menu' : isMenuSearch ? 'app-main app-main--search' : isBankArea ? 'app-main app-main--bank' : pathname === '/payday/intro' ? 'app-main app-main--brand' : 'app-main app-main--flow'}>
        <Outlet />
        {isMenuHome && publicDemo && <DemoExperienceSettings onReset={signOut} />}
      </main>
      {pathname === '/' && (
        <nav className="app-nav" aria-label="주 메뉴">
          <button disabled type="button"><ShoppingBag aria-hidden="true" size={24} strokeWidth={2} />상품</button>
          <button disabled type="button"><ChartPie aria-hidden="true" size={24} strokeWidth={2} />자산·소비</button>
          <Link className={pathname === '/' ? 'active' : ''} to="/" aria-current={pathname === '/' ? 'page' : undefined}><House aria-hidden="true" fill={pathname === '/' ? 'currentColor' : 'none'} size={24} strokeWidth={2} />홈</Link>
          <button disabled type="button"><StockTabIcon />주식</button>
          <button disabled type="button"><BenefitTabIcon />혜택</button>
        </nav>
      )}
    </div>
  );
}
