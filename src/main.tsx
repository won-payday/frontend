import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { lazy, Suspense } from 'react';
import './styles/global.css';
import './styles/payday.css';
const teamPreview = import.meta.env.DEV && window.location.pathname.replace(/\/$/, '') === '/preview/salary';
const SalaryPreview =
  import.meta.env.DEV &&
  teamPreview && new URLSearchParams(window.location.search).get('part') === 'salary'
    ? lazy(() => import('./features/salary/SalaryPreview'))
    : null;
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {SalaryPreview ? (
      <Suspense fallback={null}>
        <SalaryPreview />
      </Suspense>
    ) : (
      <App teamPreview={teamPreview} />
    )}
  </StrictMode>,
);
