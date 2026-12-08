import { useLayoutEffect, useRef, useState } from 'react';
import { usePaydayLabel } from '../../components/layout/usePaydayLabel';
import { Delete } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { isValidAllocationAmount, MIN_ALLOCATION_KRW } from '../../api/dashboard';
import { formatWon } from '../../utils/format';
import './salary.css';

export interface SalaryNotice {
  employer: string;
  creditedDate: string;
  amount: number;
  available: number;
}

export function SalaryEntry({
  salary,
  onStart,
  showRemaining = true,
  remainingMode = false,
}: {
  salary: SalaryNotice;
  onStart: (value: number) => void;
  showRemaining?: boolean;
  remainingMode?: boolean;
}) {
  usePaydayLabel(remainingMode ? '남은 돈 나누기' : '월급 입금');
  const [amount, setAmount] = useState(salary.available);
  const [fresh, setFresh] = useState(true);
  const [editing, setEditing] = useState(false);
  const [digits, setDigits] = useState('');
  const validAmount = isValidAllocationAmount(amount, salary.available);
  const amountField = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (editing) amountField.current?.select();
  }, [editing]);
  function press(key: string) {
    const digits =
      key === 'back'
        ? String(amount).slice(0, -1)
        : (fresh ? '' : String(amount)) + key;
    if (digits.length > 10) return;
    if (key !== 'back' && Number(digits) > salary.available) return; // 가능액을 넘는 입력은 무시
    setAmount(Number(digits));
    setFresh(false);
  }
  return (
    <section
      className="salary-input"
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
      <p>
        {remainingMode ? <>배분 가능한 금액 <b>{formatWon(salary.available)}</b></> : <>{salary.employer} · {salary.creditedDate} 입금 ·{' '}<b>{formatWon(salary.amount)}</b></>}
      </p>
      <input
        ref={amountField}
        className="salary-amount"
        aria-label="나눌 금액"
        aria-invalid={amount < MIN_ALLOCATION_KRW}
        aria-describedby={amount < MIN_ALLOCATION_KRW ? "salary-minimum-error" : undefined}
        inputMode="numeric"
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        value={editing ? digits : formatWon(amount)}
        onFocus={() => {
          setDigits(amount ? String(amount) : '');
          setEditing(true);
        }}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (!/^[0-9]{0,10}$/.test(next)) return;
          if (Number(next) > salary.available) return; // 가능액을 넘으면 입력 무시
          setDigits(next);
          setAmount(Number(next));
          setFresh(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        onBlur={() => setEditing(false)}
      />
      <div className={`salary-hint${amount < MIN_ALLOCATION_KRW ? " salary-hint--error" : ""}`} id="salary-minimum-error" aria-live="polite">
        {amount < MIN_ALLOCATION_KRW ? '최소 20만원부터 배분할 수 있어요.' : !remainingMode && showRemaining && amount <= salary.available
          ? '급여통장에 남길 월급 ' + formatWon(salary.amount - amount)
          : '배분 가능액은 ' + formatWon(salary.available) + '이에요.'}
      </div>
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
      <div className="salary-pad">
        <div className="salary-quick">
          {[-100000, -50000, 50000, 100000].map((step) => (
            <button
              key={step}
              disabled={amount + step > salary.available || amount + step < 0}
              onClick={() => {
                setAmount(
                  Math.max(0, Math.min(salary.available, amount + step)),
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
          disabled={!validAmount}
          onClick={() => { if (validAmount) onStart(amount); }}
        >
          {remainingMode ? '남은 돈 나눠 보기' : '내 월급 나눠 보기'}
        </Button>
      </div>
    </section>
  );
}
