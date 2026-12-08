import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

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

/** 계좌가 하나이고 현재 값과 일치하면 읽기 전용. 기존 계좌 미확인 시에는 명시적으로 선택한다. */
export function ExpenseAccountPicker({ options, value, disabled = false, onChange }: {
  options: ExpenseOption[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ above: false, maxHeight: 220, inline: false });
  const selected = options.find(option => option.value === value);
  const selectable = options.length > 1 || (options.length === 1 && !selected);
  const expanded = open && selectable && !disabled;

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [expanded]);

  // 시트 내부의 실제 여유 공간을 기준으로 위/아래를 결정한다.
  useLayoutEffect(() => {
    if (!expanded) return;
    const row = root.current;
    const sheet = row?.closest<HTMLElement>('.ob-sheet');
    if (!row || !sheet) return;
    const place = () => {
      const bounds = trigger.current?.getBoundingClientRect() ?? row.getBoundingClientRect();
      const viewport = sheet.getBoundingClientRect();
      const visual = window.visualViewport;
      const visibleTop = Math.max(viewport.top, visual?.offsetTop ?? 0);
      const visibleBottom = Math.min(viewport.bottom, visual ? visual.offsetTop + visual.height : window.innerHeight);
      const below = Math.max(0, visibleBottom - bounds.bottom - 8);
      const above = Math.max(0, bounds.top - visibleTop - 8);
      // 아직 레이아웃이 측정되지 않아 0이면 보수적으로 최대 높이를 사용한다.
      const desired = Math.min(240, menu.current?.scrollHeight || 240);
      const useAbove = below < desired && above > below;
      const available = useAbove ? above : below;
      // 극단적으로 좁은 화면에서는 잘리는 오버레이 대신 스크롤 가능한 목록으로 전환한다.
      setPosition({ above: useAbove, maxHeight: available < Math.min(120, desired) ? 240 : Math.min(240, available), inline: available < Math.min(120, desired) });
    };
    place();
    sheet.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    return () => {
      sheet.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
    };
  }, [expanded]);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  };
  const copy = <span className="ob-expense-value" id={id + '-value'}><span className={!selected ? 'ob-expense-placeholder' : undefined}>{selected?.label ?? (options.length ? '선택' : '선택 가능한 계좌 없음')}{selected?.description && <small>{selected.description}</small>}</span></span>;

  return (
    <div className="ob-expense-account" ref={root} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    }}>
      {selectable ? (
        <button aria-expanded={expanded} aria-controls={expanded ? id + '-options' : undefined} aria-labelledby={id + '-label ' + id + '-value'} className="ob-expense-trigger ob-expense-row" ref={trigger} disabled={disabled} onClick={() => setOpen(previous => !previous)} type="button">
          <span className="ob-expense-label" id={id + '-label'}>출금 계좌</span>
          {copy}
          <ChevronDown aria-hidden="true" size={16}/>
        </button>
      ) : (
        <div className="ob-expense-row ob-expense-account-static">
          <span className="ob-expense-label">출금 계좌</span>{copy}
        </div>
      )}
      {expanded && (
        <div id={id + '-options'} ref={menu} role="group" aria-label="출금 계좌 선택 목록" className={'ob-expense-account-popover' + (position.inline ? ' is-inline' : position.above ? ' is-above' : '')} style={{ maxHeight: position.maxHeight }}>
          {options.map(option => (
            <button key={option.value} type="button" className="ob-expense-account-option" aria-pressed={option.value === value} onClick={() => { onChange(option.value); close(true); }}>
              {option.icon && <span className="ob-expense-option-icon" aria-hidden="true">{option.icon}</span>}
              <span className="ob-expense-option-copy">{option.label}{option.description && <small>{option.description}</small>}</span>
              {option.value === value && <Check aria-hidden="true" size={17}/>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
