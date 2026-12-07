import type { Calendar } from '../../api/dashboard';

export function followingMonth(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
}

/** 서버가 계산한 급여 예정일만 사용하며 공휴일을 프론트에서 재계산하지 않는다. */
export function nextPaydayInMonth(calendar: Calendar, today: string): string | null {
  return calendar.entries.filter(e => e.direction === 'IN' && e.state === 'ESTIMATED' && e.label === '급여 입금 예정' && e.date >= today && e.date.startsWith(calendar.month + '-')).map(e => e.date).sort()[0] ?? null;
}
