import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { canAllocateSalary, canRecommendSalary, MIN_ALLOCATION_KRW, type Salary } from '../../api/dashboard';
import { daysBetween, formatWon } from '../../utils/format';

/** 월급 입금 전: 다음 월급날까지 남은 날 */
export function DdayCard({ today, nextPaydayDate }: { today: string; nextPaydayDate: string | null }) {
  if (!nextPaydayDate) {
    return (
      <section className="dday-card">
        <div className="dday-copy"><span className="dday-label"><CalendarDays size={16} aria-hidden="true" /><small>다음 월급날까지</small></span><b>월급날 정보를 확인하고 있어요</b></div>
      </section>
    );
  }
  const n = daysBetween(today, nextPaydayDate);
  const message = n <= 0 ? '오늘은 월급날이에요!' : n === 1 ? '내일은 월급날이에요!' : `월급날까지 ${n}일 남았어요`;
  return (
    <section className="dday-card">
      <div className="dday-copy">
        <span className="dday-label"><CalendarDays size={16} aria-hidden="true" /><small>다음 월급날까지</small></span>
        <strong>{n <= 0 ? 'D-day' : `D-${n}`}</strong>
        <span className="dday-date">{Number(nextPaydayDate.slice(5, 7))}월 {Number(nextPaydayDate.slice(8, 10))}일 예정</span>
        <b>{message}</b>
      </div>
    </section>
  );
}

const sparkles = [1, 2, 3, 4, 5];

export function salaryAllocationMessage(salary: Salary): string | null {
  if (salary.eligibility === 'ALREADY_PLANNED' || salary.existingPlanId) return '이미 배분 계획을 적용한 월급이에요.';
  if (salary.eligibility === 'UNCONFIRMED') return '배분 가능 여부를 아직 확인하지 못했어요.';
  if (salary.selectableMaxKrw === 0) return '이번에 배분할 수 있는 금액은 0원이에요.';
  if (salary.selectableMaxKrw === null) return '배분 한도를 아직 확인하지 못했어요.';
  if (!canAllocateSalary(salary)) return '이번 월급은 배분할 수 없어요.';
  if (salary.selectableMaxKrw < MIN_ALLOCATION_KRW || salary.allocationRecommendationStatus === 'BELOW_THRESHOLD') return '최소 20만원부터 배분할 수 있어요.';
  if (salary.allocationRecommendationStatus === 'INSUFFICIENT') return '필수 생활비와 금융 배정액을 확보하기에 월급이 부족해요.';
  if (salary.allocationRecommendationStatus === 'INELIGIBLE') return '이번 월급은 배분할 수 없어요.';
  return canRecommendSalary(salary) ? null : '배분 권장 여부를 아직 확인하지 못했어요.';
}

function canRetryAllocation(salary: Salary) {
  return !salary.existingPlanId && salary.eligibility !== 'ALREADY_PLANNED' &&
    (salary.eligibility === 'UNCONFIRMED' || salary.selectableMaxKrw === null ||
      (canAllocateSalary(salary) && salary.selectableMaxKrw >= MIN_ALLOCATION_KRW &&
        !canRecommendSalary(salary) && !['INSUFFICIENT', 'BELOW_THRESHOLD', 'INELIGIBLE'].includes(salary.allocationRecommendationStatus ?? '')));
}

type ArrivalActions = { salary: Salary; onSplit: () => void; onPlan?: () => void; checking?: boolean; onRetry?: () => void };

/** 월급 입금 후 아직 나누지 않았을 때: 큰 배너 */
export function PaydayBanner({ salary, today, onSplit, onClose, onPlan, checking = false, onRetry }: ArrivalActions & { today: string; onClose: () => void }) {
  const allocationMessage = checking && !onPlan ? '배분 가능 여부를 확인하는 중이에요…' : salaryAllocationMessage(salary);
  return (
    <section className={'payday-banner' + (!onPlan && allocationMessage === null ? ' is-allocation-ready' : '')} aria-labelledby="paydayTitle">
      {sparkles.map((n) => <span key={n} className={`sparkle s${n}`} aria-hidden="true" />)}
      <button className="banner-close" onClick={onClose} aria-label="배너 닫기" type="button"><X aria-hidden="true" size={14} strokeWidth={2.6} /></button>
      <span className="banner-eyebrow">{salary.creditedDate === today ? '오늘은 페이데이!' : '월급이 들어왔어요'}</span>
      <h2 id="paydayTitle">이번 달도 수고했어요</h2>
      <p>{salary.employerLabel}에서 월급이 들어왔어요</p>
      <strong className="banner-amount">{salary.amountKrw == null || !Number.isFinite(salary.amountKrw) ? formatWon(salary.amountKrw) : <>{formatWon(salary.amountKrw).replace(/원$/, '')}<span>원</span></>}</strong>
      {!onPlan && !checking && allocationMessage === null && <div className="salary-available"><small>배분 가능한 금액</small><b>{formatWon(salary.selectableMaxKrw)}</b></div>}
      {allocationMessage && <div className="banner-decision"><p className="banner-ask" role="status">{allocationMessage}</p></div>}
      {!checking && onRetry && canRetryAllocation(salary) && <div className="existing-salary-check"><button type="button" onClick={onRetry}>다시 확인</button></div>}
      <button className="button button--primary pd-primary banner-split" onClick={onPlan ?? onSplit} disabled={!onPlan && allocationMessage !== null} type="button">{onPlan ? '기존 배분 계획 확인하기' : '월급 나누러 가기'}</button>
    </section>
  );
}

/** 배너를 닫은 뒤: 작은 카드로 다시 열 수 있게 */
export function PaydayMini({ salary, onSplit, onPlan, checking = false, onRetry }: ArrivalActions) {
  const allocationMessage = checking && !onPlan ? '배분 가능 여부를 확인하는 중이에요…' : salaryAllocationMessage(salary);
  return (
    <section className="payday-mini">
      <div><small>{salary.employerLabel} · 월급 입금</small><b>{formatWon(salary.amountKrw)}</b>{allocationMessage && <small role="status">{allocationMessage}</small>}{!checking && onRetry && canRetryAllocation(salary) && <div className="existing-salary-check"><button type="button" onClick={onRetry}>다시 확인</button></div>}</div>
      <button className="button button--primary pd-primary" onClick={onPlan ?? onSplit} disabled={!onPlan && allocationMessage !== null} type="button">{onPlan ? '기존 배분 계획 확인하기' : '월급 나누기'}</button>
    </section>
  );
}

/** 최초 설정 전 입금된 급여: 서버가 확인한 배분 한도를 안내한다. */
export function ExistingSalaryCard({ salary, onSplit, onPlan, collapsed, onToggle, onRetry, checking }: { salary: Salary; onSplit: () => void; onPlan?: () => void; collapsed: boolean; onToggle: () => void; onRetry: () => void; checking: boolean }) {
  const eligible = canRecommendSalary(salary);
  const planned = salary.eligibility === 'ALREADY_PLANNED' || Boolean(salary.existingPlanId);
  const status = salary.allocationRecommendationStatus;
  if (checking) return <div className="existing-salary-check" role="status">배분 가능 여부를 확인하는 중이에요…</div>;
  // 정상적인 미권장 결과에는 배분 유도 카드나 재시도 버튼을 표시하지 않는다.
  if (!planned && salary.eligibility !== 'UNCONFIRMED' && status !== 'UNCONFIRMED' && ((typeof salary.selectableMaxKrw === 'number' && salary.selectableMaxKrw < MIN_ALLOCATION_KRW) || salary.eligibility === 'UNAVAILABLE' || status === 'INSUFFICIENT' || status === 'BELOW_THRESHOLD' || status === 'INELIGIBLE')) return null;
  if (!planned && !eligible) return (
    <div className="existing-salary-check">
      <span role="status">{salaryAllocationMessage(salary) ?? '배분 권장 여부를 아직 확인하지 못했어요.'}</span>
      <button type="button" onClick={onRetry} disabled={checking}>다시 확인</button>
    </div>
  );
  const title = planned ? '이미 월급 계획을 세웠어요' : '다음 월급일까지 남은 돈을 나눠볼까요?';
  return (
    <section className={'pd-card existing-salary-card' + (!planned && eligible ? ' is-allocation-ready' : '')} aria-labelledby="existingSalaryTitle">
      <div className="existing-salary-head">
        <h2 id="existingSalaryTitle">{collapsed && eligible ? '남은 돈 나누기' : title}</h2>
        <button type="button" className="existing-salary-toggle" aria-label={collapsed ? '기존 급여 안내 펼치기' : '기존 급여 안내 접기'} aria-expanded={!collapsed} aria-controls="existingSalaryBody" onClick={onToggle}>
          <ChevronDown size={19} aria-hidden="true" />
        </button>
      </div>
      <div id="existingSalaryBody" className="existing-salary-body" hidden={collapsed}>
        {!planned && <>
          <small>배분 가능한 금액</small>
          <strong>{formatWon(salary.selectableMaxKrw)}</strong>
        </>}
        {onPlan ? <Button variant="secondary" onClick={onPlan}>기존 배분 계획 확인하기</Button> : eligible ? <Button variant="primary" onClick={onSplit}>남은 돈 나누기</Button> : null}
      </div>
    </section>
  );
}
