const wonFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const manWonFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });
const kstDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

export function formatWon(amount: number | null | undefined): string { return amount == null || !Number.isFinite(amount) ? '확인 필요' : `${wonFormatter.format(amount)}원`; }

/** 캘린더 칸처럼 좁은 곳에 쓰는 만 원 단위 표시. 320000 → "32만", 7000 → "0.7만" */
export function formatManWon(amount: number | null | undefined): string { return amount == null || !Number.isFinite(amount) ? '확인 필요' : `${manWonFormatter.format(amount / 10000)}만`; }

/** ISO 시각을 한국 날짜(YYYY-MM-DD)로 바꾼다. */
export function toKstDate(value: string | Date): string {
  const parts = kstDateFormatter.formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** "2026-11-24" → "11월 24일 화요일" */
export function formatDayLabel(isoDate: string): string { const [y, m, d] = isoDate.split('-').map(Number); return `${m}월 ${d}일 ${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`; }

/** 두 날짜(YYYY-MM-DD) 사이 일수. 같은 날이면 0. */
export function daysBetween(from: string, to: string): number { return Math.round((Date.parse(to) - Date.parse(from)) / 86400000); }

/** 표시용: 'YYYY-MM-DD' → 'YYYY년 M월 D일' */
export function formatKoreanDate(isoDate: string): string { const [y, m, d] = isoDate.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; }

/** 표시용: 숫자 문자열에 천 단위 쉼표('100000' → '100,000'). 값 자체는 바꾸지 않는다. */
export function formatThousands(digits: string): string { return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/** Direction is supplied by the server; unknown amounts must never acquire a currency sign. */
export function formatDirectedWon(amount: number | null | undefined, direction: 'IN' | 'OUT', compact = false): string {
  if (amount == null || !Number.isFinite(amount)) return '금액 확인 중';
  const formatted = compact && amount >= 1000 ? formatManWon(amount) : formatWon(amount);
  return `${direction === 'IN' ? '+' : '-'}${formatted}`;
}

/** 서버 조회 시각을 한국 날짜와 시각으로 표시한다. */
export function formatKoreanDateTime(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return '확인 필요';
  const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(value));
  return `${formatKoreanDate(toKstDate(value))} ${time}`;
}
