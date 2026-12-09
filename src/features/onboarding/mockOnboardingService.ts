import type { PayrollLookup, SavedPayroll } from './payrollDraft';
import type { HomeAccount } from '../../api/home';
import { demoMaturity } from './demoMaturity';
import {
  OnboardingApiError,
  type Assets,
  type ClassificationCategory,
  type Expense,
  type ExpenseEdit,
  type Expenses,
  type OnboardingService,
  type UnclearTransaction,
} from '../../api/onboarding';

/**
 * API-05, 07~11 Mock (12/3 화면 시연용). 형식은 OpenAPI와 같고, 금액은 시연 HTML(목업)과 같은 값을 쓴다.
 * 실제 API가 준비되면 화면의 기본 서비스를 apiOnboardingService로 바꾼다.
 * 주소 뒤에 ?mock=시나리오 를 붙여 상태를 바꿔볼 수 있다.
 * - success(기본)
 * - score-pending: 구성 지표 미산출(currentScore=null)
 * - partial: 증권 조회 실패로 투자 금액 미확인(null)
 * - assets-failed: 자산 조회 실패
 * - no-question: 용도 확인이 필요한 거래 없음
 * - save-failed: 급여 정보 저장 실패
 * - incomplete: 설정 완료 확인 실패(completed=false)
 */
export type OnboardingMockScenario = 'success' | 'score-pending' | 'partial' | 'assets-failed' | 'no-question' | 'salary-question' | 'save-failed' | 'incomplete';

const SCENARIOS: OnboardingMockScenario[] = ['success', 'score-pending', 'partial', 'assets-failed', 'no-question', 'salary-question', 'save-failed', 'incomplete'];
const AS_OF = '2026-11-25T12:00:00+09:00';

export function readOnboardingScenario(search: string): OnboardingMockScenario {
  const value = new URLSearchParams(search).get('mock');
  return SCENARIOS.find((item) => item === value) ?? 'success';
}

export const MOCK_SALARY_ACCOUNT = 'P01-B001';

function baseAssets(): Assets {
  return {
    payrollRecommendation: { salaryAccountRef: MOCK_SALARY_ACCOUNT, employer: '우리기획', payday: 25, sampleCount: 4 },
    accounts: [
      { accountRef: MOCK_SALARY_ACCOUNT, label: '우리 급여통장', maskedNumber: '4821', institution: 'BANK', kind: 'BANK', balanceKrw: 350000, withdrawableKrw: 350000, asOf: AS_OF, riskGrade: 6, isSalaryAccount: true, isLivingAccount: false, certainty: 'CONFIRMED' },
      { accountRef: demoMaturity.accountRef, maturity: demoMaturity.details, label: '우리 자유적금', maskedNumber: '2094', institution: 'BANK', kind: 'SAVING', balanceKrw: 2600000, withdrawableKrw: null, asOf: AS_OF, riskGrade: 6, isSalaryAccount: false, isLivingAccount: false, certainty: 'CONFIRMED' },
      { accountRef: 'P01-SEC001', label: '우리투자증권 종합계좌', maskedNumber: '6582', institution: 'SECURITIES', kind: 'SECURITIES', balanceKrw: 100000, withdrawableKrw: 100000, asOf: AS_OF, riskGrade: 6, isSalaryAccount: false, isLivingAccount: false, certainty: 'CONFIRMED' },
    ],
    holdings: [
      { holdingRef: 'P01-SEC001-BOND', accountRef: 'P01-SEC001', label: '국내 초단기 국채 ETF', currency: 'KRW', valuationKrw: 500000, internalScore: null, riskGrade: 5, officialRiskGrade: 5, gradeSource: '상품 공시', classification: 'CLASSIFIED', pastReturn: null, asOf: AS_OF },
      { holdingRef: 'P01-SEC001-INDEX', accountRef: 'P01-SEC001', label: '국내 주식지수 ETF', currency: 'KRW', valuationKrw: 1000000, internalScore: null, riskGrade: 2, officialRiskGrade: 2, gradeSource: '상품 공시', classification: 'CLASSIFIED', pastReturn: null, asOf: AS_OF },
    ],
    // 비중 = 각 금액 ÷ (금융자산 + 대출 잔액). 실제로는 서버가 계산해서 준다.
    groups: [
      { kind: 'CASH', amountKrw: 450000, ratio: 0.049724 },
      { kind: 'SAVING', amountKrw: 2600000, ratio: 0.287293 },
      { kind: 'INVESTMENT', amountKrw: 1500000, ratio: 0.165746 },
      { kind: 'DEBT', amountKrw: 4500000, ratio: 0.497238 },
    ],
    financialAssetsKrw: 4550000,
    debtKrw: 4500000,
    netAssetsKrw: 50000,
    currentScore: 2.07,
    classifiedKrw: 4200000,
    unclassifiedKrw: 0,
    excludedKrw: 350000,
    scoreDistribution: [{ score: 1, amountKrw: 2700000 }, { score: 2, amountKrw: 500000 }, { score: 5, amountKrw: 1000000 }],
    scorePolicyVersion: 'mock-2026-12',
    scopes: [
      { scope: 'BANK:ACCOUNT', status: 'SUCCESS', asOf: AS_OF, itemCount: 2, allPagesFetched: true, warning: null },
      { scope: 'CARD:ACCOUNT', status: 'SUCCESS', asOf: AS_OF, itemCount: 1, allPagesFetched: true, warning: null },
      { scope: 'SECURITIES:ACCOUNT', status: 'SUCCESS', asOf: AS_OF, itemCount: 2, allPagesFetched: true, warning: null },
    ],
    asOf: AS_OF,
  };
}

/** 은행 홈도 동일한 기존 합성 자산에서 입출금 계좌만 읽는다. 실제 API는 호출하지 않는다. */
export function createMockHomeAccounts(service: Pick<OnboardingService, 'getAssets'>) {
  return async (signal?: AbortSignal): Promise<{ accounts: HomeAccount[] }> => {
    const assets = await service.getAssets(signal);
    signal?.throwIfAborted();
    return {
      accounts: assets.accounts.filter(account => account.institution === 'BANK' && account.kind === 'BANK').map(account => ({
        productName: account.label,
        maskedNumber: account.maskedNumber && /^\d{4}$/.test(account.maskedNumber) ? '****' + account.maskedNumber : account.maskedNumber,
        balanceKrw: account.balanceKrw,
        asOf: account.asOf,
      })),
    };
  };
}

function scenarioAssets(scenario: OnboardingMockScenario): Assets {
  const assets = baseAssets();
  if (scenario === 'score-pending') return { ...assets, currentScore: null, classifiedKrw: null, scoreDistribution: [], scorePolicyVersion: null };
  if (scenario === 'partial') {
    return {
      ...assets,
      holdings: assets.holdings.map((holding) => ({ ...holding, valuationKrw: null })),
      groups: assets.groups.map((group) => (group.kind === 'INVESTMENT' ? { ...group, amountKrw: null, ratio: null } : { ...group, ratio: null })),
      financialAssetsKrw: null,
      netAssetsKrw: null,
      currentScore: null,
      classifiedKrw: null,
      scoreDistribution: [],
      scopes: assets.scopes.map((scope) => (scope.scope === 'SECURITIES:ACCOUNT' ? { ...scope, status: 'FAILED', asOf: null, itemCount: null } : scope)),
    };
  }
  return assets;
}

const mockItemTypes: Record<string, Expense['itemType']> = {
  'EXP-RENT': 'RENT', 'EXP-GAS': 'GAS', 'EXP-ARREARS': 'CARD_BILL', 'EXP-CARD': 'CARD_BILL',
  'EXP-SAVING': 'SAVINGS_AUTO_DEPOSIT', 'EXP-SECURITIES': 'SECURITIES_TRANSFER', 'EXP-LOAN': 'LOAN_INSTALLMENT',
};

function source(scheduleId: string, itemName: string, amountKrw: number, dueDay: number, purpose: Expense['purpose'], expected: string, paymentMethod = 'BANK'): Expense {
  const fromInstitution = purpose !== 'LIVING';
  return {
    scheduleId, itemName, itemType: mockItemTypes[scheduleId], counterpartyLabel: scheduleId === 'EXP-RENT' ? '김민서' : null, amountKrw, dueDay, paymentMethod, paymentAccountRef: MOCK_SALARY_ACCOUNT, purpose, active: true,
    certainty: fromInstitution ? 'CONFIRMED' : 'ESTIMATED', expectedProcessingDate: expected, sourceType: 'MOCK_SOURCE',
    sourceAmountKrw: fromInstitution ? amountKrw : null, sourceExpectedProcessingDate: fromInstitution ? expected : null,
  };
}

/** 월급 후보 입금 확인 예시 (서버가 SALARY를 추정한 경우). */
const SALARY_CANDIDATE: UnclearTransaction = { transactionId: 'P01-TX-SALARY', date: '2026-11-25', label: '우리상사 급여', amountKrw: 3200000, accountRef: MOCK_SALARY_ACCOUNT, recurringDay: null, candidateCategories: ['SALARY', 'OTHER_INCOME'], suggested: 'SALARY' };

function baseExpenses(scenario: OnboardingMockScenario): Expenses {
  return {
    schedules: [
      source('EXP-RENT', '월세', 550000, 5, 'LIVING', '2026-12-05'),
      source('EXP-GAS', '도시가스', 42000, 20, 'LIVING', '2026-12-21'),
    ],
    institutionSchedules: [
      source('EXP-ARREARS', '우리카드 이전 청구 미납 잔액', 40000, 25, 'CARD', '2026-11-25', 'CARD'),
      source('EXP-CARD', '우리카드 카드대금', 600000, 23, 'CARD', '2026-12-23', 'CARD'),
      source('EXP-SAVING', '우리 자유적금 자동납입', 200000, 26, 'SAVING_INVESTMENT', '2026-11-26'),
      source('EXP-SECURITIES', '증권계좌 정기이체', 100000, 27, 'SAVING_INVESTMENT', '2026-11-27'),
      source('EXP-LOAN', '우리 신용대출 약정 원리금', 180000, 30, 'DEBT', '2026-11-30'),
    ],
    needsClassification: scenario === 'no-question' ? [] : scenario === 'salary-question' ? [SALARY_CANDIDATE] : [{ transactionId: 'P01-TX-1112', date: '2026-11-12', label: '이서진', amountKrw: 30000, accountRef: MOCK_SALARY_ACCOUNT, recurringDay: 12, candidateCategories: ['FIXED_LIVING', 'TRANSFER_DUPLICATE'], suggested: null }],
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockOnboardingService({ scenario = 'success', delayMs = 400, savedPayroll = null }: { scenario?: OnboardingMockScenario; delayMs?: number; savedPayroll?: SavedPayroll | null } = {}): OnboardingService & PayrollLookup {
  const expenses = baseExpenses(scenario);
  const replayed = new Map<string, Expenses>();
  let payroll: SavedPayroll | null = savedPayroll ? { ...savedPayroll } : null;
  let newId = 0;
  const snapshot = () => structuredClone(expenses);

  function apply(change: ExpenseEdit) {
    const current = change.scheduleId ? expenses.schedules.find((item) => item.scheduleId === change.scheduleId) : undefined;
    if (change.scheduleId && !current) throw new OnboardingApiError('수정할 정기지출을 찾지 못했어요.', 'INVALID_SCHEDULE');
    if (current) {
      Object.assign(current, change, {
        // 일반 정기지출은 서버와 같이 기존 원천 유형을 유지한다.
        // CUSTOMER_OVERRIDE는 기관 원천에 연결된 수정안에만 사용한다.
        certainty: 'CONFIRMED',
      });
      return;
    }
    newId += 1;
    expenses.schedules.push({
      ...change, scheduleId: `EXP-NEW-${newId}`, certainty: 'CONFIRMED', expectedProcessingDate: null,
      sourceType: 'CUSTOMER_INPUT', sourceAmountKrw: null, sourceExpectedProcessingDate: null,
    });
  }

  return {
    async loadSavedPayroll() {
      await wait(delayMs);
      return payroll ? { ...payroll } : null;
    },
    async getAssets() {
      await wait(delayMs);
      if (scenario === 'assets-failed') throw new OnboardingApiError('자산 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      return scenarioAssets(scenario);
    },
    async getExpenses() {
      await wait(delayMs);
      return snapshot();
    },
    async saveExpenses(changes, idempotencyKey) {
      await wait(delayMs);
      const previous = replayed.get(idempotencyKey);
      if (previous) return structuredClone(previous);
      changes.forEach(apply);
      const result = snapshot();
      replayed.set(idempotencyKey, result);
      return structuredClone(result);
    },
    async classifyTransaction(transactionId, category: ClassificationCategory) {
      await wait(delayMs);
      const target = expenses.needsClassification.find((item) => item.transactionId === transactionId);
      if (!target) throw new OnboardingApiError('이미 확인한 거래예요.', 'CLASSIFICATION_CONFLICT');
      expenses.needsClassification = expenses.needsClassification.filter((item) => item !== target);
      // 서버가 정기 생활비로 확정한 거래를 정기지출 목록에 올려 주는 상황을 흉내 낸다.
      if (category === 'FIXED_LIVING') {
        expenses.schedules.push({
          scheduleId: `EXP-${transactionId}`, itemType: 'LIVING_TRANSFER', itemName: '정기 생활비', counterpartyLabel: target.label, amountKrw: target.amountKrw, dueDay: Number(target.date.slice(8, 10)),
          paymentMethod: 'BANK', paymentAccountRef: MOCK_SALARY_ACCOUNT, purpose: 'LIVING', active: true, certainty: 'CONFIRMED',
          expectedProcessingDate: null, sourceType: 'CUSTOMER_INPUT', sourceAmountKrw: null, sourceExpectedProcessingDate: null,
        });
      }
      return { transactionId, category };
    },
    async savePayroll(input) {
      await wait(delayMs);
      if (scenario === 'save-failed') throw new OnboardingApiError('급여 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      const eligible = baseAssets().accounts.filter((account) => account.kind === 'BANK').map((account) => account.accountRef);
      if (!eligible.includes(input.salaryAccountRef) || !eligible.includes(input.livingAccountRef)) {
        throw new OnboardingApiError('급여·생활비 계좌로 쓸 수 없는 계좌예요.', 'ACCOUNT_INELIGIBLE');
      }
      payroll = { ...input };
      return { ...input };
    },
    async complete() {
      await wait(delayMs);
      if (scenario === 'incomplete') return { next: 'SETTINGS', completed: false };
      if (!payroll) throw new OnboardingApiError('급여 정보를 먼저 저장해 주세요.', 'SETUP_INCOMPLETE');
      return { next: 'DASHBOARD', completed: true };
    },
  };
}

// 자산 화면과 급여·정기지출 화면이 같은 Mock 상태(거래 확인 결과, 정기지출 수정)를 보도록 하나만 만든다.
let shared: { scenario: OnboardingMockScenario; service: OnboardingService & PayrollLookup } | null = null;

export function getDefaultOnboardingService(search: string): OnboardingService & PayrollLookup {
  const scenario = readOnboardingScenario(search);
  if (!shared || shared.scenario !== scenario) shared = { scenario, service: createMockOnboardingService({ scenario }) };
  return shared.service;
}
