import type { Account } from '../../api/onboarding';
import { accountName } from './onboardingView';

export const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

export function AccountSelect({ accounts, label, value, onChange }: { accounts: Account[]; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="ob-field">{label}
      <select onChange={(event) => onChange(event.target.value)} value={value}>
        {value === '' && <option value="">계좌 선택</option>}
        {accounts.map((account) => <option key={account.accountRef} value={account.accountRef}>{accountName(account)}</option>)}
      </select>
    </label>
  );
}

