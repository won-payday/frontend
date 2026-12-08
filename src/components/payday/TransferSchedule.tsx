import { Money } from '../ui/Money';
import './transfer-schedule.css';

interface ScheduleRow {
  id: string;
  name: string;
  account: string;
  day: number;
  amount: number;
}
export function TransferSchedule({ rows }: { rows: readonly ScheduleRow[] }) {
  return (
    <dl className="transfer-schedule">
      {rows.map((row) => (
        <div key={row.id}>
          <dt>
            {row.name}
            <small>
              {row.account} · 매월 {row.day}일
            </small>
          </dt>
          <dd><Money amount={row.amount} className="" /></dd>
        </div>
      ))}
    </dl>
  );
}
