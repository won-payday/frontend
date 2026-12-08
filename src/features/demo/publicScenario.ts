import type { Assets, Expense, Expenses, PayrollSettings } from '../../api/onboarding';
import type { Calendar, CalendarEntry, PlanLine, Salary } from '../../api/dashboard';
import type { Candidate } from '../../api/analysis';
import scenario from './publicScenario.json';
import expenseFixture from './publicExpensePresets.json';

// 정적 검산 fixture만 사용한다. 브라우저에 금융 계산 엔진을 복제하지 않는다.
export const DEMO_DATE = scenario.day.date;
export const AS_OF = scenario.day.asOf;
export const EXEC_AS_OF = scenario.executionAsOf;
export const SALARY_ID = 'demo-p01-salary';
export const PLAN_ID = 'demo-p01-plan';
export const PRINCIPAL = scenario.day.selectableMaxKrw;
export const MANDATORY = scenario.day.mandatoryKrw;
export const SURPLUS = scenario.day.discretionaryKrw;
export const PRESETS = scenario.presets;
export const SUPPORTED_PRINCIPALS = PRESETS.map(p => p.principalKrw);
export type Preset = typeof PRESETS[number];
export type ExpenseVariant = typeof expenseFixture.variants[number];
export const EXPENSE_VARIANTS = expenseFixture.variants;
export const BASE_EXPENSE_VARIANT = EXPENSE_VARIANTS.find(v => v.billsKrw === 750000)!;
export const variantForBills = (billsKrw: number) => EXPENSE_VARIANTS.find(v => v.billsKrw === billsKrw);
export const variantForSchedules = (schedules: Expense[]) => variantForBills(schedules.filter(e => e.active).reduce((sum,e) => sum + (e.amountKrw ?? 0), 0));
export const presetFor = (amount: unknown, variant = BASE_EXPENSE_VARIANT) => variant.presets.find(p => p.principalKrw === amount);
export const supportedAmountsForReserve = (reserve: number | null) => EXPENSE_VARIANTS.find(v => v.mandatoryKrw === reserve)?.presets.map(p => p.principalKrw) ?? [];
export const BANK = 'P01-B001';
export const SEC = 'P01-SEC001';
export const ROLES = ['PUDDING', 'WIBEE', 'DOOJI'] as const;
export type Role = typeof ROLES[number];
export const isRole = (value: unknown): value is Role => ROLES.some(role => role === value);
export const candidateId = (role: Role) => 'demo-candidate-' + role;
export const payroll = (notifications: boolean): PayrollSettings => ({
  salaryAccountRef: BANK, livingAccountRef: BANK, employer: '모의회사 P01',
  payday: scenario.day.payday, paydayShiftRule: 'PREVIOUS_BUSINESS_DAY', notifications,
});
export function assets(executed: boolean, configured = false, variant = BASE_EXPENSE_VARIANT): Assets {
  const value = structuredClone(executed ? scenario.assetsAfterDirectDeposit : scenario.assets) as Assets;
  if (executed) {
    for (const a of value.accounts) {
      if (a.accountRef === BANK) a.balanceKrw = a.withdrawableKrw = variant.after.bankKrw;
      if (a.accountRef === SEC) a.balanceKrw = a.withdrawableKrw = variant.after.secKrw;
    }
    value.classifiedKrw = variant.after.classifiedKrw;
    value.excludedKrw = variant.after.excludedKrw;
    value.currentScore = variant.after.currentScore;
    for (const bin of value.scoreDistribution) if (bin.score === 1) bin.amountKrw = variant.after.score1Krw;
  }
  if (configured) for (const a of value.accounts) a.isLivingAccount = a.accountRef === BANK;
  return value;
}
export const expenses = (): Expenses => structuredClone(scenario.expenses) as Expenses;
export function salary(applied: boolean, recommend: boolean, variant = BASE_EXPENSE_VARIANT): Salary {
  return { salaryId: SALARY_ID, employerLabel: '모의회사 P01', creditedDate: scenario.day.creditedDate,
    creditedAt: null, amountKrw: scenario.day.salaryKrw, selectableMaxKrw: applied ? null : PRINCIPAL,
    currency: 'KRW', existingPlanId: applied ? PLAN_ID : null, eligibility: applied ? 'ALREADY_PLANNED' : 'ELIGIBLE',
    requiredReserveKrw: recommend && !applied ? variant.mandatoryKrw : null, allocatableSurplusKrw: recommend && !applied ? variant.surplusKrw : null,
    allocationRecommended: recommend && !applied, allocationRecommendationStatus: !recommend ? 'NOT_REQUESTED' : applied ? 'INELIGIBLE' : 'RECOMMENDED' };
}
const won = (n: number) => n.toLocaleString('ko-KR') + '원';
const makeLine = (id: string, category: PlanLine['category'], purpose: PlanLine['purpose'], amountKrw: number, targetLabel: string, targetRef: string, executionDate: string|null = null, timing: PlanLine['timing'] = 'KEEP'): PlanLine => ({
  lineId: id, category, purpose, amountKrw, targetLabel, targetRef, targetAccountRef: BANK,
  existingFundingKrw: 0, executionTotalKrw: timing === 'KEEP' ? null : amountKrw,
  executionDate, deadline: null, timing, quoteRef: null, conditions: timing === 'NOW' ? ['증권계좌 예수금 입금만 체험합니다. 실제 매수나 수익을 보장하지 않아요.'] : [], effects: [], certainty: timing === 'NOW' ? 'CONDITIONAL' : 'CONFIRMED',
});
const defaultPreset = PRESETS[PRESETS.length - 1];
export function opening(role: Role, preset: Preset = defaultPreset, variant = BASE_EXPENSE_VARIANT): string {
  const base = role === 'PUDDING' ? '생활비 '+won(variant.livingKrw)+'과 기존 약정을 먼저 확보해요.' : role === 'WIBEE' ? '대출 약정 50만 원을 확보해요. 미확인 추가 상환 조건은 적용하지 않아요.' : '필수 금액 '+won(variant.mandatoryKrw)+'을 먼저 확보해요.';
  return base + (preset.surplusKrw === 0 ? ' 선택한 원금 전액을 필수 배정에 사용해요.' :
    role === 'DOOJI' && preset.direct ? ' 남은 '+won(preset.surplusKrw)+'은 증권계좌 예수금으로 넣는 안이에요.' : ' 남은 '+won(preset.surplusKrw)+'은 통장에 유지해요.');
}
export function candidate(role: Role, preset: Preset = defaultPreset, variant = BASE_EXPENSE_VARIANT): Candidate {
  const prefix = candidateId(role);
  const direct = role === 'DOOJI' && preset.direct;
  const saving = makeLine(prefix+'-saving', 'SAVING', 'SAVING_DEPOSIT', scenario.day.savingKrw, '우리자유적금', 'P01-S-FREE', scenario.day.scheduled.savingsProcessing);
  saving.effects = [{metric:'BONUS_INTEREST',label:'계약 전체 만기 우대이자 차액(세전, 해당 회차 인정·만기 유지 가정)',amountKrw:scenario.savingBonus.amountKrw,score:null,certainty:'CONDITIONAL',comparisonEndDate:scenario.savingBonus.maturityDate,taxBasis:'PRE_TAX',evidenceSummary:'기존 납입 이력과 1회 추가 인정 조건 검산. 모의 약정·인정 마감·만기 유지 재확인. 다른 효과와 합산 금지.'}];
  const lines = [
    makeLine(prefix+'-living', 'LIVING', 'LIVING_RESERVE', variant.livingKrw, '생활비 확보', BANK),
    makeLine(prefix+'-loan', 'REQUIRED_DEBT', 'REQUIRED_PAYMENT', scenario.day.debtKrw, '우리 플랫폼WON주택대출', 'P01-L001', scenario.day.scheduled.loan),
    saving,
  ];
  if (preset.surplusKrw > 0) {
    const optional = direct
      ? makeLine(prefix+'-investment', 'INVESTMENT', 'SECURITIES_DEPOSIT', preset.surplusKrw, '모의 증권계좌 (예수금)', SEC, DEMO_DATE, 'NOW')
      : makeLine(prefix+'-cash', 'EXTRA_CASH', 'EXTRA_CASH_RESERVE', preset.surplusKrw, '추가 현금 확보', BANK);
    if (direct) optional.effects = [{metric:'POST_DEPOSIT_SCORE',label:'해당 증권 입금 직후 예상 구성(다른 거래·매수 미반영)',amountKrw:null,score:variant.after.currentScore,certainty:'CONDITIONAL',comparisonEndDate:DEMO_DATE,taxBasis:'UNKNOWN',evidenceSummary:'조회된 분류 자산 및 입출금 재원 검산. 예수금 입금만 가정.'}];
    lines.push(optional);
  }
  return { candidateId: prefix, role, selectable: true, totalNewAllocationKrw: preset.principalKrw, lines,
    premises: ['필수 생활비와 자동처리 예정액 우선 확보', '사전 구성된 합성 분석 응답'],
    finalReason: opening(role,preset,variant), advantages: [direct ? '직접 입금 흐름을 체험할 수 있어요.' : preset.surplusKrw === 0 ? '필수 지출 전액을 확보해요.' : '선택 여유금을 현금으로 유지해요.'],
    drawbacks: [direct ? '증권계좌 입금은 투자상품 매수와 달라요.' : role === 'WIBEE' ? '미확인 추가 상환 조건은 적용하지 않아요.' : '추가 저축·투자 배정은 하지 않아요.'], issues: [] };
}
export function calendar(month: string, executed: boolean, directPending = false, schedules = expenses().schedules, variant = BASE_EXPENSE_VARIANT): Calendar {
  const entries = (structuredClone(scenario.calendarEntries) as CalendarEntry[]).filter(e => !['demo-rent','demo-tel'].includes(e.entryId));
  for (const expense of schedules) if (expense.active && expense.expectedProcessingDate !== null) entries.push({entryId:expense.scheduleId==='P01-EXP-RENT'?'demo-rent':expense.scheduleId==='P01-EXP-TEL'?'demo-tel':expense.scheduleId,date:expense.expectedProcessingDate,label:expense.itemName,amountKrw:expense.amountKrw,direction:'OUT',state:'SCHEDULED',certainty:expense.certainty});
  if (executed || directPending) entries.push({entryId:'demo-investment',date:DEMO_DATE,label:executed?'저축·투자 납입':'증권계좌 입금 예정',amountKrw:variant.surplusKrw,direction:'OUT',state:executed?'POSTED':'ESTIMATED',certainty:executed?'CONFIRMED':'CONDITIONAL'});
  const visible=entries.filter(item=>item.date.startsWith(month+'-')).sort((a,b)=>a.date.localeCompare(b.date));
  return {month,entries:visible,days:[...new Set(visible.map(item=>item.date))].map(date=>{
    const same=visible.filter(item=>item.date===date);
    return {date,marker:same.some(item=>item.direction==='IN')?'IN':'OUT',entries:same};
  })};
}
export const LIVING_FIXED = scenario.day.fixedAndCardKrw;
export const LIVING_VARIABLE = scenario.day.variableForecastKrw;

// API-03/04 use institution:scope keys, whereas API-05 exposes endpoint labels.
export function syncScopes(): import('../../api/sync').ScopeResult[] {
  const keys: Record<string,string> = {
    'BANK-001':'BANK:ACCOUNT','BANK-002':'BANK:SAVINGS','BANK-003':'BANK:ACCOUNT_DETAIL',
    'BANK-004':'BANK:TRANSACTION','BANK-008':'BANK:LOAN','BANK-009':'BANK:LOAN_DETAIL',
    'BANK-010':'BANK:LOAN_TRANSACTION','BANK-014':'BANK:AUTO_TRANSFER','CARD-004':'CARD:BILL',
    'CARD-005':'CARD:BILL_DETAIL','WOORICARD':'CARD:TRANSACTION','SEC-001':'SECURITIES:ACCOUNT',
    'SEC-002':'SECURITIES:ACCOUNT_DETAIL','SEC-003':'SECURITIES:TRANSACTION','SEC-004':'SECURITIES:HOLDING',
  };
  return assets(false).scopes.map(scope=>({...scope,scope:keys[scope.scope]}));
}
