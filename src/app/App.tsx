import { PaydayShell } from '../components/layout/PaydayShell';
import { SalaryJourney } from '../features/allocation/SalaryJourney';
import type { AppliedPlan } from '../features/execution/ExecutionFlow';
import {
  SalaryArrival,
  useSalaryEvent,
  type SubscribeSalary,
  type SalaryEvent,
} from '../features/salary/SalaryArrival';
import { salary } from '../features/allocation/demo';
import { useEffect } from 'react';
import { DdayCard } from '../features/dashboard/PaydayTopCard';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { createMockDashboardService } from '../features/dashboard/mockDashboardService';
import { appliedDashboardService } from '../features/dashboard/appliedDashboardService';
import { AssetOverviewPage } from '../features/onboarding/AssetOverviewPage';
import { PayrollSetupPage } from '../features/onboarding/PayrollSetupPage';
import { InstitutionConnectPage } from '../features/payday/connect/InstitutionConnectPage';
import { PaydayIntroPage } from '../features/payday/PaydayIntroPage';
import { PaydayTourPage } from '../features/payday/PaydayTourPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  BrowserRouter,
  MemoryRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import { useMemo, useState } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { BankHomePage } from '../features/home/BankHomePage';
import { MenuPage, MenuSearchPage } from '../features/menu/MenuPage';
import {
  ConsentDetailPage,
  ConsentFlow,
  ConsentListPage,
} from '../features/payday/ConsentFlow';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { LoginRoute, RequireAuth } from './RequireAuth';
import { SessionContext } from './SessionContext';
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});
function PreviewDashboard({
  event,
  plan,
  onArrival,
}: {
  event: SalaryEvent | null;
  plan: AppliedPlan | null;
  onArrival: (event: SalaryEvent) => void;
}) {
  useEffect(() => {
    if (event) return;
    const timer = window.setTimeout(
      () => onArrival({ id: 'P01-SAL-20261125', salary }),
      4000,
    );
    return () => window.clearTimeout(timer);
  }, [event, onArrival]);
  const service = useMemo(
    () =>
      plan
        ? appliedDashboardService(plan)
        : createMockDashboardService({ scenario: event ? 'payday' : 'first' }),
    [event, plan],
  );
  return (
    <DashboardPage
      key={event?.id ?? 'first'}
      service={service}
      integrated
      top={
        !plan && (
          <SalaryArrival event={event}>
            <DdayCard today="2026-11-24" nextPaydayDate="2026-11-25" />
          </SalaryArrival>
        )
      }
    />
  );
}
export function App({
  teamPreview = false,
  subscribeSalary,
}: { teamPreview?: boolean; subscribeSalary?: SubscribeSalary } = {}) {
  const Router = teamPreview ? MemoryRouter : BrowserRouter;
  const [event, setEvent] = useState<SalaryEvent | null>(null);
  const [plan, setPlan] = useState<AppliedPlan | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const liveEvent = useSalaryEvent(
    isAuthenticated && !teamPreview ? subscribeSalary : undefined,
  );
  const journey = (
    <SalaryJourney
      event={teamPreview ? event : liveEvent}
      preview={teamPreview}
      previewPlan={plan}
      onPreviewSave={setPlan}
    />
  );
  const signIn = () => setIsAuthenticated(true);
  const signOut = () => {
    setIsAuthenticated(false);
    setEvent(null);
    setPlan(null);
    queryClient.clear();
  };

  return (
    <SessionContext.Provider value={{ isAuthenticated, signIn, signOut }}>
      <QueryClientProvider client={queryClient}>
        <Router>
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
                <Route
                  path="notifications"
                  element={<Navigate to="/" replace />}
                />
                <Route path="menu" element={<MenuPage />} />
                <Route path="menu/search" element={<MenuSearchPage />} />
                <Route path="payday/intro" element={<PaydayIntroPage />} />
                <Route path="payday/tour" element={<PaydayTourPage />} />
                <Route path="payday/consent" element={<ConsentFlow />}>
                  <Route index element={<ConsentListPage />} />
                  <Route path=":consentId" element={<ConsentDetailPage />} />
                </Route>
                <Route
                  path="payday/connect"
                  element={<InstitutionConnectPage />}
                />
                <Route path="onboarding" element={<AssetOverviewPage />} />
                <Route path="onboarding/setup" element={<PayrollSetupPage />} />
                <Route
                  path="*"
                  element={<PlaceholderPage title="페이지를 찾을 수 없어요" />}
                />
              </Route>
              <Route element={<PaydayShell />}>
                <Route
                  path="dashboard"
                  element={
                    teamPreview ? (
                      <PreviewDashboard
                        event={event}
                        plan={plan}
                        onArrival={setEvent}
                      />
                    ) : (
                      <DashboardPage
                        top={liveEvent && <SalaryArrival event={liveEvent} />}
                      />
                    )
                  }
                />
                {[
                  'payday',
                  'allocation',
                  'allocation/meeting',
                  'allocation/plan',
                  'execution',
                ].map((path) => (
                  <Route key={path} path={path} element={journey} />
                ))}
              </Route>
            </Route>
          </Routes>
        </Router>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
