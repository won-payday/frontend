import { useId, useRef, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

type Option = { value: string; label: string; description?: string; icon?: ReactNode };
type Props = {
  label: string;
  placeholder: string;
  options: Option[];
  value: string;
  layout: 'category' | 'date' | 'account';
  open: boolean;
  disabled?: boolean;
  onToggle: (open: boolean) => void;
  onChange: (value: string) => void;
};

/** 하나의 기존 하단 시트 안에서 선택지를 열고 닫는다. 중첩 모달/브라우저 기본 select를 사용하지 않는다. */
export function ExpensePicker({ label, placeholder, options, value, layout, open, disabled = false, onToggle, onChange }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find(option => option.value === value);
  const close = () => { onToggle(false); trigger.current?.focus({ preventScroll: true }); };

  return (
    <div className="ob-expense-picker" onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
      <span className="ob-expense-label" id={id + '-label'}>{label}</span>
      <button aria-controls={open ? id + '-options' : undefined} aria-expanded={open} aria-labelledby={id + '-label ' + id + '-value'} className="ob-expense-trigger" disabled={disabled || options.length === 0} onClick={() => onToggle(!open)} ref={trigger} type="button">
        <span className="ob-expense-value" id={id + '-value'}>
          {selected?.icon && <span className="ob-expense-trigger-icon" aria-hidden="true">{selected.icon}</span>}
          <span className={!selected ? 'ob-expense-placeholder' : undefined}>
            {selected?.label ?? placeholder}
            {selected?.description && <small>{selected.description}</small>}
          </span>
        </span>
        <ChevronDown aria-hidden="true" size={18} className={open ? 'is-open' : undefined} />
      </button>
      {open && !disabled && (
        <div aria-label={label + ' 선택 목록'} className={'ob-expense-options ob-expense-options--' + layout} id={id + '-options'} role="group">
          {options.map(option => (
            <button aria-pressed={option.value === value} className="ob-expense-option" key={option.value} onClick={() => { onChange(option.value); close(); }} type="button">
              {option.icon && <span className="ob-expense-option-icon" aria-hidden="true">{option.icon}</span>}
              <span className="ob-expense-option-copy">{option.label}{option.description && <small>{option.description}</small>}</span>
              {layout === 'account' && option.value === value && <Check aria-hidden="true" size={17}/>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
