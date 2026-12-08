import { useState, type FormEvent } from 'react';
import type { Account, Expense, ExpenseEdit, PaydayShiftRule } from '../../api/onboarding';
import { AmountInput } from '../../components/ui/AmountInput';
import { validPayrollAccount } from './payrollDraft';
import { BottomSheet } from './BottomSheet';
import { accountName, LIVING_ITEMS, LIVING_OTHER, LIVING_CODES, PAYDAY_RULE_NOTICE } from './onboardingView';

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

export type PayrollDraft = {
  employer: string;
  payday: number | null;
  paydayShiftRule: PaydayShiftRule | null;
  notifications: boolean | null;
  salaryAccountRef: string;
  livingAccountRef: string;
};

/** 급여 정보 수정: 회사 이름·급여일·휴일 규칙·급여/생활비 계좌 (기획 F06, API-07은 '내 대시보드 보기'에서 저장) */
export function PayrollSheet({ draft, accounts, onSave, onClose }: { draft: PayrollDraft; accounts: Account[]; onSave: (draft: PayrollDraft) => void; onClose: () => void }) {
  const [employer, setEmployer] = useState(draft.employer);
  const [payday, setPayday] = useState(draft.payday ? String(draft.payday) : '');
  const [salaryAccountRef, setSalaryAccountRef] = useState(validPayrollAccount(draft.salaryAccountRef, accounts) ? draft.salaryAccountRef : '');
  const [livingAccountRef, setLivingAccountRef] = useState(validPayrollAccount(draft.livingAccountRef, accounts) ? draft.livingAccountRef : '');
  const [confirmedRule, setConfirmedRule] = useState(false);
  const valid = (draft.paydayShiftRule === 'PREVIOUS_BUSINESS_DAY' || confirmedRule) && employer.trim().length > 0 && payday !== '' && validPayrollAccount(salaryAccountRef, accounts) && validPayrollAccount(livingAccountRef, accounts);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    onSave({ ...draft, employer: employer.trim(), payday: Number(payday), paydayShiftRule: 'PREVIOUS_BUSINESS_DAY', salaryAccountRef, livingAccountRef });
  }

  return (
    <BottomSheet onClose={onClose} title="급여 정보 수정">
      <form className="ob-form" onSubmit={submit}>
        <label className="ob-field">회사 이름<input maxLength={100} onChange={(event) => setEmployer(event.target.value)} value={employer} /></label>
        <div className="ob-fields">
          <label className="ob-field">매월 급여일
            <select onChange={(event) => setPayday(event.target.value)} value={payday}>
              <option value="">선택</option>
              {DAYS.map((day) => <option key={day} value={day}>{day}일</option>)}
            </select>
          </label>

        </div>
        <p className="ob-form-note">{PAYDAY_RULE_NOTICE}</p>
        {draft.paydayShiftRule !== 'PREVIOUS_BUSINESS_DAY' && <label className="ob-field"><span><input type="checkbox" checked={confirmedRule} onChange={event => setConfirmedRule(event.target.checked)} /> 직전 영업일 보정 규칙을 확인했어요.</span></label>}
        <AccountSelect accounts={accounts} label="급여가 들어오는 계좌" onChange={setSalaryAccountRef} value={salaryAccountRef} />
        <AccountSelect accounts={accounts} label="생활비를 쓰는 계좌" onChange={setLivingAccountRef} value={livingAccountRef} />
        <button className="button button--primary pd-primary" disabled={!valid} type="submit">저장하기</button>
      </form>
    </BottomSheet>
  );
}

function AccountSelect({ accounts, label, value, onChange }: { accounts: Account[]; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="ob-field">{label}
      <select onChange={(event) => onChange(event.target.value)} value={value}>
        {value === '' && <option value="">계좌 선택</option>}
        {accounts.map((account) => <option key={account.accountRef} value={account.accountRef}>{accountName(account)}</option>)}
      </select>
    </label>
  );
}

type ExpenseSheetProps = {
  publicDemo?: boolean;
  expense: Expense | null;
  accounts: Account[];
  defaultAccountRef: string;
  saving: boolean;
  error: string | null;
  onSave: (change: ExpenseEdit) => void;
  onClose: () => void;
};

/** 생활비 정기지출 추가·수정·빼기 (기획 F07, API-09). 실제 자동이체를 바꾸지 않는다. */
export function ExpenseSheet({ publicDemo = false, expense, accounts, defaultAccountRef, saving, error, onSave, onClose }: ExpenseSheetProps) {
  const purpose = expense?.purpose ?? 'LIVING';
  const method = expense ? expense.paymentMethod : 'BANK';
  const paymentMethod = method === 'BANK' || method === 'CARD' ? method : null;
  // 기관 원천 수정안 및 기존 금융 목적 일정은 백엔드에서 활성 수정 불가.
  const editable = !expense || ((purpose === 'LIVING' || purpose === 'OTHER') && expense.sourceType !== 'CUSTOMER_OVERRIDE');
  const otherPurpose = purpose === 'OTHER';
  const known = LIVING_ITEMS.find(name => LIVING_CODES[name] === expense?.itemType);
  const initialItem = expense ? (otherPurpose
    ? (expense.itemType === 'OTHER' ? LIVING_OTHER : '')
    : (known ?? (expense.itemType === 'LIVING_OTHER' ? LIVING_OTHER : ''))) : '';
  const [item, setItem] = useState(initialItem);
  const [otherName, setOtherName] = useState(expense && !known ? expense.itemName : '');
  const [amount, setAmount] = useState(expense?.amountKrw != null ? String(expense.amountKrw) : '');
  const [dueDay, setDueDay] = useState(expense ? String(expense.dueDay) : '');
  const [accountRef, setAccountRef] = useState(expense ? expense.paymentAccountRef ?? '' : defaultAccountRef);
  const [recipient, setRecipient] = useState(expense?.counterpartyLabel ?? '');
  const isOther = item === LIVING_OTHER;
  const label = isOther ? otherName.trim() : expense && known === item ? expense.itemName : item;
  const validAmount = (value: number) => Number.isSafeInteger(value) && value >= 0;
  const validDay = (value: number) => Number.isInteger(value) && value >= 1 && value <= 31;
  const canRemove = Boolean(expense && expense.amountKrw != null && validAmount(expense.amountKrw) && validDay(expense.dueDay) && expense.paymentAccountRef && paymentMethod);
  const demoAmountValid = !publicDemo || (Number(amount) >= 10000 && Number(amount) <= 1600000 && Number(amount) % 10000 === 0);
  const demoDayValid = !publicDemo || (Number(dueDay) >= 11 || (Number(dueDay) >= 1 && Number(dueDay) <= 7));
  const valid = editable && paymentMethod !== null && item !== '' && label.length > 0 && demoAmountValid && demoDayValid
    && amount.trim() !== '' && validAmount(Number(amount)) && validDay(Number(dueDay)) && validPayrollAccount(accountRef, accounts);

  function remove() {
    // 비활성화는 현재 입력 중인 값이 아니라 서버 원본 전체를 그대로 보낸다.
    if (!expense || !canRemove || expense.amountKrw == null || !expense.paymentAccountRef || !paymentMethod || saving) return;
    onSave({
      scheduleId: expense.scheduleId,
      itemType: expense.itemType,
      itemName: expense.itemName,
      counterpartyLabel: expense.counterpartyLabel,
      amountKrw: expense.amountKrw,
      dueDay: expense.dueDay,
      paymentMethod,
      paymentAccountRef: expense.paymentAccountRef,
      purpose: expense.purpose,
      active: false,
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || saving || !paymentMethod) return;
    onSave({
      ...(expense ? { scheduleId: expense.scheduleId } : {}),
      itemType: otherPurpose ? 'OTHER' : LIVING_CODES[item] ?? 'LIVING_OTHER',
      itemName: label,
      counterpartyLabel: recipient.trim() || null,
      amountKrw: Number(amount),
      dueDay: Number(dueDay),
      paymentMethod,
      paymentAccountRef: accountRef,
      purpose,
      active: true,
    });
  }

  if (expense && !editable) {
    return (
      <BottomSheet onClose={onClose} title="정기지출 확인">
        <p className="ob-form-note">{expense.itemName} · 금융 일정은 여기서 수정할 수 없어요.</p>
        {error && <p className="ob-sheet-error" role="alert">{error}</p>}
        <button className="ob-danger" disabled={saving || !canRemove} onClick={remove} type="button">목록에서 빼기</button>
        {!canRemove && <p className="ob-form-note">기존 결제 정보가 확인되지 않아 제외할 수 없어요. 금융정보 연결 상태를 확인해 주세요.</p>}
      </BottomSheet>
    );
  }

  return (
    <BottomSheet onClose={onClose} title={expense ? '정기지출 수정' : '정기지출 추가'}>
      <form className="ob-form" onSubmit={submit}>
        {publicDemo && <p className="ob-form-note">가상 정보로 체험해 주세요. 금액은 1만 원 단위, 출금일은 11~31일 또는 1~7일, 출금 계좌는 준비된 급여통장만 지원해요. 생활비 정기지출 합계는 160만 원까지 가능해요.</p>}
        <label className="ob-field">정기지출 항목
          <select onChange={(event) => setItem(event.target.value)} value={item}>
            <option value="">항목 선택</option>
            {otherPurpose ? <option value={LIVING_OTHER}>기타 정기지출</option> : (
              <optgroup label="생활비">
                {[...LIVING_ITEMS, LIVING_OTHER].map((name) => <option key={name} value={name}>{name}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        <label className="ob-field">받는 분·거래처 (선택)<input maxLength={100} placeholder="예: 김민서" value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
        {isOther && <label className="ob-field">기타 항목 이름<input maxLength={100} onChange={(event) => setOtherName(event.target.value)} placeholder="예: 학원비" value={otherName} /></label>}
        <div className="ob-fields">
          <AmountInput label="금액" onChange={setAmount} placeholder="예: 550000" thousands value={amount} />
          <label className="ob-field">매월 출금일
            <select onChange={(event) => setDueDay(event.target.value)} value={dueDay}>
              <option value="">선택</option>
              {DAYS.filter(day => !publicDemo || day <= 7 || day >= 11).map((day) => <option key={day} value={day}>{day}일</option>)}
            </select>
          </label>
        </div>
        <AccountSelect accounts={accounts} label="출금 계좌" onChange={setAccountRef} value={accountRef} />
        <p className="ob-form-note">실제 자동이체는 바뀌지 않아요. 날짜가 없는 달은 말일로 계산해요.</p>
        {publicDemo && amount !== '' && !demoAmountValid && <p className="ob-sheet-error" role="status">1만 원 이상 160만 원 이하의 1만 원 단위 금액을 입력해 주세요.</p>}
        {error && <p className="ob-sheet-error" role="alert">{error}</p>}
        <button className="button button--primary pd-primary" disabled={!valid || saving} type="submit">{saving ? '저장하는 중…' : '저장하기'}</button>
        {expense && <button className="ob-danger" disabled={saving || !canRemove} onClick={remove} type="button">목록에서 빼기</button>}
        {expense && !canRemove && <p className="ob-form-note">{expense.amountKrw == null ? '금액을 확인 중인 항목이라 지금은 뺄 수 없어요. 금액을 입력해 저장한 뒤 빼 주세요.' : !expense.paymentAccountRef && paymentMethod ? '출금 계좌를 선택해 저장한 뒤 목록에서 빼 주세요.' : '기존 결제수단이 확인되지 않아 제외할 수 없어요. 금융정보 연결 상태를 확인해 주세요.'}</p>}
      </form>
    </BottomSheet>
  );
}
