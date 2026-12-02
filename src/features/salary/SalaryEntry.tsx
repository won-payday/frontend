import { useState } from 'react';
import { Delete } from 'lucide-react';
import { Button } from '../../components/ui/Button';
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
}: {
  salary: SalaryNotice;
  onStart: (value: number) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [amount, setAmount] = useState(salary.available);
  const [fresh, setFresh] = useState(true);
  function press(key: string) {
    const digits =
      key === 'back'
        ? String(amount).slice(0, -1)
        : (fresh ? '' : String(amount)) + key;
    if (digits.length <= 10) {
      setAmount(Number(digits));
      setFresh(false);
    }
  }
  if (!opened)
    return (
      <section className="salary-notice">
        <small>월급 입금 알림</small>
        <h1>월급이 들어왔어요</h1>
        <p>
          {salary.employer} · {salary.creditedDate}
        </p>
        <strong>{formatWon(salary.amount)}</strong>
        <div className="payday-action">
          <Button onClick={() => setOpened(true)}>이번 월급 확인하기</Button>
        </div>
      </section>
    );
  return (
    <section
      className="salary-input"
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        if (/^\d$/.test(e.key) || e.key === 'Backspace') {
          e.preventDefault();
          press(e.key === 'Backspace' ? 'back' : e.key);
        }
      }}
    >
      <h1>이번 월급, 얼마를 나눠볼까요?</h1>
      <p>
        {salary.employer} · {salary.creditedDate} 입금 ·{' '}
        <b>{formatWon(salary.amount)}</b>
      </p>
      <output aria-label="나눌 금액">{formatWon(amount)}</output>
      <div className="salary-hint" aria-live="polite">
        {amount > salary.available
          ? '배분 가능액은 ' + formatWon(salary.available) + '이에요.'
          : '급여통장에 남길 월급 ' + formatWon(salary.amount - amount)}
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
              disabled={step > 0 ? amount >= salary.available : amount === 0}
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
          disabled={amount <= 0 || amount > salary.available}
          onClick={() => onStart(amount)}
        >
          내 월급 나눠 보기
        </Button>
      </div>
    </section>
  );
}
