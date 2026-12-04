import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useState } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { LoginRoute, RequireAuth } from './RequireAuth';
import { BankHomePage } from '../features/home/BankHomePage';
import { MenuPage, MenuSearchPage } from '../features/menu/MenuPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { AssetOverviewPage } from '../features/onboarding/AssetOverviewPage';
import { PayrollSetupPage } from '../features/onboarding/PayrollSetupPage';
import { ConsentDetailPage, ConsentFlow, ConsentListPage } from '../features/payday/ConsentFlow';
import { InstitutionConnectPage } from '../features/payday/connect/InstitutionConnectPage';
import { PaydayIntroPage } from '../features/payday/PaydayIntroPage';
import { PaydayTourPage } from '../features/payday/PaydayTourPage';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { SessionContext } from './SessionContext';
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false }, mutations: { retry: false } } });
export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const signIn = () => setIsAuthenticated(true);
  const signOut = () => setIsAuthenticated(false);

  return (
    <SessionContext.Provider value={{ isAuthenticated, signIn, signOut }}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
              <Route index element={<BankHomePage />} />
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
              <Route path="payday/intro" element={<PaydayIntroPage />} />
              <Route path="payday/tour" element={<PaydayTourPage />} />
              <Route path="payday/consent" element={<ConsentFlow />}>
                <Route index element={<ConsentListPage />} />
                <Route path=":consentId" element={<ConsentDetailPage />} />
              </Route>
              <Route path="payday/connect" element={<InstitutionConnectPage />} />
              <Route path="onboarding" element={<AssetOverviewPage />} />
              <Route path="onboarding/setup" element={<PayrollSetupPage />} />
              <Route path="payday" element={<PlaceholderPage title="월급 배분 시작" />} />
              <Route path="allocation" element={<PlaceholderPage title="AI 배분안" />} />
              <Route path="execution" element={<PlaceholderPage title="계획 실행" />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="*" element={<PlaceholderPage title="페이지를 찾을 수 없어요" />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
