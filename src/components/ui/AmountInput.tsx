import { useId } from 'react';

// 숫자(0~9)만 받는다. 마이너스·소수점·문자가 섞인 입력은 다른 금액으로 고치지 않고 반영하지 않는다.
const DIGITS_ONLY = /^[0-9]*$/;

export function AmountInput({ label, value, onChange, disabled = false }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="amount-input">
        <input
          id={id}
          inputMode="numeric"
          value={value}
          disabled={disabled}
          onChange={(e) => { if (DIGITS_ONLY.test(e.target.value)) onChange(e.target.value); }}
        />
        <span>원</span>
      </div>
    </div>
  );
}
