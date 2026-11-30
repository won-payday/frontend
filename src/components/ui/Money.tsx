import { formatWon } from '../../utils/format';
export function Money({ amount }: { amount: number | null }) { return <span className="money">{formatWon(amount)}</span>; }
