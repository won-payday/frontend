import './payroll-layout.css';
import { QuerySkeleton } from '../../components/ui/Skeleton';
import { useSession } from '../../app/SessionContext';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, CreditCard, Info, Landmark, Pencil, PiggyBank, Receipt } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { assetsKey, newIdempotencyKey, OnboardingApiError, type Expense, type ExpenseEdit, type OnboardingService, type PayrollSettings } from '../../api/onboarding';
import { formatWon } from '../../utils/format';
import { EXPENSES_KEY } from './AssetOverviewPage';
import { canSavePayrollDraft, initialPayrollDraft, validPayrollAccount, type PayrollLookup, type PayrollLookupState } from './payrollDraft';
import { getDefaultOnboardingService } from './mockOnboardingService';
import { accountName, formatMonthDay, INSTITUTION_SCHEDULE_LABEL } from './onboardingView';
import { BottomSheet } from './BottomSheet';
import { OnboardingStep } from './OnboardingStep';
import { ExpenseSheet, PayrollSheet, type PayrollDraft } from './SetupSheets';
import '../../styles/payday-intro.css';
import '../../styles/payday-connect.css';
import '../../styles/onboarding.css';

const CERTAINTY_LABEL: Record<Expense['certainty'], string> = { CONFIRMED: '확인됨', ESTIMATED: '추정', CONDITIONAL: '조건부', UNKNOWN: '미확인' };
function scheduleBasis(expense: Expense) {
  return `처리 예정일 ${formatMonthDay(expense.expectedProcessingDate) ?? '미확인'} · ${CERTAINTY_LABEL[expense.certainty] ?? '미확인'}`;
}

const SOURCE_TAG: Record<Expense['sourceType'], string> = { MOCK_SOURCE: '거래내역에서 찾음', CUSTOMER_INPUT: '직접 추가', CUSTOMER_OVERRIDE: '직접 수정' };

type EditingExpense = { expense: Expense | null } | null;

/** 최초 설정 3/3 · 급여와 정기지출 (기획 F06·F07, API-07·08·09·11) */
export function PayrollSetupPage({ service, onComplete }: { service?: OnboardingService & Partial<PayrollLookup>; onComplete?: (settings: PayrollSettings, schedules: Expense[]) => void }) {
  const { publicDemo } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [onboarding] = useState(() => service ?? getDefaultOnboardingService(location.search));
  useEffect(() => { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; }, []);
  const assets = useQuery({ queryKey: assetsKey(location.state?.syncId), queryFn: ({ signal }) => onboarding.getAssets(signal) });
  const expenses = useQuery({ queryKey: EXPENSES_KEY, queryFn: ({ signal }) => onboarding.getExpenses(signal) });

  // API-38 저장값 조회가 실패하면 신규 설정으로 간주하지 않는다.
  const lookup = useQuery({
    queryKey: ['onboarding', 'payroll-restore', location.state?.syncId ?? null],
    queryFn: ({ signal }) => {
      if (!onboarding.loadSavedPayroll) throw new Error('급여 설정 조회를 아직 사용할 수 없어요.');
      return onboarding.loadSavedPayroll(signal);
    },
    enabled: Boolean(onboarding.loadSavedPayroll),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  const lookupState: PayrollLookupState = !onboarding.loadSavedPayroll ? { status: 'unavailable' }
    : lookup.isError ? { status: 'error' }
    : lookup.isPending || lookup.isFetching ? { status: 'pending' }
    : { status: 'ready', saved: lookup.data ?? null };

  const [edited, setEdited] = useState<Partial<PayrollDraft>>({});
  const [payrollOpen, setPayrollOpen] = useState(false);
  const [editing, setEditing] = useState<EditingExpense>(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [uncertainExpense, setUncertainExpense] = useState<ExpenseEdit | null>(null);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const expenseAttempt = useRef<{ signature: string; key: string } | null>(null);
  const finishAttempt = useRef<{ signature: string; key: string; saved?: PayrollSettings } | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  // 급여·생활비 계좌는 조회된 본인 입출금 계좌에서만 고른다.
  const bankAccounts = (assets.data?.accounts ?? []).filter((account) => account.kind === 'BANK' && account.institution === 'BANK');
  const displayLookup: PayrollLookupState = lookup.data !== undefined ? { status: 'ready', saved: lookup.data } : lookupState;
  const baseDraft = assets.data ? initialPayrollDraft(bankAccounts, assets.data.payrollRecommendation, displayLookup) : null;
  const draft: PayrollDraft | null = baseDraft && { ...baseDraft, ...edited };
  const invalidAccount = Boolean(draft && (!validPayrollAccount(draft.salaryAccountRef, bankAccounts) || !validPayrollAccount(draft.livingAccountRef, bankAccounts)));

  const living = (expenses.data?.schedules ?? []).filter((expense) => expense.active);
  const institution = (expenses.data?.institutionSchedules ?? []).filter((expense) => expense.active);
  // 월 합계는 화면에서 더하지 않는다. 서버(API-08)가 합계를 주면 그 값을 표시한다. (백엔드 확인 필요)

  async function saveExpense(change: ExpenseEdit) {
    if (requestRef.current || (uncertainExpense && JSON.stringify(change) !== JSON.stringify(uncertainExpense))) return;
    const request = new AbortController();
    requestRef.current = request;
    const signature = JSON.stringify(change);
    if (expenseAttempt.current?.signature !== signature) expenseAttempt.current = { signature, key: newIdempotencyKey() };
    setSavingExpense(true);
    setExpenseError(null);
    try {
      // 저장 응답은 서버가 다시 정리한 정기지출 목록이라 그대로 화면에 반영한다.
      const result = await onboarding.saveExpenses([change], expenseAttempt.current.key, request.signal);
      if (request.signal.aborted) return;
      expenseAttempt.current = null;
      setUncertainExpense(null);
      finishAttempt.current = null;
      queryClient.setQueryData(EXPENSES_KEY, result);
      if (publicDemo) void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditing(null);
    } catch (cause) {
      if (request.signal.aborted) return;
      // 최초 요청의 명시적 거절만 수정 허용. 응답 유실 뒤의 거절은 이전 저장 여부를 증명하지 않는다.
      const status = cause instanceof OnboardingApiError ? cause.status : undefined;
      const rejected = status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
      if (uncertainExpense || !rejected) setUncertainExpense(change);
      else expenseAttempt.current = null;
      setExpenseError(cause instanceof Error ? cause.message : '정기지출을 저장하지 못했어요.');
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setSavingExpense(false);
    }
  }

  async function finish() {
    if (!draft || requestRef.current || payrollOpen || editing || !assets.isSuccess || !expenses.isSuccess || lookupState.status !== 'ready') return;
    if (draft.notifications === null) { setFinishError('월급 입금 알림을 직접 선택해 주세요.'); return; }
    if (!canSavePayrollDraft(draft, bankAccounts, lookupState) || draft.payday === null || draft.paydayShiftRule !== 'PREVIOUS_BUSINESS_DAY') {
      setFinishError(invalidAccount ? '급여·생활비 계좌를 다시 선택해 주세요.' : '급여 정보를 모두 확인해 주세요.');
      if (publicDemo) {
        setFinishError('체험용 급여 정보를 확인할 수 없어요. 전체 메뉴에서 체험을 초기화해 주세요.');
      } else {
        setPayrollOpen(true);
      }
      return;
    }
    const request = new AbortController();
    requestRef.current = request;
    const signature = JSON.stringify(draft);
    if (finishAttempt.current?.signature !== signature) finishAttempt.current = { signature, key: newIdempotencyKey() };
    setFinishing(true);
    setFinishError(null);
    try {
      const attempt = finishAttempt.current;
      const saved = attempt.saved ?? await onboarding.savePayroll({
        employer: draft.employer, payday: draft.payday, paydayShiftRule: draft.paydayShiftRule, notifications: draft.notifications,
        salaryAccountRef: draft.salaryAccountRef, livingAccountRef: draft.livingAccountRef,
      }, request.signal);
      if (request.signal.aborted) return;
      attempt.saved = saved;
      const latest = await onboarding.getExpenses(request.signal);
      if (request.signal.aborted) return;
      queryClient.setQueryData(EXPENSES_KEY, latest);
      const entry = await onboarding.complete(attempt.key, request.signal);
      if (request.signal.aborted) return;
      finishAttempt.current = null;
      // 서버가 최초 설정 완료(completed=true)를 확인했을 때만 대시보드로 이동한다.
      if (entry.completed) {
        onComplete?.(saved, [...latest.schedules, ...latest.institutionSchedules].filter((expense) => expense.active));
        navigate('/dashboard', { replace: true });
      }
      else setFinishError('아직 최초 설정이 끝나지 않았어요. 빠진 정보가 없는지 확인해 주세요.');
    } catch (cause) {
      if (request.signal.aborted) return;
      if (cause instanceof OnboardingApiError && cause.code === 'SETUP_INCOMPLETE') finishAttempt.current = null;
      if (cause instanceof OnboardingApiError && cause.code === 'SETUP_INCOMPLETE') setFinishError('아직 최초 설정이 끝나지 않았어요. 빠진 정보가 없는지 확인해 주세요.');
      else setFinishError(cause instanceof Error ? cause.message : '저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setFinishing(false);
    }
  }

  const loading = assets.isPending || expenses.isPending || (lookupState.status === 'pending' && lookup.data === undefined);
  const failed = assets.isError || expenses.isError || lookupState.status === 'error' || lookupState.status === 'unavailable';
  const accountLabel = (ref: string | null) => {
    const account = bankAccounts.find((item) => item.accountRef === ref);
    return account ? accountName(account) : null;
  };

  return (
    <div className="payday-scope connect-page ob-page ob-payroll-page">
      <OnboardingStep label="3 / 3 · 급여와 정기지출" step={3} />
      <header className="ob-payroll-intro">
        <h1 className="ob-title">매달 들어오고 나가는 돈을 확인해 주세요</h1>
        <p>{publicDemo ? '준비된 급여 정보를 확인하고 생활비 정기지출을 추가하거나 수정해 보세요.' : '조회한 급여와 정기지출을 확인해 주세요. 잘못된 정보는 수정하고 빠진 지출은 추가할 수 있어요.'}</p>
      </header>

      {loading && !draft && <QuerySkeleton label="급여와 정기지출을 불러오는 중이에요." variant="payroll" />}
      {expenses.isPending && draft && <QuerySkeleton label="정기지출을 불러오는 중이에요." variant="list" />}
      {failed && (
        <div className="connect-alert" role="alert">
          <p>{(assets.error ?? expenses.error ?? lookup.error)?.message ?? (lookupState.status === 'unavailable' ? '기존 급여 설정 조회를 아직 사용할 수 없어요.' : '정보를 불러오지 못했어요.')}</p>
          <button className="button button--secondary" onClick={() => { void assets.refetch(); void expenses.refetch(); if (onboarding.loadSavedPayroll) void lookup.refetch(); }} type="button">다시 불러오기</button>
        </div>
      )}

      {draft && (
        <section className="ob-section is-first" aria-labelledby="ob-salary-title">
          <div className="ob-section-head">
            <h2 className="ob-section-title" id="ob-salary-title">급여 정보</h2>
            {publicDemo ? (
              <span className="ob-demo-readonly">조회 전용</span>
            ) : (
              <button aria-haspopup="dialog" className="ob-edit-link" disabled={finishing || savingExpense || lookupState.status !== 'ready'} onClick={() => setPayrollOpen(true)} type="button"><Pencil aria-hidden="true" size={15} />수정</button>
            )}
          </div>
          <dl className="ob-salary-card ob-salary-overview">
            <div className="ob-payday-hero"><dt>급여 입금일</dt><dd>{draft.payday ? `매월 ${draft.payday}일` : '입력해 주세요'}</dd></div>
            <div className="ob-employer-row"><dt>회사 이름</dt><dd>{draft.employer || '입력해 주세요'}</dd></div>
            <div className="ob-account-row"><dt>급여 계좌</dt><dd>{accountLabel(draft.salaryAccountRef) ?? '선택해 주세요'}</dd></div>
            <div className="ob-account-row"><dt>생활비 계좌</dt><dd>{accountLabel(draft.livingAccountRef) ?? '선택해 주세요'}</dd></div>
          </dl>
          <p className="ob-salary-note"><span><Info aria-hidden="true" size={14} />급여일은 해당 날짜가 없는 달엔 말일로, 주말·공휴일엔 직전 영업일로 조정해요.</span></p>
          {publicDemo && <p className="ob-demo-inline-note">체험에서는 준비된 급여 정보로 진행해요. 알림 여부는 선택할 수 있어요.</p>}
          {(invalidAccount || draft.paydayShiftRule !== 'PREVIOUS_BUSINESS_DAY') && (
            <div className="ob-payroll-warning" role="status">
              <Info aria-hidden="true" size={16} />
              <div>
                {invalidAccount && <p>급여·생활비 계좌를 다시 선택해 주세요.</p>}
                {draft.paydayShiftRule !== 'PREVIOUS_BUSINESS_DAY' && <p>현재 급여일 보정 규칙을 수정 화면에서 확인해 주세요.</p>}
              </div>
            </div>
          )}
          <div className="ob-notify-panel">
            <label className="ob-notify">
              <span>월급 입금 알림 받기</span>
              <span className="ob-switch">
                <input disabled={finishing || savingExpense || lookupState.status !== 'ready'} checked={draft.notifications === true} aria-describedby="ob-notify-description" onChange={(event) => setEdited(previous => ({ ...previous, notifications: event.target.checked }))} role="switch" type="checkbox" />
                <span aria-hidden="true" />
              </span>
            </label>
            <p id="ob-notify-description" className="ob-notify-description">{publicDemo ? '알림 설정도 체험할 수 있어요. 실제 알림은 발송되지 않아요.' : '월급이 입금되면 알려드려요. 알림을 끄더라도 월급 배분은 이용할 수 있어요.'}</p>
            {draft.notifications === null && (
              <div className="ob-notify-choice">
                <p>기존 알림 설정을 확인할 수 없어요. 직접 선택해 주세요.</p>
                <div className="ob-notify-choice-actions">
                  <button type="button" disabled={finishing || savingExpense || lookupState.status !== 'ready'} onClick={() => setEdited(previous => ({ ...previous, notifications: true }))}>받기</button>
                  <button type="button" disabled={finishing || savingExpense || lookupState.status !== 'ready'} onClick={() => setEdited(previous => ({ ...previous, notifications: false }))}>받지 않기</button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {expenses.data && (
        <>
          <section className="ob-section" aria-labelledby="ob-auto-title">
            <div className="ob-section-head">
              <h2 className="ob-section-title" id="ob-auto-title">자동 이체 혹은 상환 일정</h2>
              <span className="ob-payroll-section-meta">조회 전용</span>
            </div>
            <p className="ob-note">금융기관에서 조회한 일정이에요. 수정할 수 없으며 아래 생활비 정기지출에는 포함하지 않아요.</p>
            {institution.length === 0 ? <p className="ob-empty">조회된 자동 이체·상환 일정이 없어요.</p> : (
              <ul className="ob-bill-list">
                {institution.map((expense) => (
                  <li className="ob-bill ob-payroll-bill is-readonly" key={expense.scheduleId}>
                    <span className="ob-bill-icon" aria-hidden="true"><ScheduleIcon purpose={expense.purpose} /></span>
                    <span className="ob-bill-name">
                      <b>{expense.itemName}</b>
                      <small>{expense.purpose === 'CARD'
                        ? `이번 청구액 · ${formatMonthDay(expense.expectedProcessingDate) ?? '날짜 확인 중'} 결제 예정`
                        : `${INSTITUTION_SCHEDULE_LABEL[expense.purpose as Exclude<Expense['purpose'], 'LIVING'>]} · 매월 ${expense.dueDay}일`}</small>
                    </span>
                    <strong>{formatWon(expense.amountKrw)}</strong>
                    <small className="ob-schedule-basis ob-bill-meta">{scheduleBasis(expense)}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="ob-section" aria-labelledby="ob-bills-title">
            <div className="ob-section-head">
              <h2 className="ob-section-title" id="ob-bills-title">매달 나가는 돈</h2>
              <span className="ob-payroll-count" aria-live="polite" aria-label="등록된 정기지출 건수">{living.length}건</span>
            </div>
            <p className="ob-note">생활비 정기지출을 확인하고 필요한 항목을 추가하거나 수정할 수 있어요.</p>
            {living.length === 0 ? <p className="ob-empty">등록된 정기지출이 없어요.</p> : (
              <ul className="ob-bill-list">
                {living.map((expense) => {
                  const details = (
                    <>
                      <span className="ob-bill-icon" aria-hidden="true"><Receipt size={20} /></span>
                      <span className="ob-bill-name">
                        <b>{expense.itemName}</b>
                        <small>매월 {expense.dueDay}일 · {SOURCE_TAG[expense.sourceType]}</small>
                      </span>
                      <strong>{formatWon(expense.amountKrw)}</strong>
                      <span className="ob-bill-meta"><small>받는 분·거래처 · {expense.counterpartyLabel || '미입력'}</small><small className="ob-schedule-basis">{scheduleBasis(expense)}</small></span>
                    </>
                  );
                  return (
                    <li key={expense.scheduleId}>
                      <button aria-haspopup="dialog" className="ob-bill ob-payroll-bill" disabled={finishing || savingExpense} onClick={() => { setExpenseError(null); setEditing({ expense }); }} type="button">
                        {details}
                        <ChevronRight aria-hidden="true" className="ob-choice-chevron" size={18} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <button aria-haspopup="dialog" className="ob-bill-add" disabled={finishing || savingExpense} onClick={() => { setExpenseError(null); setEditing({ expense: null }); }} type="button">＋ 정기지출 추가</button>
            {publicDemo && (
              <div className="ob-demo-bill-note" role="note">
                <Info aria-hidden="true" size={17} />
                <div>
                  <b>정기지출 체험 안내</b>
                  <p>생활비를 추가하거나 수정·제외하면 배분 예상액과 캘린더에도 반영돼요. 1만 원 단위, 생활비 정기지출 합계 160만 원까지 체험할 수 있어요. 가상 정보만 입력해 주세요.</p>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <div className="consent-action connect-action">
        {finishError && <p className="connect-action-note" role="alert">{finishError}</p>}
        <button className="button button--primary full-width" disabled={!draft || !expenses.data || loading || failed || finishing || savingExpense || payrollOpen || !!editing || lookupState.status !== 'ready'} onClick={() => void finish()} type="button">
          {finishing ? '저장하는 중…' : '내 대시보드 보기'}
        </button>
      </div>

      {payrollOpen && draft && (
        <PayrollSheet accounts={bankAccounts} draft={draft} onClose={() => setPayrollOpen(false)} onSave={(next) => { if (requestRef.current || lookupState.status !== 'ready') return; setEdited(previous => ({ ...previous, ...next })); setPayrollOpen(false); setFinishError(null); }} />
      )}
      {editing && uncertainExpense && (
        <BottomSheet title="정기지출 저장 확인" onClose={() => {}} closable={false}>
          <p className="ob-form-note">저장 결과를 아직 확인하지 못했어요. 중복 등록을 막기 위해 같은 내용으로 다시 확인해 주세요.</p>
          <p>{uncertainExpense.itemName} · {formatWon(uncertainExpense.amountKrw)} · 매월 {uncertainExpense.dueDay}일</p>
          {expenseError && <p className="ob-sheet-error" role="alert">{expenseError}</p>}
          <button type="button" className="button button--primary pd-primary" disabled={savingExpense} onClick={() => void saveExpense(uncertainExpense)}>{savingExpense ? '확인하는 중…' : '같은 저장 요청 다시 확인'}</button>
        </BottomSheet>
      )}
      {editing && !uncertainExpense && (
        <ExpenseSheet
          publicDemo={publicDemo}
          accounts={publicDemo ? bankAccounts.filter(account => account.accountRef === draft?.livingAccountRef) : bankAccounts}
          defaultAccountRef={lookupState.status === 'ready' ? draft?.livingAccountRef ?? '' : ''}
          error={expenseError}
          expense={editing.expense}
          // 저장 중에 닫으면 늦게 온 저장 응답이 새로 연 시트까지 닫을 수 있어, 저장이 끝날 때까지 닫지 않는다.
          onClose={() => { if (!savingExpense) setEditing(null); }}
          onSave={(change) => void saveExpense(change)}
          saving={savingExpense}
        />
      )}
    </div>
  );
}

function ScheduleIcon({ purpose }: { purpose: Expense['purpose'] }) {
  if (purpose === 'CARD') return <CreditCard size={20} />;
  if (purpose === 'DEBT') return <Landmark size={20} />;
  return <PiggyBank size={20} />;
}
