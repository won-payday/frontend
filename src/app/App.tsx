import { LiveSalaryPage } from '../features/salary/LiveSalaryPage';
import { LiveExecutionPage, LiveRunPage } from '../features/allocation/LiveFlow';
import { apiDashboardService as configuredDashboard } from '../api/dashboard';
import { apiOnboardingService } from '../api/onboarding';
import { apiSyncService } from '../api/sync';
import { RequestIndicator } from '../components/ui/RequestIndicator';
import { LoadingState } from '../components/ui/LoadingState';
import { RouteLoadingOverlay } from '../components/ui/RouteLoadingOverlay';
import { PushNavigation, PushNotifications } from '../pwa/PushNotifications';
import { revokePushDevice } from '../pwa/pushDevice';
import { PaydayShell } from '../components/layout/PaydayShell';
import { SalaryJourney } from '../features/allocation/SalaryJourney';
import type { AppliedPlan } from '../features/execution/ExecutionFlow';
import {
  SalaryArrival,
  useSalaryEvent,
  type SubscribeSalary,
  type SalaryEvent,
} from '../features/salary/SalaryArrival';
import { defaultFixedLiving, salary } from '../features/allocation/demo';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { PayrollSettings } from '../api/onboarding';
import { firstCycleFixedLiving, nextDemoPayday, scheduledPayday } from '../features/onboarding/demoSchedule';
import { DdayCard } from '../features/dashboard/PaydayTopCard';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { createMockDashboardService, readDashboardScenario } from '../features/dashboard/mockDashboardService';
import { SalaryDashboard } from '../features/salary/SalaryPreview';
import { AssetOverviewPage } from '../features/onboarding/AssetOverviewPage';
import { PayrollSetupPage } from '../features/onboarding/PayrollSetupPage';
import { InstitutionConnectPage } from '../features/payday/connect/InstitutionConnectPage';
import { apiActivity, setApiSession } from '../api/client';
import { clearDevBearerSession, logoutBrowserSession, rememberDevBearerSession, restoreBrowserSession, type LoginData } from '../api/auth';
import { PaydayEntryPage } from '../features/payday/PaydayEntryPage';
import { PaydayIntroPage } from '../features/payday/PaydayIntroPage';
import { PaydayTourPage } from '../features/payday/PaydayTourPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMockHomeAccounts } from '../features/onboarding/mockOnboardingService';
import { createMockSyncService } from '../features/payday/connect/mockSyncService';
import { syncScopes } from '../features/demo/publicScenario';
import { getDocumentMode, getRouterWindow } from './serviceMode';
import { readDemoIdentity, resetDemoStorage } from './demoSession';
import { JudgeEntry } from './JudgeEntry';
import {
  BrowserRouter,
  MemoryRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { BankHomePage } from '../features/home/BankHomePage';
import { MenuPage, MenuSearchPage } from '../features/menu/MenuPage';
import {
  ConsentDetailPage,
  ConsentFlow,
  ConsentListPage,
} from '../features/payday/ConsentFlow';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { SignupPage } from '../features/auth/SignupPage';
import { LoginRoute, RequireAuth } from './RequireAuth';
import { SessionContext } from './SessionContext';
import { isLogoutPending, markLogoutPending } from './logoutPending';
import { clearRunReferences } from '../features/allocation/runReference';
// 공유 저장소에는 인증 변경 신호만 남긴다. 고객 ID·토큰·금융정보는 저장하지 않는다.
const SESSION_CHANGE_KEY = 'payday-session-changed';
function announceSessionChange() {
  try { localStorage.setItem(SESSION_CHANGE_KEY, crypto.randomUUID()); } catch { /* storage unavailable */ }
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}
function PreviewDashboard({
  event,
  plan,
  onArrival,
  salaryOnly,
  settings,
}: {
  event: SalaryEvent | null;
  plan: AppliedPlan | null;
  settings: PayrollSettings | null;
  salaryOnly: boolean;
  onArrival: (event: SalaryEvent) => void;
}) {
  useEffect(() => {
    if (event) return;
    if (settings && (settings.employer !== salary.employer ||
      scheduledPayday(2026, 11, settings.payday ?? 25) !== '2026-11-25')) return;
    const timer = window.setTimeout(
      () => onArrival({ id: 'P01-SAL-20261125', salary }),
      4000,
    );
    return () => window.clearTimeout(timer);
  }, [event, onArrival, settings]);
  const service = useMemo(
    () => createMockDashboardService({ scenario: event ? 'payday' : 'first', payroll: settings ?? undefined }),
    [event, settings],
  );
  if (plan || salaryOnly) return <SalaryDashboard event={event} plan={plan} nextPayday={nextDemoPayday('2026-11-25', settings?.payday ?? 25)} />;
  return (
    <DashboardPage
      preview
      key={event?.id ?? 'first'}
      service={service}
      top={
        !plan && (
          <SalaryArrival event={event}>
            <DdayCard today="2026-11-24" nextPaydayDate={nextDemoPayday('2026-11-24', settings?.payday ?? 25)} />
          </SalaryArrival>
        )
      }
    />
  );
}
function ApiRequestIndicator() {
  const pending = useSyncExternalStore(apiActivity.subscribe, apiActivity.isPending);
  const executionPending = useSyncExternalStore(apiActivity.subscribe, apiActivity.isExecutionPending);
  return pending ? <RequestIndicator blocking={executionPending} /> : null;
}

type AppProps = { salaryOnly?: boolean; teamPreview?: boolean; subscribeSalary?: SubscribeSalary; dashboardPreview?: boolean; initialJudgeInvite?: string | null };

export function App(props: AppProps = {}) {
  // 진입 문서의 모드를 고정한다. 다른 모드로 전환할 때는 새 문서를 열어야 한다.
  const routerWindow = getRouterWindow();
  const [mode] = useState(() => getDocumentMode(routerWindow.location.pathname));
  useEffect(() => {
    // Prevent native image dragging without blocking text selection or touch scrolling.
    const preventImageDrag = (event: DragEvent) => {
      const target = event.target;
      if (target instanceof HTMLImageElement &&
          target.closest('.app-shell, .payday-shell, .login-page, .signup-page')) {
        event.preventDefault();
      }
    };
    document.addEventListener('dragstart', preventImageDrag);
    return () => document.removeEventListener('dragstart', preventImageDrag);
  }, []);
  return <ServiceApp {...props} publicDemo={mode === 'demo'} judge={mode === 'judge'} routerWindow={routerWindow} />;
}

function ServiceApp({
  teamPreview: developerPreview = false,
  subscribeSalary,
  salaryOnly = false,
  dashboardPreview = false,
  publicDemo,
  judge,
  routerWindow,
}: AppProps & { publicDemo: boolean; judge: boolean; routerWindow: Window }) {
  const teamPreview = publicDemo || developerPreview;
  const Router = developerPreview && !publicDemo ? MemoryRouter : BrowserRouter;
  const [pushSettingsHost, setPushSettingsHost] = useState<HTMLDivElement | null>(null);
  const [queryClient] = useState(createQueryClient);
  const [demoIdentity] = useState(() => publicDemo ? readDemoIdentity() : undefined);
  // 공개 체험은 개발용 전역 Mock 상태를 공유하지 않고 이 App에서만 사용한다.
  const mockOnboarding = publicDemo ? apiOnboardingService : undefined;
  const mockSync = useMemo(() => publicDemo ? createMockSyncService({ successScopes: syncScopes() }) : undefined, [publicDemo]);
  const mockHomeAccounts = useMemo(() => mockOnboarding ? createMockHomeAccounts(mockOnboarding) : undefined, [mockOnboarding]);
  const directDashboard = import.meta.env.DEV && developerPreview && !publicDemo && dashboardPreview;
  const previewScenario = new URLSearchParams(window.location.search).get('mock');
  const [event, setEvent] = useState<SalaryEvent | null>(null);
  const directService = useMemo(() => {
    const scenario = previewScenario === 'waiting' ? 'first' : previewScenario && !['zero', 'unknown', 'low'].includes(previewScenario) ? readDashboardScenario(new URLSearchParams({ mock: previewScenario }).toString(), 'existing') : 'existing';
    const service = createMockDashboardService({ scenario });
    if (previewScenario === 'waiting') return { ...service, getSalary: async (id: string, signal?: AbortSignal, includeRecommendation?: boolean) => {
      const detail = await service.getSalary(id, signal, includeRecommendation);
      if (!signal?.aborted && detail.eligibility === 'ELIGIBLE' && detail.selectableMaxKrw !== null) setEvent({ id, salary: { employer: detail.employerLabel, creditedDate: detail.creditedDate, amount: detail.amountKrw, available: detail.selectableMaxKrw } });
      return detail;
    } };
    if (previewScenario !== 'zero' && previewScenario !== 'unknown' && previewScenario !== 'low') return service;
    return { ...service, getSalary: async (id: string, signal?: AbortSignal, includeRecommendation?: boolean) => ({ ...(await service.getSalary(id, signal, includeRecommendation)), allocationRecommended: false, allocationRecommendationStatus: previewScenario === 'unknown' ? 'UNCONFIRMED' as const : 'BELOW_THRESHOLD' as const, selectableMaxKrw: previewScenario === 'zero' ? 0 : previewScenario === 'low' ? 400000 : null, eligibility: previewScenario === 'zero' ? 'UNAVAILABLE' as const : previewScenario === 'low' ? 'ELIGIBLE' as const : 'UNCONFIRMED' as const }) };
  }, [previewScenario]);
  useEffect(() => {
    if (!directDashboard || previewScenario === 'waiting') return;
    let cancelled = false;
    void directService.getDashboard().then(async (home) => {
      const id = home.currentSalaryId ?? home.availableSalaryId;
      if (!id) return;
      const detail = await directService.getSalary(id);
      if (!cancelled && detail.eligibility === 'ELIGIBLE' && detail.selectableMaxKrw !== null) {
        setEvent({ id, salary: { employer: detail.employerLabel, creditedDate: detail.creditedDate, amount: detail.amountKrw, available: detail.selectableMaxKrw } });
      }
    });
    return () => { cancelled = true; };
  }, [directDashboard, directService, previewScenario]);
  const [plan, setPlan] = useState<AppliedPlan | null>(null);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);
  const [fixedLiving, setFixedLiving] = useState(defaultFixedLiving);
  const startAtSalary = import.meta.env.DEV && developerPreview && !publicDemo && (salaryOnly || directDashboard);
  const [session, setSession] = useState<LoginData | true | null>(publicDemo || startAtSalary ? true : null);
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);
  const [otherSession, setOtherSession] = useState(false);
  const [judgeLoggedOut, setJudgeLoggedOut] = useState(false);
  const [judgeReview, setJudgeReview] = useState(false);
  const previousJudgeOwner = useRef<string | undefined>(undefined);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [expiryNoticeAcknowledged, setExpiryNoticeAcknowledged] = useState(false);
  const acknowledgeExpiryNotice = useCallback(() => setExpiryNoticeAcknowledged(true), []);
  const sessionOwner = useRef<string | undefined>(undefined);
  const [expiredUserId, setExpiredUserId] = useState<string>();
  const [restoring, setRestoring] = useState(!teamPreview);
  const [restoreError, setRestoreError] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const initialRouteChecked = useRef(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const isAuthenticated = session !== null;
  const liveEvent = useSalaryEvent(
    isAuthenticated && !teamPreview ? subscribeSalary : undefined,
  );

  const journey = (
    <SalaryJourney
      event={teamPreview ? event : liveEvent}
      fixedLiving={fixedLiving}
      preview={teamPreview}
      remainingMode={directDashboard && previewScenario !== 'payday'}
      previewPlan={plan}
      onPreviewSave={setPlan}
    />
  );
  const clearSession = useCallback((preserveExpiryNotice = false) => {
    if (!publicDemo) {
      clearDevBearerSession();
      setApiSession(null);
    }
    sessionOwner.current = undefined;
    setExpiredUserId(undefined);
    setSession(null);
    if (!preserveExpiryNotice) {
      setSessionExpired(false);
      setExpiryNoticeAcknowledged(false);
    }
    setEvent(null);
    setPlan(null);
    setSettings(null);
    setFixedLiving(defaultFixedLiving);
    void queryClient.cancelQueries();
    queryClient.clear();
  }, [publicDemo, queryClient]);

  const expireSession = useCallback(() => {
    const owner = sessionOwner.current;
    clearSession();
    setExpiredUserId(owner);
    setSessionExpired(true);
  }, [clearSession]);

  const restoreSession = useCallback((next?: LoginData) => {
    if (next) setApiSession({ accessToken: next.accessToken, onExpired: expireSession });
    sessionOwner.current = next?.user.id;
    setSession(next ?? true);
    setSessionExpired(false);
    setExpiryNoticeAcknowledged(false);
    setExpiredUserId(undefined);
  }, [expireSession]);

  const signIn = useCallback((next?: LoginData) => {
    if (publicDemo) return;
    if (next && sessionOwner.current !== next.user.id) {
      clearRunReferences();
      clearSession();
    }
    if (!teamPreview) rememberDevBearerSession(next);
    restoreSession(next);
    if (!teamPreview && next?.tokenType === 'Cookie') announceSessionChange();
  }, [clearSession, restoreSession, teamPreview, publicDemo]);

  const discardInvite = useCallback(() => {
    setPendingInvite(null);
    setJudgeReview(false);
  }, []);
  const completeJudge = useCallback((next: LoginData) => {
    discardInvite();
    setJudgeLoggedOut(false);
    setOtherSession(false);
    routerWindow.history.replaceState(null, '', '/judge/');
    signIn(next);
  }, [discardInvite, routerWindow, signIn]);
  const switchJudge = useCallback(async () => {
    clearRunReferences();
    // 명시적인 계정 전환 시에만 이전 쿠키와 화면 상태를 정리한다.
    markLogoutPending(true);
    await logoutBrowserSession();
    markLogoutPending(false);
    clearSession();
    setOtherSession(false);
    setJudgeReview(false);
    previousJudgeOwner.current = undefined;
    announceSessionChange();
  }, [clearSession]);

  const resetDemo = () => {
    resetDemoStorage();
    void queryClient.cancelQueries();
    queryClient.clear();
    // PC에서는 바깥 문서까지 교체하여 진행 중인 Mock 요청과 상태를 폐기한다.
    routerWindow.location.replace('/demo/');
  };
  const signOut = () => {
    if (publicDemo) { resetDemo(); return; }
    if (judge) setJudgeLoggedOut(true);
    clearRunReferences();
    const pushSession = !teamPreview && session && session !== true ? session : null;
    if (teamPreview || !session || session === true || session.tokenType === 'Bearer') {
      clearSession();
      if (pushSession) void revokePushDevice(pushSession.accessToken, pushSession.user.id).catch(() => undefined);
      return;
    }
    // Hide financial content while the server clears the cookie. Do not silently
    // restore an authenticated screen if logout could not be confirmed.
    setRestoring(true);
    clearSession();
    markLogoutPending(true);
    const controller = new AbortController();
    let timeout: number | undefined;
    const cleanup = pushSession ? Promise.race([
      revokePushDevice(pushSession.accessToken, pushSession.user.id, controller.signal).catch(() => undefined),
      new Promise<void>(resolve => { timeout = window.setTimeout(() => { controller.abort(); resolve(); }, 4500); }),
    ]) : Promise.resolve();
    void cleanup.finally(() => window.clearTimeout(timeout)).then(() => logoutBrowserSession()).then(() => {
      markLogoutPending(false);
      announceSessionChange();
      setLogoutFailed(false);
      setRestoring(false);
    }).catch(() => {
      setLogoutFailed(true);
      setRestoreError(true);
      setRestoring(false);
    });
  };

  useEffect(() => {
    if (teamPreview) return;
    const controller = new AbortController();
    const pending = isLogoutPending();
    const restore = pending
      ? logoutBrowserSession().then(() => {
        markLogoutPending(false);
        announceSessionChange();
        return null;
      })
      : restoreBrowserSession(controller.signal, judge);
    void restore.then((next) => {
      if (controller.signal.aborted) return;
      if (!initialRouteChecked.current) {
        initialRouteChecked.current = true;
        // 최초 문서 진입은 홈을 경유한다. 이미 열린 SPA의 화면 이동 및 재인증은 건드리지 않는다.
        if (!judge && next && routerWindow.location.pathname !== '/') {
          routerWindow.history.replaceState(null, '', '/');
        }
      }
      if (judge) {
        const verified = next?.demoInvite === true && next.tokenType === 'Cookie';
        setOtherSession(Boolean(next && !verified));
        if (verified && next) {
          if (previousJudgeOwner.current && previousJudgeOwner.current !== next.user.id) setJudgeReview(true);
          restoreSession(next);
        }
        previousJudgeOwner.current = undefined;
      } else if (next) restoreSession(next);
      setRestoring(false);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setLogoutFailed(pending);
      setRestoreError(true);
      setRestoring(false);
    });
    return () => controller.abort();
  }, [teamPreview, restoreSession, restoreAttempt, routerWindow, judge]);

  useEffect(() => {
    if (teamPreview) return;
    function sessionChanged(event: StorageEvent) {
      if (event.key !== SESSION_CHANGE_KEY || !event.newValue || isLogoutPending()) return;
      // Bearer 인증은 탭별 독립 세션이다.
      if (session && session !== true && session.tokenType === 'Bearer') return;
      const hadOwner = Boolean(sessionOwner.current);
      if (judge) previousJudgeOwner.current = sessionOwner.current;
      clearRunReferences();
      clearSession(true);
      if (hadOwner) {
        setSessionExpired(true);
        setExpiryNoticeAcknowledged(false);
      }
      setRestoreError(false);
      setRestoring(true);
      setRestoreAttempt(value => value + 1);
    }
    window.addEventListener('storage', sessionChanged);
    return () => window.removeEventListener('storage', sessionChanged);
  }, [teamPreview, session, clearSession, judge]);

  useEffect(() => {
    if (publicDemo) return;
    return () => setApiSession(null);
  }, [publicDemo]);

  if (restoring) return <LoadingState fullscreen label="로그인 상태를 확인하고 있어요." />;
  if (restoreError) return (
    <main className="app-session-error" role="alert">
      <div className="status-panel"><p>{logoutFailed ? '로그아웃을 완료하지 못했어요.' : '인증 상태를 확인하지 못했어요.'}</p>
      <button type="button" onClick={() => {
        setRestoreError(false);
        setRestoring(true);
        if (logoutFailed) {
          void logoutBrowserSession().then(() => {
            markLogoutPending(false);
            announceSessionChange();
            setLogoutFailed(false);
            setRestoring(false);
          }).catch(() => {
            setRestoreError(true);
            setRestoring(false);
          });
        } else {
          setRestoreAttempt((value) => value + 1);
        }
      }} className="button button--primary">다시 시도</button></div>
    </main>
  );

  if (judge && (!isAuthenticated || pendingInvite !== null || judgeReview)) {
    return <JudgeEntry manual={judgeLoggedOut}
      existing={isAuthenticated ? 'judge' : otherSession ? 'other' : null}
      onDiscard={discardInvite} onComplete={completeJudge} onSwitch={switchJudge} />;
  }

  return (
    <SessionContext.Provider value={{ isAuthenticated, liveAuth: !teamPreview, publicDemo, sessionExpired, expiryNoticeAcknowledged, acknowledgeExpiryNotice, userId: publicDemo ? demoIdentity : session && session !== true ? session.user.id : undefined, expiredUserId, signIn, signOut }}>
      <QueryClientProvider client={queryClient}>
        <Router window={routerWindow} basename={publicDemo ? '/demo' : judge ? '/judge' : undefined} initialEntries={startAtSalary ? ['/dashboard'] : undefined}>
          {!teamPreview && <PushNavigation />}
          {!teamPreview && session && session !== true && <PushNotifications key={session.user.id} token={session.accessToken} userId={session.user.id} settingsHost={pushSettingsHost} />}
          <Routes>
            <Route path="/login" element={publicDemo ? <Navigate to="/" replace /> : <LoginRoute />} />
            <Route path="/signup" element={publicDemo ? <Navigate to="/" replace /> : <SignupPage />} />
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<BankHomePage mockAccounts={mockHomeAccounts} />} />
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
                <Route path="payday/intro" element={teamPreview && !publicDemo ? <PaydayIntroPage /> : <PaydayEntryPage key="intro" introduction={<PaydayIntroPage />} />} />
                <Route path="payday/tour" element={teamPreview && !publicDemo ? <PaydayTourPage /> : <PaydayEntryPage key="tour" introduction={<PaydayTourPage entryPath="/payday/entry" />} />} />
                <Route
                  path="payday/entry"
                  element={publicDemo || (session && session !== true)
                    ? <PaydayEntryPage />
                    : <Navigate to="/payday/intro" replace />}
                />
                <Route path="payday/consent" element={<ConsentFlow />}>
                  <Route index element={<ConsentListPage />} />
                  <Route path=":consentId" element={<ConsentDetailPage />} />
                </Route>
                <Route
                  path="payday/connect"
                  element={<InstitutionConnectPage service={teamPreview ? mockSync : apiSyncService} requireConsent={!teamPreview} />}
                />
                <Route path="onboarding" element={<AssetOverviewPage service={teamPreview ? mockOnboarding : apiOnboardingService} />} />
                <Route path="onboarding/setup" element={<PayrollSetupPage service={teamPreview ? mockOnboarding : apiOnboardingService} onComplete={(next, schedules) => {
                  setSettings(next);
                  if (teamPreview) setFixedLiving(firstCycleFixedLiving(schedules, nextDemoPayday('2026-11-25', next.payday ?? 25)));
                }} />} />
                <Route
                  path="*"
                  element={<PlaceholderPage title="페이지를 찾을 수 없어요" />}
                />
              </Route>
              <Route element={<PaydayShell pushSettingsRef={setPushSettingsHost} />}>
                <Route
                  path="dashboard"
                  element={
                    directDashboard ? (
                      plan ? <SalaryDashboard event={event} plan={plan} nextPayday={nextDemoPayday('2026-11-25', settings?.payday ?? 25)} /> : <DashboardPage preview service={directService} />
                    ) : publicDemo ? (
                      <DashboardPage service={configuredDashboard} />
                    ) : teamPreview ? (
                      <PreviewDashboard
                        event={event}
                        plan={plan}
                        settings={settings}
                        salaryOnly={startAtSalary}
                        onArrival={setEvent}
                      />
                    ) : (
                      <DashboardPage
                        useCurrentCalendarDate
                        service={configuredDashboard}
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
                  <Route key={path} path={path} element={teamPreview && !publicDemo ? journey : path === 'payday' ? <LiveSalaryPage /> : path === 'execution' ? <LiveExecutionPage /> : <LiveRunPage />} />
                ))}
              </Route>
            </Route>
          </Routes>
          <RouteLoadingOverlay />
        </Router>
        {!teamPreview && <ApiRequestIndicator />}
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
