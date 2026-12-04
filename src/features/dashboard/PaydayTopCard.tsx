import { X } from 'lucide-react';
import type { Salary } from '../../api/dashboard';
import { daysBetween, formatWon } from '../../utils/format';

/** 월급 입금 전: 다음 월급날까지 남은 날 */
export function DdayCard({ today, nextPaydayDate }: { today: string; nextPaydayDate: string | null }) {
  if (!nextPaydayDate) {
    return (
      <section className="dday-card">
        <div><small>다음 월급날까지</small><b>월급날 정보를 확인하고 있어요</b></div>
      </section>
    );
  }
  const n = daysBetween(today, nextPaydayDate);
  const message = n <= 0 ? '오늘은 월급날이에요!' : n === 1 ? '내일은 월급날이에요!' : `월급날까지 ${n}일 남았어요`;
  return (
    <section className="dday-card">
      <div><small>다음 월급날까지</small><b>{message}</b></div>
      <strong>{n <= 0 ? 'D-day' : `D-${n}`}</strong>
    </section>
  );
}

const sparkles = [1, 2, 3, 4, 5];

/** 월급 입금 후 아직 나누지 않았을 때: 큰 배너 */
export function PaydayBanner({ salary, today, onSplit, onClose }: { salary: Salary; today: string; onSplit: () => void; onClose: () => void }) {
  return (
    <section className="payday-banner" aria-labelledby="paydayTitle">
      {sparkles.map((n) => <span key={n} className={`sparkle s${n}`} aria-hidden="true" />)}
      <button className="banner-close" onClick={onClose} aria-label="배너 닫기" type="button"><X aria-hidden="true" size={14} strokeWidth={2.6} /></button>
      <span className="banner-eyebrow">{salary.creditedDate === today ? '오늘은 페이데이!' : '월급이 들어왔어요'}</span>
      <h2 id="paydayTitle">이번 달도 수고했어요</h2>
      <p>{salary.employerLabel}에서 월급이 들어왔어요</p>
      <strong className="banner-amount">{formatWon(salary.amountKrw).replace(/원$/, '')}<span>원</span></strong>
      <p className="banner-ask">이번 달 월급, 어떻게 나눠볼까요?</p>
      <button className="button button--primary pd-primary banner-split" onClick={onSplit} type="button">월급 나누러 가기</button>
    </section>
  );
}

/** 배너를 닫은 뒤: 작은 카드로 다시 열 수 있게 */
export function PaydayMini({ salary, onSplit }: { salary: Salary; onSplit: () => void }) {
  return (
    <section className="payday-mini">
      <div><small>{salary.employerLabel} · 월급 입금</small><b>{formatWon(salary.amountKrw)}</b></div>
      <button className="button button--primary pd-primary" onClick={onSplit} type="button">월급 나누기</button>
    </section>
  );
}
