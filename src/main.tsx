import { StrictMode, useEffect, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';
import './styles/payday.css';
const previewPath = window.location.pathname.replace(/\/$/, '');
const dashboardPreview = import.meta.env.DEV && previewPath === '/preview/dashboard';
const teamPreview = import.meta.env.DEV && (previewPath === '/preview/salary' || dashboardPreview);
const salaryOnly = teamPreview && new URLSearchParams(window.location.search).get('part') === 'salary';
const PREVIEW_WIDTH = 390;
const PREVIEW_HEIGHT = 844;

function fitPreview() {
  return Math.min(1, Math.max(1, window.innerWidth - 32) / PREVIEW_WIDTH, Math.max(1, window.innerHeight - 32) / PREVIEW_HEIGHT);
}

function PhonePreview() {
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
    {window.self === window.top &&
    !window.matchMedia('(display-mode: standalone)').matches &&
    window.matchMedia('(min-width: 431px) and (pointer: fine)').matches ? (
      <PhonePreview />
    ) : (
      <App teamPreview={teamPreview} salaryOnly={salaryOnly} dashboardPreview={dashboardPreview} />
    )}
  </StrictMode>,
);
