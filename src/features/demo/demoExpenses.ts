import type { Expense, ExpenseEdit, Expenses } from '../../api/onboarding';
import { BANK, expenses, variantForSchedules } from './publicScenario';

export const DEMO_EXPENSE_GUIDE = '생활비 정기지출은 1만 원 단위로 등록할 수 있어요. 출금일은 11~31일 또는 1~7일, 계좌는 급여통장으로 선택해 주세요. 전체 생활비 정기지출은 160만 원까지 체험할 수 있어요.';
const TYPES = ['RENT','MAINTENANCE_FEE','GAS','ELECTRICITY','WATER','TELECOM','INSURANCE','LIVING_TRANSFER','LIVING_OTHER'];
const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const validText = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= 100;
const validRecipient = (x: unknown) => x === null || validText(x);
const validAmount = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 10000 && x <= 1600000 && x % 10000 === 0;
const validDay = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && ((x >= 11 && x <= 31) || (x >= 1 && x <= 7));
export const expenseDate = (day: number) => (day >= 11 ? '2026-12-' : '2027-01-') + String(day).padStart(2,'0');
function validEdit(x: unknown): x is ExpenseEdit {
  return isRecord(x) && (x.scheduleId === undefined || typeof x.scheduleId === 'string') &&
    typeof x.itemType === 'string' && TYPES.includes(x.itemType) && validText(x.itemName) && validRecipient(x.counterpartyLabel) &&
    validAmount(x.amountKrw) && validDay(x.dueDay) && x.paymentMethod === 'BANK' && x.paymentAccountRef === BANK &&
    x.purpose === 'LIVING' && typeof x.active === 'boolean';
}
export function validExpenseSchedules(value: unknown): value is Expense[] {
  if (!Array.isArray(value) || value.length > 100) return false;
  const ids = new Set<string>();
  for (const row of value) {
    if (!isRecord(row)) return false;
    const fields: Record<string, unknown> = row;
    if (!validEdit(row) || !row.scheduleId || !/^(P01-EXP-(RENT|TEL)|demo-expense-[\w-]+)$/.test(row.scheduleId) || ids.has(row.scheduleId)) return false;
    if ((fields.sourceType !== 'MOCK_SOURCE' && fields.sourceType !== 'CUSTOMER_INPUT') ||
        fields.certainty !== (row.active ? 'CONFIRMED' : 'UNKNOWN') ||
        fields.expectedProcessingDate !== (row.active ? expenseDate(row.dueDay as number) : null) ||
        fields.sourceAmountKrw !== null || fields.sourceExpectedProcessingDate !== null) return false;
    ids.add(row.scheduleId);
  }
  return !!variantForSchedules(value as Expense[]);
}
export function expenseResponse(schedules: Expense[]): Expenses {
  return { ...expenses(), schedules: structuredClone(schedules) };
}
export function applyExpenseChanges(schedules: Expense[], changes: unknown, uuid: () => string): Expense[] {
  if (!Array.isArray(changes) || changes.length !== 1 || !validEdit(changes[0])) throw new Error(DEMO_EXPENSE_GUIDE);
  const change = changes[0] as ExpenseEdit;
  const next = structuredClone(schedules);
  const i = change.scheduleId === undefined ? -1 : next.findIndex(row => row.scheduleId === change.scheduleId && row.active);
  if (change.scheduleId !== undefined && i < 0) throw new Error('수정할 생활비 정기지출을 찾을 수 없어요.');
  if (i < 0 && (!change.active || next.length >= 100)) throw new Error('더 등록할 수 없어요. 체험을 초기화해 주세요.');
  const original = i >= 0 ? next[i] : null;
  if (!change.active && original) {
    next[i] = { ...original, active:false, expectedProcessingDate:null, certainty:'UNKNOWN' };
  } else {
    const row: Expense = { ...change, itemName:change.itemName.trim(), counterpartyLabel:change.counterpartyLabel?.trim() || null,
      scheduleId:original?.scheduleId ?? 'demo-expense-'+uuid(),
      sourceType:original?.sourceType ?? 'CUSTOMER_INPUT',
      expectedProcessingDate:expenseDate(change.dueDay), certainty:'CONFIRMED',
      sourceAmountKrw:null, sourceExpectedProcessingDate:null };
    if (i >= 0) next[i] = row; else next.push(row);
  }
  if (!validExpenseSchedules(next)) throw new Error('생활비 정기지출 합계는 160만 원까지 체험할 수 있어요. 금액을 조정해 주세요.');
  return next;
}
