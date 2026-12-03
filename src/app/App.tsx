import { SalaryArrival, useSalaryEvent, type SubscribeSalary } from '../features/salary/SalaryArrival';
import { SalaryJourney } from '../features/allocation/SalaryJourney';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { PaydayShell } from '../components/layout/PaydayShell';
import { AppShell } from '../components/layout/AppShell';
import { LoginPage } from '../features/auth/LoginPage';
import { BankHomePage } from '../features/home/BankHomePage';
import { MenuPage, MenuSearchPage } from '../features/menu/MenuPage';
import { ConsentDetailPage, ConsentFlow, ConsentListPage } from '../features/payday/ConsentFlow';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { SessionContext } from './SessionContext';
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false }, mutations: { retry: false } } });
function SalaryLanding({ onEnter }: { onEnter: () => void }) {
  useEffect(onEnter, [onEnter]);
  return <Navigate to="/payday" replace />;
}
export function App({ subscribeSalary }: { subscribeSalary?: SubscribeSalary } = {}) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [returnToSalary, setReturnToSalary] = useState(() => window.location.pathname === '/payday');
  const salaryEvent = useSalaryEvent(isAuthenticated ? subscribeSalary : undefined);
  const signIn = () => setIsAuthenticated(true);
  const signOut = () => { setReturnToSalary(false); setIsAuthenticated(false); };

  return (
    <SessionContext.Provider value={{ isAuthenticated, signIn, signOut }}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
            <Route element={<AppShell />}>
              <Route index element={returnToSalary && isAuthenticated ? <SalaryLanding onEnter={() => setReturnToSalary(false)} /> : <BankHomePage />} />
              <Route path="products" element={<Navigate to="/" replace />} />
              <Route path="assets" element={<Navigate to="/" replace />} />
              <Route path="stocks" element={<Navigate to="/" replace />} />
              <Route path="benefits" element={<Navigate to="/" replace />} />
              <Route path="easy-mode" element={<Navigate to="/" replace />} />
              <Route path="mobile-id" element={<Navigate to="/" replace />} />
              <Route path="assistant" element={<Navigate to="/" replace />} />
              <Route path="notifications" element={<Navigate to="/" replace />} />
              <Route path="menu" element={<MenuPage />} />
              <Route path="menu/search" element={<MenuSearchPage />} />
              <Route path="payday/consent" element={<ConsentFlow />}>
                <Route index element={<ConsentListPage />} />
                <Route path=":consentId" element={<ConsentDetailPage />} />
              </Route>
              <Route path="*" element={<PlaceholderPage title="페이지를 찾을 수 없어요" />} />
            </Route>
            <Route element={isAuthenticated ? <PaydayShell /> : <Navigate to="/login" replace />}>
              <Route path="payday/intro" element={<PlaceholderPage title="페이데이 소개" />} />
              <Route path="onboarding" element={<PlaceholderPage title="첫 이용 설정" />} />
              <Route path="payday" element={<SalaryJourney key={salaryEvent?.id} event={salaryEvent} />} />
              <Route path="allocation" element={<SalaryJourney key={salaryEvent?.id} event={salaryEvent} />} />
              <Route path="allocation/meeting" element={<SalaryJourney key={salaryEvent?.id} event={salaryEvent} />} />
              <Route path="allocation/plan" element={<SalaryJourney key={salaryEvent?.id} event={salaryEvent} />} />
              <Route path="execution" element={<SalaryJourney key={salaryEvent?.id} event={salaryEvent} />} />
              <Route path="dashboard" element={<><SalaryArrival event={salaryEvent} /><PlaceholderPage title="대시보드" /></>} />
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
