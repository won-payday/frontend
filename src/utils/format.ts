export function formatWon(amount: number | null | undefined): string { return amount == null ? '확인 필요' : `${new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 }).format(amount)}원`; }
