import { useState, type FormEvent } from 'react';
import type { Account, PaydayShiftRule } from '../../api/onboarding';
import { validPayrollAccount } from './payrollDraft';
import { BottomSheet } from './BottomSheet';
import { accountName, PAYDAY_RULE_NOTICE } from './onboardingView';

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

export { ExpenseSheet } from './ExpenseSheet';
