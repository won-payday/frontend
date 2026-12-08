import { useId, useState, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';

export type ExpensePickerKind = 'date' | 'account';
export type ExpenseOption = { value: string; label: string; description?: string; icon?: ReactNode };
/** 항상 표시되는 카드. 선택 상태만 갱신하며 별도 화면/확인 버튼은 사용하지 않는다. */
export function ExpenseCategoryCards({ options, value, disabled = false, onChange }: {
  options: ExpenseOption[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="ob-expense-picker">
      <span className="ob-expense-visually-hidden" id={id}>정기지출 항목</span>
      <div aria-labelledby={id} className="ob-expense-options ob-expense-options--category" role="group">
        {options.map(option => (
          <button aria-pressed={option.value === value} className="ob-expense-option" disabled={disabled} key={option.value} onClick={() => onChange(option.value)} type="button">
            {option.icon && <span className="ob-expense-option-icon" aria-hidden="true">{option.icon}</span>}
            <span className="ob-expense-option-copy">{option.label}</span>
            {option.value === value && <Check aria-hidden="true" className="ob-expense-option-check" size={14}/>}
          </button>
        ))}
      </div>
    </div>
  );
}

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
    <button aria-haspopup="dialog" aria-labelledby={id + '-label ' + id + '-value'} className="ob-expense-trigger ob-expense-row" data-expense-picker={layout} disabled={disabled || options.length === 0} onClick={event => onOpen(event.currentTarget)} type="button">
        <span className="ob-expense-label" id={id + '-label'}>{label}</span>
        <span className="ob-expense-value" id={id + '-value'}>
          {selected?.icon && <span className="ob-expense-trigger-icon" aria-hidden="true">{selected.icon}</span>}
          <span className={!selected ? 'ob-expense-placeholder' : undefined}>
            {selected && layout === 'date' ? '매월 ' + selected.label : selected?.label ?? placeholder}
            {selected?.description && <small>{selected.description}</small>}
          </span>
        </span>
        <ChevronRight aria-hidden="true" size={18} />
    </button>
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

/** 출금일·계좌만 같은 BottomSheet에서 선택한다. 확인 시에만 반영한다. */
export function ExpenseSelection({ label, layout, options, value, description, disabled = false, onCancel, onConfirm }: SelectionProps) {
  const [pending, setPending] = useState(value);
  const selected = options.some(option => option.value === pending);
  return (
    <div className="ob-expense-selection">
      <div className="ob-expense-selection-scroll">
        <p className="ob-expense-selection-description">{description}</p>
        <div aria-label={label + ' 선택 목록'} className={'ob-expense-options ob-expense-options--' + layout} role="group">
          {options.map(option => (
            <button aria-label={layout === 'date' ? option.label : undefined} aria-pressed={option.value === pending} className="ob-expense-option" disabled={disabled} key={option.value} onClick={() => setPending(option.value)} type="button">
              {option.icon && <span className="ob-expense-option-icon" aria-hidden="true">{option.icon}</span>}
              <span className="ob-expense-option-copy">{layout === 'date' ? option.value : option.label}{option.description && <small>{option.description}</small>}</span>
              {layout === 'account' && option.value === pending && <Check aria-hidden="true" className="ob-expense-option-check" size={17}/>}
            </button>
          ))}
        </div>
      </div>
      <div className={'ob-expense-selection-actions' + (layout === 'date' ? ' ob-expense-selection-actions--date' : '')}>
        {layout !== 'date' && <button className="ob-expense-cancel" onClick={onCancel} type="button">취소</button>}
        <button className="button button--primary pd-primary" disabled={!selected || disabled} onClick={() => { if (selected && !disabled) onConfirm(pending); }} type="button">{layout === 'date' ? (selected ? `매월 ${pending}일로 설정` : '출금일 선택') : '선택 완료'}</button>
      </div>
    </div>
  );
}
