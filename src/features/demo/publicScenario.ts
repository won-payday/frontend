import type { Assets, Expenses, PayrollSettings } from '../../api/onboarding';
import type { Calendar, CalendarEntry, PlanLine, Salary } from '../../api/dashboard';
import type { Candidate } from '../../api/analysis';
import scenario from './publicScenario.json';

// 날짜별 P01 원천 및 검산 수치. 실제 모델 발언이나 실행 증빙이 아니다.
export const DEMO_DATE = scenario.day.date;
export const AS_OF = scenario.day.asOf;
export const SALARY_ID = 'demo-p01-salary';
export const PLAN_ID = 'demo-p01-plan';
export const PRINCIPAL = scenario.day.selectableMaxKrw;
export const MANDATORY = scenario.day.mandatoryKrw;
export const SURPLUS = scenario.day.discretionaryKrw;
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
export function assets(executed: boolean): Assets {
  const value = structuredClone(scenario.assets) as Assets;
  if (executed) {
    // 고정 전액 입금 후의 사전 산술 값. 매수·수익·점수는 산출하지 않는다.
    for (const account of value.accounts) {
      if (account.accountRef === BANK) account.balanceKrw = account.withdrawableKrw = 2400000;
      if (account.accountRef === SEC) account.balanceKrw = account.withdrawableKrw = 2050000;
    }
  }
  return value;
}
export const expenses = (): Expenses => structuredClone(scenario.expenses) as Expenses;
export function salary(applied: boolean, recommend: boolean): Salary {
  return { salaryId: SALARY_ID, employerLabel: '모의회사 P01', creditedDate: scenario.day.creditedDate,
    creditedAt: null, amountKrw: scenario.day.salaryKrw, selectableMaxKrw: applied ? null : PRINCIPAL,
    currency: 'KRW', existingPlanId: applied ? PLAN_ID : null, eligibility: applied ? 'ALREADY_PLANNED' : 'ELIGIBLE',
    requiredReserveKrw: recommend && !applied ? MANDATORY : null, allocatableSurplusKrw: recommend && !applied ? SURPLUS : null,
    allocationRecommended: recommend && !applied, allocationRecommendationStatus: !recommend ? 'NOT_REQUESTED' : applied ? 'INELIGIBLE' : 'RECOMMENDED' };
}
const makeLine = (id: string, category: PlanLine['category'], purpose: PlanLine['purpose'], amountKrw: number, targetLabel: string, targetRef: string, executionDate: string|null = null, timing: PlanLine['timing'] = 'KEEP'): PlanLine => ({
  lineId: id, category, purpose, amountKrw, targetLabel, targetRef, targetAccountRef: BANK,
  existingFundingKrw: 0, executionTotalKrw: timing === 'KEEP' ? null : amountKrw,
  executionDate, deadline: null, timing, quoteRef: null, conditions: timing === 'NOW' ? ['증권계좌 예수금 입금만 체험합니다. 실제 매수나 수익을 보장하지 않아요.'] : [], effects: [], certainty: timing === 'NOW' ? 'CONDITIONAL' : 'CONFIRMED',
});
export const opening: Record<Role, string> = {
  PUDDING: '생활비 125만 원과 기존 약정을 먼저 확보하고, 남은 105만 원은 현금으로 유지할게요.',
  WIBEE: '대출 약정 50만 원을 확보해요. 추가 상환 조건이 확인되지 않아 남은 돈은 통장에 두는 안이에요.',
  DOOJI: '필수 금액 205만 원을 먼저 확보하고, 남은 105만 원은 증권계좌 예수금으로 넣는 안이에요.',
};
export function candidate(role: Role): Candidate {
  const prefix = candidateId(role);
  return { candidateId: prefix, role, selectable: true, totalNewAllocationKrw: PRINCIPAL, lines: [
    makeLine(prefix+'-living', 'LIVING', 'LIVING_RESERVE', scenario.day.livingKrw, '생활비 확보', BANK),
    makeLine(prefix+'-loan', 'REQUIRED_DEBT', 'REQUIRED_PAYMENT', scenario.day.debtKrw, '우리 플랫폼WON주택대출', 'P01-L001', scenario.day.scheduled.loan),
    makeLine(prefix+'-saving', 'SAVING', 'SAVING_DEPOSIT', scenario.day.savingKrw, '우리자유적금', 'P01-S-FREE', scenario.day.scheduled.savingsProcessing),
    role === 'DOOJI'
      ? makeLine(prefix+'-investment', 'INVESTMENT', 'SECURITIES_DEPOSIT', SURPLUS, '모의 증권계좌 (예수금)', SEC, DEMO_DATE, 'NOW')
      : makeLine(prefix+'-cash', 'EXTRA_CASH', 'EXTRA_CASH_RESERVE', SURPLUS, '추가 현금 확보', BANK),
  ], premises: ['P01 고정 시연 조건 · 필수 생활비와 자동처리 예정액 우선 확보', '사전 구성된 합성 분석 응답'],
    finalReason: opening[role], advantages: [role === 'DOOJI' ? '직접 입금 흐름을 체험할 수 있어요.' : '선택 여유금을 현금으로 유지해요.'],
    drawbacks: [role === 'DOOJI' ? '증권계좌 입금은 투자상품 매수와 달라요.' : role === 'WIBEE' ? '미확인 추가 상환 조건은 적용하지 않아요.' : '추가 저축·투자 배정은 하지 않아요.'], issues: [] };
}
export function calendar(month: string, executed: boolean): Calendar {
  const entry = (id: string,date:string,label:string,amountKrw:number|null,direction:CalendarEntry['direction'],state:CalendarEntry['state']):CalendarEntry => ({
    entryId:id,date,label,amountKrw,direction,state,certainty:state==='ESTIMATED'?'ESTIMATED':'CONFIRMED',
  });
  const s = scenario.day.scheduled;
  const entries = [
    entry('demo-salary',scenario.day.creditedDate,'모의회사 P01 급여',scenario.day.salaryKrw,'IN','POSTED'),
    entry('demo-rent',s.rent,'월세',650000,'OUT','SCHEDULED'),
    entry('demo-tel',s.telecom,'통신비',100000,'OUT','SCHEDULED'),
    entry('demo-variable',s.variableForecast,'예상 생활비',scenario.day.variableForecastKrw,'OUT','ESTIMATED'),
    entry('demo-saving',s.savingsProcessing,'우리자유적금',scenario.day.savingKrw,'OUT','SCHEDULED'),
    entry('demo-loan',s.loan,'대출 약정 납부',scenario.day.debtKrw,'OUT','SCHEDULED'),
    entry('demo-card',s.cardProcessing,'카드 결제',300000,'OUT','SCHEDULED'),
    entry('demo-next-payday',scenario.day.nextPayday,'급여 입금 예정',null,'IN','ESTIMATED'),
    ...(executed ? [entry('demo-investment',DEMO_DATE,'증권계좌 모의 입금',SURPLUS,'OUT','POSTED')] : []),
  ].filter(item=>item.date.startsWith(month+'-')).sort((a,b)=>a.date.localeCompare(b.date));
  return {month,entries,days:[...new Set(entries.map(item=>item.date))].map(date=>{
    const same=entries.filter(item=>item.date===date);
    return {date,marker:same.some(item=>item.direction==='IN')?'IN':'OUT',entries:same};
  })};
}
