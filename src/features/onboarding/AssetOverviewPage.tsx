import { QuerySkeleton } from '../../components/ui/Skeleton';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { assetsKey, OnboardingApiError, type Assets, type ClassificationCategory, type OnboardingService, type UnclearTransaction } from '../../api/onboarding';
import { formatWon } from '../../utils/format';
import { getDefaultOnboardingService } from './mockOnboardingService';
import { accountName, formatAsOf, formatRatio, GRADE_RULES, GROUP_ORDER, GROUP_VIEWS, holdingRows, profilePosition } from './onboardingView';
import { OnboardingStep } from './OnboardingStep';
import { TransactionQuestionSheet } from './TransactionQuestionSheet';
import '../../styles/payday-intro.css';
import '../../styles/payday-connect.css';
import '../../styles/onboarding.css';

export const EXPENSES_KEY = ['onboarding', 'expenses'] as const;

/** 최초 설정 2/3 · 내 자산 (기획 F04·F05, API-05). 이어서 용도 확인 거래(F08)를 하단 시트로 묻는다. */
export function AssetOverviewPage({ service }: { service?: OnboardingService }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [onboarding] = useState(() => service ?? getDefaultOnboardingService(location.search));
  useEffect(() => { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; }, []);
  const assetQueryKey = assetsKey(location.state?.syncId);
  const assets = useQuery({ queryKey: assetQueryKey, queryFn: ({ signal }) => onboarding.getAssets(signal) });

  const [questions, setQuestions] = useState<UnclearTransaction[] | null>(null);
  const [moving, setMoving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupRecovery, setSetupRecovery] = useState<'connect' | 'consent' | null>(null);
  const classificationRequest = useRef<AbortController | null>(null);
  const checkingExpenses = useRef(false);
  useEffect(() => () => {
    classificationRequest.current?.abort();
  }, []);

  // ?mock=partial 같은 시연 시나리오가 설정 화면에서도 이어지도록 주소 뒷부분을 함께 넘긴다.
  // 정기지출을 불러오거나 질문에 답하는 사이 자산 재조회가 실패했을 수 있으므로, 이동 직전에 최신 상태를 다시 확인한다.
  const goNext = () => {
    if (queryClient.getQueryState(assetQueryKey)?.status === 'error') return;
    navigate(`/onboarding/setup${location.search}`, { state: location.state });
  };

  // 재조회가 실패하면 이전 자산 정보가 남아 있어도 다음 단계로 넘어가지 않는다. 다시 불러와 성공하면 진행할 수 있다.
  const canProceed = Boolean(assets.data) && !assets.isError && !setupRecovery;

  function recoverConnection(target: 'connect' | 'consent') {
    navigate(`/payday/${target}${location.search}`, { replace: true, ...(target === 'connect' && { state: { consentIds: location.state?.consentIds } }) });
  }

  async function startSetup() {
    if (!canProceed || checkingExpenses.current) return;
    checkingExpenses.current = true;
    setMoving(true);
    setError(null);
    try {
      const expenses = await queryClient.fetchQuery({ queryKey: EXPENSES_KEY, queryFn: ({ signal }) => onboarding.getExpenses(signal), staleTime: 0 });
      if (expenses.needsClassification.length === 0) goNext();
      else setQuestions(expenses.needsClassification);
    } catch (cause) {
      if (cause instanceof OnboardingApiError && cause.code === 'CONSENT_REQUIRED') {
        setSetupRecovery('consent');
        setError('동의가 만료되었거나 철회되었어요. 다시 동의해 주세요.');
      } else if (cause instanceof OnboardingApiError && (cause.code === 'SYNC_CONFLICT' || cause.code === 'SETUP_INCOMPLETE')) {
        setSetupRecovery('connect');
        setError('금융정보를 다시 확인해야 해요. 기관 연결에서 다시 조회해 주세요.');
      } else {
        setError(cause instanceof Error ? cause.message : '정기지출 정보를 불러오지 못했어요.');
      }
    } finally {
      checkingExpenses.current = false;
      setMoving(false);
    }
  }

  function nextQuestion() {
    setError(null);
    const rest = (questions ?? []).slice(1);
    if (rest.length > 0) { setQuestions(rest); return; }
    setQuestions(null);
    // 용도를 확정하면 서버가 정기지출 후보를 다시 정리하므로 다음 화면에서 새로 조회한다.
    void queryClient.invalidateQueries({ queryKey: EXPENSES_KEY });
    goNext();
  }

  function recoverClassification(cause: unknown) {
    if (!(cause instanceof OnboardingApiError)) return false;
    if (cause.code === 'CONSENT_REQUIRED') {
      setSetupRecovery('consent');
      setError('동의가 만료되었거나 철회되었어요. 다시 동의해 주세요.');
    } else if (cause.code === 'SYNC_CONFLICT' || cause.code === 'SETUP_INCOMPLETE') {
      setSetupRecovery('connect');
      setError('금융정보를 다시 확인해야 해요. 기관 연결에서 다시 조회해 주세요.');
    } else return false;
    setQuestions(null);
    return true;
  }

  async function choose(category: ClassificationCategory) {
    const current = questions?.[0];
    if (!current || classificationRequest.current) return;
    const request = new AbortController();
    classificationRequest.current = request;
    setSaving(true);
    setError(null);
    try {
      await onboarding.classifyTransaction(current.transactionId, category, request.signal);
      if (!request.signal.aborted) nextQuestion();
    } catch (cause) {
      if (request.signal.aborted) return;
      if (recoverClassification(cause)) return;
      if (cause instanceof OnboardingApiError && cause.code === 'CLASSIFICATION_CONFLICT') {
        try {
          const latest = await onboarding.getExpenses(request.signal);
          if (request.signal.aborted) return;
          queryClient.setQueryData(EXPENSES_KEY, latest);
          if (latest.needsClassification.some(({ transactionId }) => transactionId === current.transactionId)) setError(cause.message);
          else nextQuestion();
        } catch (refreshError) {
          if (!request.signal.aborted && !recoverClassification(refreshError)) setError(refreshError instanceof Error ? refreshError.message : cause.message);
        }
      }
      else setError(cause instanceof Error ? cause.message : '저장하지 못했어요. 다시 선택해 주세요.');
    } finally {
      classificationRequest.current = null;
      if (!request.signal.aborted) setSaving(false);
    }
  }

  const question = questions?.[0];
  const account = question?.accountRef ? assets.data?.accounts.find((item) => item.accountRef === question.accountRef) : undefined;

  return (
    <div className="payday-scope connect-page ob-page">
      <OnboardingStep label="2 / 3 · 내 자산" step={2} />
      <h1 className="ob-title">자산 구성 한 눈에 보기</h1>

      {assets.isPending && <QuerySkeleton label="자산 정보를 불러오는 중이에요." variant="assets" />}
      {assets.isError && (
        <div className="connect-alert" role="alert">
          {assets.error instanceof OnboardingApiError && assets.error.code === 'SYNC_CONFLICT' ? (
            <>
              <p>자산을 확인하는 동안 금융정보가 바뀌었어요. 기관 연결을 다시 확인해 주세요.</p>
              <button className="button button--secondary" onClick={() => recoverConnection('connect')} type="button">기관 연결로 이동</button>
            </>
          ) : assets.error instanceof OnboardingApiError && assets.error.code === 'CONSENT_REQUIRED' ? (
            <>
              <p>동의가 만료되었거나 철회되었어요. 다시 동의해 주세요.</p>
              <button className="button button--secondary" onClick={() => recoverConnection('consent')} type="button">동의 화면으로 이동</button>
            </>
          ) : (
            <>
              <p>{assets.error.message}</p>
              <button className="button button--secondary" onClick={() => void assets.refetch()} type="button">다시 불러오기</button>
            </>
          )}
        </div>
      )}
      {assets.data && <AssetSummary assets={assets.data} />}

      <div className="consent-action connect-action">
        {error && !questions && <p className="connect-action-note" role="alert">{error}</p>}
        {setupRecovery ? (
          <button className="button button--primary full-width" onClick={() => recoverConnection(setupRecovery)} type="button">
            {setupRecovery === 'consent' ? '동의 화면으로 이동' : '기관 연결로 이동'}
          </button>
        ) : (
          <button className="button button--primary full-width" disabled={!canProceed || moving} onClick={() => void startSetup()} type="button">
            {moving ? '불러오는 중…' : error && !questions ? '다시 시도' : '급여와 정기지출 설정하기'}
          </button>
        )}
      </div>

      {questions?.[0] && (
        <TransactionQuestionSheet accountLabel={account ? accountName(account) : undefined} error={error} key={questions[0].transactionId} onChoose={(category) => void choose(category)} onSkip={() => void choose('UNKNOWN')} saving={saving} transaction={questions[0]} />
      )}
    </div>
  );
}

function AssetSummary({ assets }: { assets: Assets }) {
  const groups = GROUP_ORDER.map((kind) => assets.groups.find((group) => group.kind === kind)).filter((group) => group != null);
  const hasProblem = assets.scopes.some((scope) => !['SUCCESS', 'EMPTY'].includes(scope.status));
  const position = profilePosition(assets.currentScore);
  const asOf = formatAsOf(assets.asOf);
  const rows = holdingRows(assets);

  return (
    <>
      {hasProblem && <p className="ob-warning" role="status">일부 금융정보를 불러오지 못했어요. 확인하지 못한 금액은 ‘확인 필요’로 표시해요.</p>}
      <section className="ob-section is-first" aria-label="자산 구성">
        <DonutChart assets={assets} groups={groups} />
        <div className="ob-legend">
          {groups.map((group) => (
            <div className={`ob-legend-row${group.kind === 'DEBT' ? ' is-debt' : ''}`} key={group.kind}>
              <span><i className="ob-swatch" style={{ background: GROUP_VIEWS[group.kind].color }} />{GROUP_VIEWS[group.kind].label}</span>
              <b>{formatWon(group.amountKrw)}</b>
              <em>{formatRatio(group.ratio)}</em>
            </div>
          ))}
        </div>

        <details className="ob-disclosure">
          <summary>상세 보유 상품 보기</summary>
          {assets.accounts.map(account => account.maturity && (
            <p key={account.accountRef}>{account.label} 계약 만기일 · {account.maturity.date}<br />지급 예정일 · {account.maturity.payoutDate ?? '미확인'} · 지급 예정액 · {account.maturity.amount == null ? '미확인' : formatWon(account.maturity.amount)}</p>
          ))}
          {rows.length === 0 ? <p>표시할 상품이 없어요.</p> : rows.map((row) => (
            <div className="ob-holding" key={row.key}>
              <i className="ob-swatch" style={{ background: GROUP_VIEWS[row.group].color }} />
              <div className="ob-holding-name"><b><HoldingName accounts={assets.accounts} row={row} /></b><small>{row.grade}{row.gradeSourceLabel && ` · ${row.gradeSourceLabel}`}</small></div>
              <strong className={row.group === 'DEBT' ? 'is-debt' : undefined}>{formatWon(row.amount)}</strong>
            </div>
          ))}
        </details>
        <details className="ob-disclosure">
          <summary>상품 등급 기준표</summary>
          <p>1등급에 가까울수록 위험이 높고, 6등급에 가까울수록 낮아요.</p>
          <table>
            <caption>상품별 위험등급 기준</caption>
            <thead><tr><th scope="col">상품</th><th scope="col">위험등급</th></tr></thead>
            <tbody>{GRADE_RULES.map(([product, grade]) => <tr key={product}><th scope="row">{product}</th><td>{grade}</td></tr>)}</tbody>
          </table>
          <p>펀드·ETF는 상품 공시를, 나머지는 페이데이 기준을 따릅니다. 실제 위험과 다를 수 있습니다. 대출은 위험등급 대상이 아니에요.</p>
        </details>
      </section>

      <section className="ob-section" aria-labelledby="ob-profile-title">
        <h2 className="ob-section-title" id="ob-profile-title">현재 내 투자는 안정? 공격?</h2>
        {position ? (
          <>
            <p className="ob-profile-text">{position.description}{asOf && <span className="ob-asof">{asOf}</span>}</p>
            <div className="ob-profile-scale" role="img" aria-label="안정적인 투자와 공격적인 투자 사이의 현재 보유 구성 위치">
              <div className="ob-profile-track">
                {[0, 25, 50, 75, 100].map((left) => <span key={left} style={{ left: `${left}%` }} />)}
                <i data-testid="profile-marker" style={{ left: `${position.percent}%` }} />
              </div>
              <div className="ob-profile-ends"><span>안정적인 투자</span><span>공격적인 투자</span></div>
            </div>
          </>
        ) : (
          <p className="ob-profile-text">구성 지표 확인 중이에요. 위험등급을 확인한 저축·투자 자산과 기준 시각이 확정되면 위치를 보여드려요.</p>
        )}
        <p className="ob-note ob-note--basis">※ 예적금·증권 예수금·투자상품만 반영해요. 입출금 통장과 대출은 제외해요.</p>
        {assets.unclassifiedKrw != null && assets.unclassifiedKrw > 0 && <p className="ob-note">등급 미확인 {formatWon(assets.unclassifiedKrw)}은 위치 계산에서 제외했어요.</p>}
      </section>
    </>
  );
}

/** 표시 전용: 증권 계좌만 '계좌명' / '끝번호 · 예수금' 두 줄로 보여준다. 이름 값은 holdingRows 그대로. */
function HoldingName({ accounts, row }: { accounts: Assets['accounts']; row: ReturnType<typeof holdingRows>[number] }) {
  const securities = accounts.find((account) => account.accountRef === row.key && account.kind === 'SECURITIES' && account.maskedNumber);
  if (!securities) return <>{row.name}</>;
  return <>{securities.label}<span className="ob-holding-sub">{securities.maskedNumber}{!securities.label.includes('예수금') && ' · 예수금'}</span></>;
}

function DonutChart({ assets, groups }: { assets: Assets; groups: Assets['groups'] }) {
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const drawable = groups.every((group) => group.ratio != null);
  const gap = groups.length > 1 ? 3 : 0;
  // 서버가 준 비중(ratio)으로 원그래프 조각의 길이와 시작 위치만 정한다.
  const lengths = groups.map((group) => (group.ratio ?? 0) * circumference);
  const starts = lengths.map((_, index) => lengths.slice(0, index).reduce((total, length) => total + length, 0));
  const label = `순금융자산 ${formatWon(assets.netAssetsKrw)}. ${groups.map((group) => `${GROUP_VIEWS[group.kind].label} ${formatRatio(group.ratio)}`).join(', ')}`;

  return (
    <div className="ob-donut" role="img" aria-label={label}>
      <svg aria-hidden="true" viewBox="0 0 160 160">
        <g transform="rotate(-90 80 80)">
          <circle cx="80" cy="80" fill="none" r={radius} stroke="var(--ob-track)" strokeWidth="22" />
          {drawable && groups.map((group, index) => {
            const segment = Math.max(0, lengths[index] - Math.min(lengths[index] / 2, gap));
            return <circle cx="80" cy="80" data-group={group.kind} fill="none" key={group.kind} r={radius} stroke={GROUP_VIEWS[group.kind].color} strokeDasharray={`${segment} ${circumference - segment}`} strokeDashoffset={-starts[index]} strokeWidth="22" />;
          })}
        </g>
      </svg>
      <div className="ob-donut-center" aria-hidden="true"><small>순금융자산</small><strong>{formatWon(assets.netAssetsKrw)}</strong></div>
    </div>
  );
}
