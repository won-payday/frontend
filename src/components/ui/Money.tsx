import { formatWon } from '../../utils/format';

export function Money({ amount, className = 'money' }: {
  amount: number | null | undefined;
  className?: string;
}) {
  return <span className={className}>{formatWon(amount)}</span>;
}
