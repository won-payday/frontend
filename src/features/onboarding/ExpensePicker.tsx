import { useId, useState, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';

export type ExpensePickerKind = 'category' | 'date' | 'account';
export type ExpenseOption = { value: string; label: string; description?: string; icon?: ReactNode };
type TriggerProps = {
  label: string;
  placeholder: string;
  options: ExpenseOption[];
  value: string;
  layout: ExpensePickerKind;
  disabled?: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
};

/** 입력 폼의 높이를 변경하지 않는 선택 화면 진입 버튼. */
export function ExpensePicker({ label, placeholder, options, value, layout, disabled = false, onOpen }: TriggerProps) {
  const id = useId();
  const selected = options.find(option => option.value === value);
  return (
    <div className="ob-expense-picker">
      <span className="ob-expense-label" id={id + '-label'}>{label}</span>
      <button aria-haspopup="dialog" aria-labelledby={id + '-label ' + id + '-value'} className="ob-expense-trigger" data-expense-picker={layout} disabled={disabled || options.length === 0} onClick={event => onOpen(event.currentTarget)} type="button">
        <span className="ob-expense-value" id={id + '-value'}>
          {selected?.icon && <span className="ob-expense-trigger-icon" aria-hidden="true">{selected.icon}</span>}
          <span className={!selected ? 'ob-expense-placeholder' : undefined}>
            {selected?.label ?? placeholder}
            {selected?.description && <small>{selected.description}</small>}
          </span>
        </span>
        <ChevronRight aria-hidden="true" size={18} />
      </button>
    </div>
  );
}

type SelectionProps = {
  label: string;
  layout: ExpensePickerKind;
  options: ExpenseOption[];
  value: string;
  description: string;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: (value: string) => void;
};

/** 하나의 BottomSheet에서 입력 폼 대신 표시한다. 카드 탭은 임시 선택만 바꾸고 확인 시에만 반영한다. */
export function ExpenseSelection({ label, layout, options, value, description, disabled = false, onCancel, onConfirm }: SelectionProps) {
  const [pending, setPending] = useState(value);
  const selected = options.some(option => option.value === pending);
  return (
    <div className="ob-expense-selection">
      <div className="ob-expense-selection-scroll">
        <p className="ob-expense-selection-description">{description}</p>
        <div aria-label={label + ' 선택 목록'} className={'ob-expense-options ob-expense-options--' + layout} role="group">
          {options.map(option => (
            <button aria-pressed={option.value === pending} className="ob-expense-option" disabled={disabled} key={option.value} onClick={() => setPending(option.value)} type="button">
              {option.icon && <span className="ob-expense-option-icon" aria-hidden="true">{option.icon}</span>}
              <span className="ob-expense-option-copy">{option.label}{option.description && <small>{option.description}</small>}</span>
              {layout !== 'date' && option.value === pending && <Check aria-hidden="true" className="ob-expense-option-check" size={17}/>}
            </button>
          ))}
        </div>
      </div>
      <div className="ob-expense-selection-actions">
        <button className="ob-expense-cancel" onClick={onCancel} type="button">취소</button>
        <button className="button button--primary pd-primary" disabled={!selected || disabled} onClick={() => { if (selected && !disabled) onConfirm(pending); }} type="button">선택 완료</button>
      </div>
    </div>
  );
}
