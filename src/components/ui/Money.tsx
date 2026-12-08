import { formatWon } from '../../utils/format';

export function Money({ amount, className = 'money', separateUnit = false }: {
  amount: number | null | undefined;
  className?: string;
  separateUnit?: boolean;
}) {
  const formatted = formatWon(amount);
  return <span className={className}>{separateUnit && formatted.endsWith('원') ? <>{formatted.slice(0, -1)}<span>원</span></> : formatted}</span>;
}
