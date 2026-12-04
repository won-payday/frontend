import { useState, type FormEvent } from 'react';
import type { Account, Expense, ExpenseEdit, PaydayShiftRule } from '../../api/onboarding';
import { AmountInput } from '../../components/ui/AmountInput';
import { BottomSheet } from './BottomSheet';
import { accountName, LIVING_ITEMS, LIVING_OTHER, SHIFT_RULE_LABEL } from './onboardingView';

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

export type PayrollDraft = {
  employer: string;
  payday: number | null;
  paydayShiftRule: PaydayShiftRule;
  notifications: boolean;
  salaryAccountRef: string;
  livingAccountRef: string;
};

/** 급여 정보 수정: 회사 이름·급여일·휴일 규칙·급여/생활비 계좌 (기획 F06, API-07은 '내 대시보드 보기'에서 저장) */
export function PayrollSheet({ draft, accounts, onSave, onClose }: { draft: PayrollDraft; accounts: Account[]; onSave: (draft: PayrollDraft) => void; onClose: () => void }) {
  const [employer, setEmployer] = useState(draft.employer);
  const [payday, setPayday] = useState(draft.payday ? String(draft.payday) : '');
  const [rule, setRule] = useState<PaydayShiftRule>(draft.paydayShiftRule);
  const [salaryAccountRef, setSalaryAccountRef] = useState(draft.salaryAccountRef);
  const [livingAccountRef, setLivingAccountRef] = useState(draft.livingAccountRef);
  const valid = employer.trim().length > 0 && payday !== '' && salaryAccountRef !== '' && livingAccountRef !== '';

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    onSave({ ...draft, employer: employer.trim(), payday: Number(payday), paydayShiftRule: rule, salaryAccountRef, livingAccountRef });
  }

  return (
    <BottomSheet onClose={onClose} title="급여 정보 수정">
      <form className="ob-form" onSubmit={submit}>
        <label className="ob-field">회사 이름<input maxLength={50} onChange={(event) => setEmployer(event.target.value)} value={employer} /></label>
        <div className="ob-fields">
          <label className="ob-field">매월 급여일
            <select onChange={(event) => setPayday(event.target.value)} value={payday}>
              <option value="">선택</option>
              {DAYS.map((day) => <option key={day} value={day}>{day}일</option>)}
            </select>
          </label>
          <label className="ob-field">급여일이 휴일이면
            <select onChange={(event) => setRule(event.target.value as PaydayShiftRule)} value={rule}>
              {(Object.keys(SHIFT_RULE_LABEL) as PaydayShiftRule[]).map((key) => <option key={key} value={key}>{SHIFT_RULE_LABEL[key].replace('휴일이면 ', '').replace('휴일이어도 ', '')}</option>)}
            </select>
          </label>
        </div>
        <p className="ob-form-note">급여일이 없는 달에는 그달 마지막 날을 기준으로 휴일 규칙을 적용해요.</p>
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
  expense: Expense | null;
  accounts: Account[];
  defaultAccountRef: string;
  saving: boolean;
  error: string | null;
  onSave: (change: ExpenseEdit) => void;
  onClose: () => void;
};

/** 생활비 정기지출 추가·수정·빼기 (기획 F07, API-09). 실제 자동이체를 바꾸지 않는다. */
export function ExpenseSheet({ expense, accounts, defaultAccountRef, saving, error, onSave, onClose }: ExpenseSheetProps) {
  const known = expense && LIVING_ITEMS.includes(expense.counterpartyLabel);
  const [item, setItem] = useState(expense ? (known ? expense.counterpartyLabel : LIVING_OTHER) : '');
  const [otherName, setOtherName] = useState(expense && !known ? expense.counterpartyLabel : '');
  const [amount, setAmount] = useState(expense?.amountKrw != null ? String(expense.amountKrw) : '');
  const [dueDay, setDueDay] = useState(expense ? String(expense.dueDay) : '');
  const [accountRef, setAccountRef] = useState(expense?.paymentAccountRef ?? defaultAccountRef);
  const [recipient, setRecipient] = useState(expense?.counterpartyName ?? '');
  const isOther = item === LIVING_OTHER;
  const label = isOther ? otherName.trim() : item;
  // 목록에서 뺄 때는 기존 금액을 그대로 보낸다. 서버 금액이 미확인(null)이면 0으로 바꿔 보내지 않도록 빼기를 막는다.
  const canRemove = expense?.amountKrw != null;
  const valid = label.length > 0 && amount !== '' && dueDay !== '' && accountRef !== '';

  function change(active: boolean): ExpenseEdit {
    return {
      ...(expense ? { scheduleId: expense.scheduleId } : {}),
      ...(recipient.trim() || expense?.counterpartyName ? { counterpartyName: recipient.trim() || null } : {}),
      counterpartyLabel: active ? label : expense?.counterpartyLabel ?? label,
      amountKrw: active ? Number(amount) : expense?.amountKrw ?? Number(amount),
      dueDay: active ? Number(dueDay) : expense?.dueDay ?? Number(dueDay),
      paymentMethod: 'BANK',
      paymentAccountRef: accountRef,
      purpose: 'LIVING',
      active,
    };
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !saving) onSave(change(true));
  }

  return (
    <BottomSheet onClose={onClose} title={expense ? '정기지출 수정' : '정기지출 추가'}>
      <form className="ob-form" onSubmit={submit}>
        <label className="ob-field">정기지출 항목
          <select onChange={(event) => setItem(event.target.value)} value={item}>
            <option value="">항목 선택</option>
            <optgroup label="생활비">
              {[...LIVING_ITEMS, LIVING_OTHER].map((name) => <option key={name} value={name}>{name}</option>)}
            </optgroup>
          </select>
        </label>
        <label className="ob-field">받는 분·거래처 (선택)<input maxLength={100} value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
        {isOther && <label className="ob-field">기타 항목 이름<input maxLength={100} onChange={(event) => setOtherName(event.target.value)} placeholder="예: 학원비" value={otherName} /></label>}
        <div className="ob-fields">
          <AmountInput label="금액" onChange={setAmount} value={amount} />
          <label className="ob-field">매월 출금일
            <select onChange={(event) => setDueDay(event.target.value)} value={dueDay}>
              <option value="">선택</option>
              {DAYS.map((day) => <option key={day} value={day}>{day}일</option>)}
            </select>
          </label>
        </div>
        <AccountSelect accounts={accounts} label="출금 계좌" onChange={setAccountRef} value={accountRef} />
        <p className="ob-form-note">실제 자동이체는 바뀌지 않아요. 날짜가 없는 달은 말일로 계산해요.</p>
        {error && <p className="ob-sheet-error" role="alert">{error}</p>}
        <button className="button button--primary pd-primary" disabled={!valid || saving} type="submit">{saving ? '저장하는 중…' : '저장하기'}</button>
        {expense && <button className="ob-danger" disabled={saving || !canRemove} onClick={() => { if (canRemove) onSave(change(false)); }} type="button">목록에서 빼기</button>}
        {expense && !canRemove && <p className="ob-form-note">금액을 확인 중인 항목이라 지금은 뺄 수 없어요. 금액을 입력해 저장한 뒤 빼 주세요.</p>}
      </form>
    </BottomSheet>
  );
}
