import { QuerySkeleton } from '../../../components/ui/Skeleton';
import { useSession } from '../../../app/SessionContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiOnboardingService, assetsKey } from '../../../api/onboarding';
import { accountGrade, accountName } from '../../onboarding/onboardingView';
import { Check, ChevronDown, LoaderCircle } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import wibeeArt from '../../../assets/characters/wibee.svg';
import { SyncApiError, type InstitutionCode, type ScopeResult, type Sync, type SyncInput, type SyncService } from '../../../api/sync';
import { newIdempotencyKey } from '../../../api/onboarding';
import { formatWon } from '../../../utils/format';
import { INSTITUTION_VIEWS, type InstitutionView } from './institutions';
import { createMockSyncService, DEMO_CONSENT_IDS, readMockScenario } from './mockSyncService';
import { canContinue, INSTITUTIONS, retryableScopes, summarizeInstitution, type InstitutionResult } from './syncStatus';
import '../../../styles/payday-intro.css';
import '../../../styles/payday-connect.css';

/** 화면에 보이는 기관별 상태. 조회 결과(InstitutionResult)에 연결 전·조회 중을 더했다. */
type RowState = 'IDLE' | 'LOADING' | InstitutionResult;

type LocationState = { consentIds?: unknown } | null;
type Props = { service?: SyncService; requireConsent?: boolean; pollMs?: number; revealMs?: number };

const RUNNING: Sync['state'][] = ['QUEUED', 'RUNNING'];

function readConsentIds(state: LocationState): string[] | null {
  const ids = state?.consentIds;
  return Array.isArray(ids) && ids.length === 3 && new Set(ids).size === 3 && ids.every((id) => typeof id === 'string' && id.trim().length > 0) ? ids : null;
}

export function InstitutionConnectPage({ service, requireConsent = false, pollMs = 800, revealMs = 540 }: Props) {
  const { publicDemo } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const consentIds = readConsentIds(location.state as LocationState) ?? (requireConsent ? null : DEMO_CONSENT_IDS);
  const syncService = useMemo(() => service ?? createMockSyncService({ scenario: readMockScenario(location.search) }), [service, location.search]);

  const [linked, setLinked] = useState<Record<InstitutionCode, boolean>>({ BANK: false, CARD: false, SECURITIES: false });
  const [sync, setSync] = useState<Sync | null>(null);
  /** 마지막으로 끝난 조회 결과. 재조회하는 동안에도 이전 성공 기관은 그대로 보여준다. */
  const [settled, setSettled] = useState<ScopeResult[]>([]);
  /** 지금 다시 조회 중인 범위. null이면 최초 조회 */
  const [retrying, setRetrying] = useState<string[] | null>(null);
  const [error, setError] = useState<SyncApiError | null>(null);
  const [opened, setOpened] = useState<InstitutionCode[]>([]);
  /** 방금 연결을 누른 기관. 목업처럼 잠깐 '불러오는 중'을 보여준다. */
  const [revealing, setRevealing] = useState<InstitutionCode[]>([]);
  /** 조회 시작 요청이 응답을 기다리는 중인지. 다음 렌더링을 기다리지 않고 바로 막도록 ref로 둔다. */
  const startRequest = useRef<AbortController | null>(null);
  const pendingStart = useRef<{ signature: string; key: string } | null>(null);
  const revealTimers = useRef<number[]>([]);
  const [pollAttempt, setPollAttempt] = useState(0);
  useEffect(() => () => {
    startRequest.current?.abort();
    revealTimers.current.forEach(window.clearTimeout);
  }, []);
  const [starting, setStarting] = useState(false);

  const allLinked = INSTITUTIONS.every((code) => linked[code]);
  const isRunning = sync !== null && RUNNING.includes(sync.state);

  async function start(input: SyncInput) {
    // 첫 응답을 기다리는 동안 다른 기관 연결이나 다시 시도를 눌러도 조회는 한 번만 시작한다.
    if (startRequest.current) return;
    const controller = new AbortController();
    startRequest.current = controller;
    const signature = JSON.stringify(input);
    if (pendingStart.current?.signature !== signature) pendingStart.current = { signature, key: newIdempotencyKey() };
    setStarting(true);
    setError(null);
    try {
      const next = await syncService.start(input, pendingStart.current.key, controller.signal);
      if (controller.signal.aborted) return;
      pendingStart.current = null;
      setSync(next);
      if (!RUNNING.includes(next.state)) { setSettled(next.scopes); setRetrying(null); }
    } catch (caught) {
      if (controller.signal.aborted) return;
      const failure = caught instanceof SyncApiError ? caught : new SyncApiError('금융정보를 불러오지 못했어요.');
      handleSyncFailure(failure);
    } finally {
      startRequest.current = null;
      if (!controller.signal.aborted) setStarting(false);
    }
  }

  const handleSyncFailure = useCallback((failure: SyncApiError) => {
    if (failure.code === 'SYNC_CONFLICT') {
      pendingStart.current = null;
      setSync(null);
      setSettled([]);
      setRetrying(null);
      setOpened([]);
      setError(new SyncApiError('금융정보가 변경되었어요. 정확한 자산 확인을 위해 다시 조회해 주세요.', failure.code));
      return;
    }
    setError(failure);
  }, []);

  /**
   * 누른 기관을 연결한다.
   * 동의 화면에서 세 기관 동의를 이미 받았으므로, 처음 누를 때 세 기관 조회(API-03)를 한 번에 시작하고
   * 결과는 사용자가 연결한 기관부터 보여준다. (API-03은 세 기관 동의 ID를 함께 보내야 한다.)
   */
  function link(codes: InstitutionCode[]) {
    if (!consentIds) return;
    const fresh = codes.filter((code) => !linked[code]);
    if (fresh.length === 0) return;
    setLinked((current) => {
      const next = { ...current };
      fresh.forEach((code) => { next[code] = true; });
      return next;
    });
    if (sync === null && error === null) void start({ consentIds });
    setRevealing((current) => [...current, ...fresh]);
    const timer = window.setTimeout(() => setRevealing((current) => current.filter((code) => !fresh.includes(code))), revealMs);
    revealTimers.current.push(timer);
  }

  // 조회가 끝날 때까지 상태(API-04)를 확인한다.
  useEffect(() => {
    if (!sync || !RUNNING.includes(sync.state)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      syncService.get(sync.syncId, controller.signal).then((next) => {
        if (controller.signal.aborted) return;
        setError(null);
        setSync(next);
        if (!RUNNING.includes(next.state)) { setSettled(next.scopes); setRetrying(null); }
      }).catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        handleSyncFailure(caught instanceof SyncApiError ? caught : new SyncApiError('조회 상태를 확인하지 못했어요.'));
      });
    }, pollMs);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [sync, syncService, pollMs, pollAttempt, handleSyncFailure]);

  function rowState(code: InstitutionCode): RowState {
    if (!linked[code]) return 'IDLE';
    if (revealing.includes(code)) return 'LOADING';
    if (isRunning && !error && (retrying === null || retrying.some((scope) => scope.startsWith(`${code}:`)))) return 'LOADING';
    if (settled.length === 0) return error ? 'FAILED' : 'LOADING';
    return summarizeInstitution(code, settled);
  }

  function retryFailed() {
    if (!consentIds || startRequest.current) return;
    if (isRunning) {
      setError(null);
      setPollAttempt((attempt) => attempt + 1);
      return;
    }
    const scopes = retryableScopes(settled);
    if (!sync || scopes.length === 0) { void start({ consentIds }); return; }
    setRetrying(scopes);
    void start({ consentIds, retryOfSyncId: sync.syncId, retryScopes: scopes });
  }

  const ready = allLinked && revealing.length === 0 && !starting && !error && sync?.state === 'COMPLETED' && settled.length > 0 && canContinue(settled);
  const hasProblem = allLinked && revealing.length === 0 && !starting && !isRunning && settled.length > 0 && !ready;
  const connecting = revealing.length > 0;
  const checkingAll = allLinked && !error && (connecting || starting || isRunning);
  const completedCount = INSTITUTIONS.filter(code => { const state = rowState(code); return state === 'SUCCESS' || state === 'EMPTY'; }).length;

  if (!consentIds) return <Navigate to="/payday/consent" replace />;

  return (
    <div className="payday-scope connect-page institution-connect-page">
      <div className="connect-step">
        <span className="connect-step-label">1 / 3 · 계좌 연결</span>
        <div className="connect-progress" aria-hidden="true"><i className="is-on" /><i /><i /></div>
      </div>

      <header className="connect-intro-heading">
        <div className="connect-intro-copy">
          <h1 id="connect-title">월급 관리에 필요한 금융기관을 연결해요</h1>
          <p>은행·카드·증권 정보를 모아 나에게 맞는 월급 배분안을 제안해요.</p>
        </div>
        <img alt="" src={wibeeArt} />
      </header>

      <section className="connect-institutions" aria-label="연결 대상 금융기관">
      <div className="connect-section-heading">
        <h2>연결할 금융기관</h2>
        <span role="status" aria-atomic="true">{completedCount} / {INSTITUTIONS.length}개 기관 완료</span>
      </div>
      <div className="connect-task-progress" aria-hidden="true">{INSTITUTIONS.map(code => <i key={code} className={['SUCCESS','EMPTY'].includes(rowState(code)) ? 'is-complete' : undefined} />)}</div>
      {(!allLinked || checkingAll) ? (
        <button className="button connect-all" disabled={connecting || checkingAll} onClick={() => link(INSTITUTIONS)} type="button">
          {(connecting || checkingAll) && <LoaderCircle className="connect-spinner" size={18} aria-hidden="true" />}
          {connecting || checkingAll ? '연결하는 중…' : '전체 연결하기'}
        </button>
      ) : (
        <div className="connect-all-summary" role="status">
          {ready && <Check size={18} aria-hidden="true" />}
          {ready ? '3개 기관 연결 완료' : `${completedCount} / ${INSTITUTIONS.length}개 기관 연결 완료`}
        </div>
      )}

      {error && (
        <div className="connect-alert" role="alert">
          <p>{error.code === 'CONSENT_REQUIRED' ? '동의가 만료되었거나 철회되었어요. 다시 동의한 뒤 연결해 주세요.' : error.message}</p>
          {error.code === 'CONSENT_REQUIRED'
            ? <button className="button button--secondary" onClick={() => navigate('/payday/consent')} type="button">동의 화면으로 이동</button>
            : <button className="button button--secondary" disabled={starting} onClick={retryFailed} type="button">다시 시도</button>}
        </div>
      )}

      <ul className="connect-list" aria-labelledby="connect-title">
        {INSTITUTION_VIEWS.map((view) => (
          <InstitutionRow
            key={view.code}
            onConnect={() => link([view.code])}
            onRetry={retryFailed}
            onReconnect={() => navigate('/payday/consent')}
            onToggle={() => setOpened((current) => (current.includes(view.code) ? current.filter((code) => code !== view.code) : [...current, view.code]))}
            open={opened.includes(view.code)}
            state={rowState(view.code)}
            retrying={starting || (isRunning && !error)}
            assetSyncId={requireConsent || publicDemo ? sync?.syncId : undefined}
            view={view}
          />
        ))}
      </ul>
      </section>

      <div className="consent-action connect-action">
        {hasProblem && <p className="connect-action-note">모든 기관의 정보를 불러와야 다음 단계로 갈 수 있어요.</p>}
        {hasProblem && !error && canContinue(settled) && <button className="button button--secondary full-width" onClick={retryFailed} type="button">다시 조회</button>}
        <button
          className="button button--primary full-width"
          disabled={!ready}
          onClick={() => navigate('/onboarding', { state: { syncId: sync?.syncId, ...(requireConsent && { consentIds }) } })}
          type="button"
        >내 자산 보기</button>
      </div>
    </div>
  );
}

type RowProps = {
  assetSyncId?: string;
  retrying: boolean;
  view: InstitutionView;
  state: RowState;
  open: boolean;
  onConnect: () => void;
  onRetry: () => void;
  onReconnect: () => void;
  onToggle: () => void;
};

const STATE_TEXT: Partial<Record<RowState, string>> = {
  LOADING: '정보를 불러오는 중…',
  PARTIAL: '일부 정보를 불러오지 못했어요',
  FAILED: '정보를 불러오지 못했어요',
  NOT_CONNECTED: '연결되지 않았어요',
};

function InstitutionRow({ assetSyncId, view, state, open, onConnect, onRetry, onReconnect, onToggle, retrying }: RowProps) {
  const { Icon } = view;
  const done = state === 'SUCCESS' || state === 'EMPTY';
  const panelId = `connect-detail-${view.code}`;

  return (
    <li className={`connect-row connect-row--${state.toLowerCase()}`}>
      <div className="connect-row-main">
        <span className={`connect-icon connect-icon--${view.code.toLowerCase()}`} aria-hidden="true"><Icon size={20} strokeWidth={2} /></span>
        <div className="connect-name">
          <strong>{view.name}</strong>
          {done && <span className="connect-check" aria-label="연결 완료"><Check size={14} strokeWidth={2.5} aria-hidden="true" />{state === 'EMPTY' ? '보유 상품 없음' : '연결 완료'}</span>}
          {STATE_TEXT[state] && (
            <p className="connect-state" role={state === 'LOADING' ? 'status' : undefined}>
              {state === 'LOADING' && <LoaderCircle className="connect-spinner" size={14} aria-hidden="true" />}
              {STATE_TEXT[state]}
            </p>
          )}
        </div>
        {state === 'IDLE' && <button className="connect-button" onClick={onConnect} type="button" aria-label={`${view.name} 연결하기`}>연결하기</button>}
        {(state === 'PARTIAL' || state === 'FAILED') && <button className="connect-button" disabled={retrying} onClick={onRetry} type="button" aria-label={`${view.name} 다시 조회`}>다시 조회</button>}
        {state === 'NOT_CONNECTED' && <button className="connect-button" onClick={onReconnect} type="button" aria-label={`${view.name} 다시 연결`}>다시 연결</button>}
      </div>

      {done && (
        <div className="connect-detail">
          <button aria-controls={panelId} aria-expanded={open} className="connect-detail-toggle" onClick={onToggle} type="button">
            연결된 계좌 정보
            <ChevronDown className={open ? 'is-open' : undefined} size={18} aria-hidden="true" />
          </button>
          {open && (
            <div className="connect-detail-panel" id={panelId}>
              {assetSyncId ? <ConnectedAccounts institution={view.code} syncId={assetSyncId} /> : state === 'EMPTY'
                ? <p className="connect-empty">정상적으로 조회했지만 보유한 상품이 없어요.</p>
                : (
                  <dl>
                    {view.details.map((row) => (
                      <div className="connect-detail-row" key={row.label}>
                        <dt>{row.label}{row.sub && <small>{row.sub}</small>}</dt>
                        <dd>{row.text ?? formatWon(row.amountKrw)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function ConnectedAccounts({ institution, syncId }: { institution: InstitutionCode; syncId: string }) {
  const assets = useQuery({ queryKey: assetsKey(syncId), queryFn: ({ signal }) => apiOnboardingService.getAssets(signal) });
  if (assets.isPending) return <QuerySkeleton label="계좌 정보를 확인하고 있어요." variant="list" />;
  if (assets.isError) return <div className="connect-account-error" role="alert">
    <p>계좌 정보를 불러오지 못했어요.</p>
    <button className="connect-button" type="button" disabled={assets.isFetching} onClick={() => void assets.refetch({ cancelRefetch: false })}>{assets.isFetching ? '불러오는 중…' : '다시 불러오기'}</button>
  </div>;
  const accounts = assets.data.accounts.filter(account => account.institution === institution);
  if (!accounts.length) return <p className="connect-empty">조회된 계좌 정보가 없어요.</p>;
  return <dl>{accounts.map(account => (
    <div className="connect-detail-row" key={account.accountRef}>
      <dt>{accountName(account)}<small>{accountGrade(account)}</small></dt>
      <dd>{formatWon(account.balanceKrw)}</dd>
    </div>
  ))}</dl>;
}
