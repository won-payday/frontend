import { StrictMode, Suspense, lazy, useEffect, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { takeJudgeInvite } from './app/judgeInvite';
import './styles/global.css';
import './styles/payday.css';
// QR 자격은 iframe src에 복사되기 전에 최상위 문서에서 제거한다.
const initialJudgeInvite = takeJudgeInvite(window);
const previewPath = window.location.pathname.replace(/\/$/, '');
// 실제 운영 콘솔은 배포 승인 플래그가 있을 때만 독립 문서로 진입한다.
const adminPath = previewPath === '/admin';
const AdminLive = adminPath && import.meta.env.VITE_ADMIN_CONSOLE_ENABLED === 'true'
  ? lazy(() => import('./features/admin/AdminConsoleLive'))
  : null;
// 개발용 시안은 실제 API와 완전히 분리한다.
const AdminPreview = import.meta.env.DEV && previewPath === '/preview/admin'
  ? lazy(() => import('./features/admin/AdminConsolePreview'))
  : null;
const dashboardPreview = import.meta.env.DEV && previewPath === '/preview/dashboard';
const teamPreview = import.meta.env.DEV && (previewPath === '/preview/salary' || dashboardPreview);
const salaryOnly = teamPreview && new URLSearchParams(window.location.search).get('part') === 'salary';
const PREVIEW_WIDTH = 390;
const PREVIEW_HEIGHT = 844;

function fitPreview() {
  return Math.min(1, Math.max(1, window.innerWidth - 32) / PREVIEW_WIDTH, Math.max(1, window.innerHeight - 32) / PREVIEW_HEIGHT);
}

function PhonePreview() {
  if (initialJudgeInvite !== null) return <App initialJudgeInvite={initialJudgeInvite} />;
  return <PhoneFrame />;
}

function PhoneFrame() {
  const [scale, setScale] = useState(fitPreview);
  const [source] = useState(() => window.location.href);
  useEffect(() => {
    const resize = () => setScale(fitPreview());
    window.addEventListener('resize', resize);
    resize();
    return () => window.removeEventListener('resize', resize);
  }, []);
  return <main className="phone-preview-stage">
    <iframe data-payday-phone-frame title="페이데이 휴대폰 화면" src={source} style={{ '--preview-scale': scale } as CSSProperties} />
  </main>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {adminPath ? (
      AdminLive ? <Suspense fallback={<p role="status">운영 콘솔을 불러오는 중이에요.</p>}><AdminLive/></Suspense>
        : <main><h1>운영 콘솔 비활성 상태</h1><p>승인된 배포 환경에서 이용해 주세요.</p></main>
    ) : AdminPreview ? (
      <Suspense fallback={<p role="status">운영 콘솔 시안을 불러오는 중이에요.</p>}><AdminPreview /></Suspense>
    ) : window.self === window.top &&
    !window.matchMedia('(display-mode: standalone)').matches &&
    window.matchMedia('(min-width: 431px) and (pointer: fine)').matches ? (
      <PhonePreview />
    ) : (
      <App initialJudgeInvite={initialJudgeInvite} teamPreview={teamPreview} salaryOnly={salaryOnly} dashboardPreview={dashboardPreview} />
    )}
  </StrictMode>,
);
