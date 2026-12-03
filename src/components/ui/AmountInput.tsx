import { useId } from 'react';
export function AmountInput({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <label className="amount-input" htmlFor={id}>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="done"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const nextValue = event.currentTarget.value;
            if (/^[0-9]*$/.test(nextValue)) onChange(nextValue);
          }}
        />
        <span aria-hidden="true">원</span>
      </label>
    </div>
  );
}
