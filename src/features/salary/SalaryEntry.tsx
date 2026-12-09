import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePaydayLabel } from '../../components/layout/usePaydayLabel';
import { Delete } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { isValidAllocationAmount, MIN_ALLOCATION_KRW } from '../../api/dashboard';
import { formatWon } from '../../utils/format';
import './salary.css';
import './salary-summary.css';

export interface SalaryNotice {
  employer: string;
  creditedDate: string;
  amount: number;
  available: number;
  /** 서버의 분석 전 필수 배정 예상액. null은 미확인, undefined는 기존 목업 호출. */
  requiredReserve?: number | null;
}

export function SalaryEntry({
  salary,
  onStart,
  showRemaining = true,
  remainingMode = false,
  disabled = false,
  supportedAmounts,
}: {
  salary: SalaryNotice;
  onStart: (value: number) => void;
  showRemaining?: boolean;
  remainingMode?: boolean;
  disabled?: boolean;
  /** 검산된 고정 체험에서만 제공. 일반 서비스의 원금 입력은 유지한다. */
  supportedAmounts?: readonly number[];
}) {
  usePaydayLabel(remainingMode ? '남은 돈 나누기' : '월급 입금');
  const [amount, setAmount] = useState(salary.available);
  const [fresh, setFresh] = useState(true);
  const reserve = salary.requiredReserve;
  const reserveKnown = typeof reserve === 'number' && Number.isSafeInteger(reserve) && reserve >= 0;
  const amountError = amount < MIN_ALLOCATION_KRW
    ? '최소 20만원부터 배분할 수 있어요.'
    : amount > salary.available
      ? '배분 가능한 금액을 초과했어요.'
      : reserve !== undefined && !reserveKnown
        ? '필수 배정 예상액을 확인하지 못했어요.'
        : reserveKnown && amount < reserve
          ? `필수 배정을 위해 최소 ${formatWon(reserve)}이 필요해요.`
          : supportedAmounts && !supportedAmounts.includes(amount)
            ? '체험에서는 아래의 준비된 금액을 선택해 주세요.'
            : null;
  const minimum = reserveKnown ? Math.max(MIN_ALLOCATION_KRW, reserve) : MIN_ALLOCATION_KRW;
  const hasRange = (reserve === undefined || reserveKnown) && minimum <= salary.available;
  const validAmount = isValidAllocationAmount(amount, salary.available) && amountError === null;
  const amountField = useRef<HTMLInputElement>(null);
  const caretDigits = useRef<number | null>(null);
  const lastInputModality = useRef<'keyboard' | 'pointer'>('keyboard');
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [editRevision, setEditRevision] = useState(0);
  useEffect(() => {
    const markPointer = () => { lastInputModality.current = 'pointer'; setKeyboardFocused(false); };
    const markKeyboardNavigation = (event: KeyboardEvent) => {
      if (event.key === 'Tab') lastInputModality.current = 'keyboard';
    };
    document.addEventListener('pointerdown', markPointer, true);
    document.addEventListener('keydown', markKeyboardNavigation, true);
    return () => {
      document.removeEventListener('pointerdown', markPointer, true);
      document.removeEventListener('keydown', markKeyboardNavigation, true);
    };
  }, []);
  useLayoutEffect(() => {
    const input = amountField.current;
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
  }, [amount, editRevision]);
  function moveCaretToEnd() {
    const input = amountField.current;
    if (!input || document.activeElement !== input) return;
    const end = input.value.length;
    if (input.selectionStart !== end || input.selectionEnd !== end) {
      input.setSelectionRange(end, end);
    }
  }
  function press(key: string) {
    if (key === 'back') {
      const next = String(amount).slice(0, -1);
      setAmount(next ? Number(next) : 0);
      setFresh(false);
      return;
    }
    if (amount === 0 && /^0+$/.test(key)) return;
    const current = fresh ? '' : String(amount);
    const next = (current + key).replace(/^0+/, '');
    if (next.length > 10) return;
    setAmount(next ? Number(next) : 0);
    setFresh(false);
  }
  return (
    <section
      className="salary-input salary-entry"
      onKeyDown={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.altKey ||
          e.metaKey ||
          e.ctrlKey
        )
          return;
        if (/^\d$/.test(e.key) || e.key === 'Backspace') {
          e.preventDefault();
          press(e.key === 'Backspace' ? 'back' : e.key);
        }
      }}
    >
      <h1>{remainingMode ? '남은 돈, 얼마를 나눠볼까요?' : '이번 월급, 얼마를 나눠볼까요?'}</h1>
      <p className="salary-deposit-caption">{salary.employer} · {salary.creditedDate} 입금</p>
      <div className="salary-summary">
        <dl>
          <div className="salary-deposit-total"><dt>이번 월급</dt><dd>{formatWon(salary.amount)}</dd></div>
          <div><dt>배분 가능한 금액</dt><dd>{formatWon(salary.available)}</dd></div>
          {reserve !== undefined && <div><dt>필수 배정 예상액</dt><dd>{reserveKnown ? formatWon(reserve) : '확인 필요'}</dd></div>}
        </dl>
      </div>
      <div className="salary-entry-heading">
        <label htmlFor="salary-entry-amount">나눌 금액</label>
      <button
        className="salary-full"
        disabled={amount === salary.available}
        onClick={() => {
          setAmount(salary.available);
          setFresh(true);
        }}
      >
        전액 입력
      </button>
      </div>
      <input
        id="salary-entry-amount"
        style={{ fontSize: `clamp(24px, ${Math.min(38, 440 / Math.max(1, formatWon(amount).length))}px, 10vw)` }}
        ref={amountField}
        className="salary-amount"
        data-keyboard-focus={keyboardFocused ? 'true' : undefined}
        aria-label="나눌 금액"
        aria-invalid={amountError !== null}
        aria-describedby={hasRange || supportedAmounts ? "salary-input-range salary-minimum-error" : "salary-minimum-error"}
        inputMode="numeric"
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        value={amount === 0 ? '' : formatWon(amount)}
        placeholder="금액을 입력하세요."
        onFocus={() => {
          setKeyboardFocused(lastInputModality.current === 'keyboard');
          moveCaretToEnd();
        }}
        onBlur={() => setKeyboardFocused(false)}
        onClick={moveCaretToEnd}
        onChange={(event) => {
          const input = event.currentTarget;
          const raw = input.value;
          const prefix = raw.slice(0, input.selectionStart ?? raw.length).replace(/[^0-9]/g, '').replace(/^0+/, '');
          const next = raw.replace(/[^0-9]/g, '').replace(/^0+/, '');
          if (next.length > 10) return;
          if (prefix.length < next.length) {
            caretDigits.current = Number.POSITIVE_INFINITY;
            setEditRevision((revision) => revision + 1);
            return;
          }
          caretDigits.current = prefix.length;
          setAmount(next ? Number(next) : 0);
          setFresh(false);
          setEditRevision((revision) => revision + 1);
        }}
        onKeyDown={(event) => {
          const input = event.currentTarget;
          if (event.key === 'Enter') {
            input.blur();
            return;
          }
          if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === 'a'
          ) {
            event.preventDefault();
            moveCaretToEnd();
            return;
          }
          const caretAtEnd =
            input.selectionStart === input.value.length &&
            input.selectionEnd === input.value.length;
          const caretBeforeWon =
            input.value.endsWith('원') &&
            input.selectionStart === input.value.length - 1 &&
            input.selectionEnd === input.value.length - 1;
          if (
            ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) ||
            (!caretAtEnd && !caretBeforeWon)
          ) {
            event.preventDefault();
            moveCaretToEnd();
            return;
          }
          if (event.key === 'Backspace') {
            event.preventDefault();
            const next = String(amount).slice(0, -1);
            caretDigits.current = next.length;
            setAmount(next ? Number(next) : 0);
            setFresh(false);
            setEditRevision((revision) => revision + 1);
          }
        }}
      />
      <div className="salary-entry-feedback">
      {supportedAmounts ? <p id="salary-input-range" className="salary-entry-minimum">시연용 선택 금액 · {supportedAmounts.map(value => formatWon(value)).join(' / ')}</p> : hasRange && <p id="salary-input-range" className="salary-entry-minimum">최소 {formatWon(minimum)}부터 배분할 수 있어요.</p>}
      <div className={`salary-hint${amountError ? ' salary-hint--error' : ''}`} id="salary-minimum-error" aria-live="polite">
        {amountError ?? (showRemaining
          ? '급여통장에 남길 월급 ' + formatWon(salary.available - amount)
          : '배분 가능액은 ' + formatWon(salary.available) + '이에요.')}
      </div>
      </div>
      <div className="salary-pad">
        <div className="salary-quick">
          {supportedAmounts ? supportedAmounts.map(value => <button key={value} type="button" aria-pressed={amount === value} onClick={() => { setAmount(value); setFresh(true); }}>{formatWon(value)}</button>) : [-100000, -50000, 50000, 100000].map((step) => (
            <button
              key={step}
              disabled={amount + step < 0 || (step > 0 && amount + step > salary.available)}
              onClick={() => {
                setAmount(
                  Math.max(0, amount + step),
                );
                setFresh(false);
              }}
            >
              {step > 0 ? '+' : '−'}
              {Math.abs(step) / 10000}만
            </button>
          ))}
        </div>
        <div className="salary-keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'].map(
            (key) => (
              <button
                key={key}
                aria-label={key === 'back' ? '한 자리 지우기' : key}
                onClick={() => press(key)}
              >
                {key === 'back' ? <Delete /> : key}
              </button>
            ),
          )}
        </div>
        <Button
          disabled={disabled || !validAmount}
          onClick={() => { if (!disabled && validAmount) onStart(amount); }}
        >
          {remainingMode ? '남은 돈 나눠 보기' : '내 월급 나눠 보기'}
        </Button>
      </div>
    </section>
  );
}
