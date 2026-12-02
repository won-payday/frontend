import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toKstDate } from '../../utils/format';
import { DdayCard, PaydayBanner, PaydayMini } from '../payday/PaydayTopCard';
import { FinancialCalendar } from './FinancialCalendar';
import { useDashboard, useSalary } from './useDashboardQueries';

// 백엔드 확인 필요: 현재 API(v0.2.0-review)에는 '다음 월급날' 필드가 없다.
// 필드가 추가되면 여기에 연결한다. 그 전까지는 D-day 숫자 없이 안내 문구만 보여준다.
const NEXT_PAYDAY_DATE: string | null = null;

export function DashboardPage() {
  const navigate = useNavigate();
  const [bannerClosed, setBannerClosed] = useState(false);
  const dashboard = useDashboard();
  const salaryId = dashboard.data && !dashboard.data.hasPlan ? dashboard.data.currentSalaryId : null;
  const salary = useSalary(salaryId);

  if (dashboard.isPending) return <p className="pd-status" role="status">대시보드를 불러오는 중이에요…</p>;
  if (dashboard.isError) {
    return (
      <div className="pd-status" role="alert">
        <p>대시보드를 불러오지 못했어요.</p>
        <button className="button pd-soft" onClick={() => dashboard.refetch()} type="button">다시 시도</button>
      </div>
    );
  }

  const today = toKstDate(dashboard.data.asOf ?? new Date());
  // 아직 나누지 않은 월급이 있을 때만 배너를 보여준다. 배분 가능 여부 판단은 서버 값(eligibility)을 따른다.
  const unsplitSalary = salary.data && !salary.data.existingPlanId && (salary.data.eligibility === 'ELIGIBLE' || salary.data.eligibility === 'UNCONFIRMED') ? salary.data : null;
  const paydays = [unsplitSalary?.creditedDate, NEXT_PAYDAY_DATE].filter((d): d is string => Boolean(d));
  const goSplit = () => navigate('/payday', { state: { salaryId: unsplitSalary?.salaryId } });

  return (
    <div className="payday-scope pd-dash">
      <div className="pd-top">
        {salaryId && salary.isPending ? (
          <p className="pd-status" role="status">월급 정보를 확인하는 중이에요…</p>
        ) : salaryId && salary.isError ? (
          <div className="pd-status" role="alert">
            <p>월급 정보를 불러오지 못했어요.</p>
            <button className="button pd-soft" onClick={() => salary.refetch()} type="button">다시 시도</button>
          </div>
        ) : unsplitSalary ? (
          bannerClosed ? <PaydayMini salary={unsplitSalary} onSplit={goSplit} /> : <PaydayBanner salary={unsplitSalary} today={today} onSplit={goSplit} onClose={() => setBannerClosed(true)} />
        ) : (
          <DdayCard today={today} nextPaydayDate={NEXT_PAYDAY_DATE} />
        )}
      </div>
      <FinancialCalendar today={today} paydays={paydays} />
    </div>
  );
}
