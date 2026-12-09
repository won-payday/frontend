import { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { formatWon } from '../../utils/format';
import type { SalaryNotice } from './SalaryEntry';
import './banner.css';

export function SalaryBanner({
  salary,
  onOpen,
  compact = false,
}: {
  salary: SalaryNotice;
  onOpen: () => void;
  compact?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [closing, setClosing] = useState(false);
  if (collapsed || compact)
    return (
      <section className="payday-mini">
        <div>
          <small>{salary.employer} · 월급 입금</small>
          <strong>{formatWon(salary.amount)}</strong>
        </div>
        <Button onClick={onOpen}>월급 나누기</Button>
      </section>
    );
  return (
    <section
      className={'payday-banner' + (closing ? ' closing' : '')}
      onAnimationEnd={(e) => {
        if (
          e.target === e.currentTarget &&
          e.animationName === 'salary-close-out'
        )
          setCollapsed(true);
      }}
      aria-labelledby="salary-arrived-title"
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={'sparkle s' + i} aria-hidden="true" />
      ))}
      <button
        className="banner-close"
        aria-label="배너 닫기"
        onClick={() =>
          matchMedia('(prefers-reduced-motion: reduce)').matches
            ? setCollapsed(true)
            : setClosing(true)
        }
      >
        <X />
      </button>
      <span className="banner-eyebrow">오늘은 페이데이!</span>
      <h2 id="salary-arrived-title">이번 달도 수고했어요</h2>
      <p>{salary.employer}에서 월급이 들어왔어요</p>
      <strong className="banner-amount">
        {salary.amount == null || !Number.isFinite(salary.amount)
          ? formatWon(salary.amount)
          : <>{formatWon(salary.amount).replace(/원$/, '')}<span>원</span></>}
      </strong>
      <p className="banner-ask">이번 달 월급, 어떻게 나눠볼까요?</p>
      <Button onClick={onOpen}>월급 나누러 가기</Button>
    </section>
  );
}
