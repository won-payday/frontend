import { useId, useLayoutEffect, useRef } from 'react';
import { formatThousands } from '../../utils/format';
export function AmountInput({
  label,
  value,
  onChange,
  disabled = false,
  placeholder,
  thousands = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** 화면에만 천 단위 쉼표를 표시한다. onChange로 넘기는 값은 숫자만. */
  thousands?: boolean;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const caretDigits = useRef<number | null>(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    const count = caretDigits.current;
    caretDigits.current = null;
    if (!input || count === null || document.activeElement !== input) return;
    let position = 0;
    let digits = 0;
    while (position < input.value.length && digits < count) {
      if (/[0-9]/.test(input.value[position])) digits += 1;
      position += 1;
    }
    input.setSelectionRange(position, position);
  }, [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <label className="amount-input" htmlFor={id}>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          pattern={thousands ? undefined : '[0-9]*'}
          enterKeyHint="done"
          value={thousands ? formatThousands(value) : value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => {
            const nextValue = thousands ? event.currentTarget.value.replace(/,/g, '') : event.currentTarget.value;
            if (!/^[0-9]*$/.test(nextValue)) return;
            if (thousands && nextValue !== value) {
              caretDigits.current = event.currentTarget.value.slice(0, event.currentTarget.selectionStart ?? event.currentTarget.value.length).replace(/,/g, '').length;
            }
            onChange(nextValue);
          }}
        />
        <span aria-hidden="true">원</span>
      </label>
    </div>
  );
}
