import { Pie, PieChart, ResponsiveContainer } from 'recharts';
import { formatWon } from '../../utils/format';

export type AllocationSlice = {
  label: string;
  amount: number;
  category: 'living' | 'debt' | 'saving' | 'investment' | 'cash';
};

export function AllocationChart({ items }: { items: AllocationSlice[] }) {
  const data = items
    .filter((item) => item.amount > 0)
    .map((item) => ({ ...item, fill: `var(--color-${item.category})` }));
  if (!data.length) return <p>표시할 배분 정보가 없어요.</p>;
  return (
    <div>
      <div style={{ height: 180 }} aria-hidden="true">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="amount" nameKey="label" innerRadius={50} outerRadius={75} isAnimationActive={false} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="chart-legend">
        {items.map((item, i) => (
          <li key={`${item.category}-${i}`}>
            <span>{item.label}</span><strong>{formatWon(item.amount)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
