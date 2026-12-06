import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';
import './styles/payday.css';
const teamPreview =
  import.meta.env.DEV &&
  window.location.pathname.replace(/\/$/, '') === '/preview/salary';
const salaryOnly = teamPreview && new URLSearchParams(window.location.search).get('part') === 'salary';
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {import.meta.env.DEV &&
    window.self === window.top &&
    window.matchMedia('(min-width: 431px) and (pointer: fine)').matches ? (
      <main className="phone-preview-stage">
        <iframe data-payday-phone-frame title="페이데이 휴대폰 미리보기" src={window.location.href} />
      </main>
    ) : (
      <App teamPreview={teamPreview} salaryOnly={salaryOnly} />
    )}
  </StrictMode>,
);
