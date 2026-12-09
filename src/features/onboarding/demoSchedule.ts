import type { Expense } from '../../api/onboarding';

// 휴일 데이터는 2026년 11~12월 시연 기간 기준. 실제 일정은 기관 응답을 사용한다.
const demoHolidays = new Set(['2026-12-25', '2027-01-01']);

function calendarDate(year: number, month: number, day: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(day, lastDay)));
}

export function scheduledPayday(year: number, month: number, day: number) {
  const date = calendarDate(year, month, day);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6 || demoHolidays.has(date.toISOString().slice(0, 10))) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return date.toISOString().slice(0, 10);
}

export function nextDemoPayday(today: string, day = 25) {
  const [year, month] = today.split('-').map(Number);
  const scheduled = scheduledPayday(year, month, day);
  return scheduled > today ? scheduled : scheduledPayday(year, month + 1, day);
}

export function firstCycleFixedLiving(schedules: Expense[], nextPayday: string) {
  return schedules.reduce((total, item) => {
    if (!item.active || (item.purpose !== 'LIVING' && item.purpose !== 'CARD')) return total;
    const date = item.purpose === 'CARD' ? item.expectedProcessingDate
      : calendarDate(2026, item.dueDay >= 25 ? 11 : 12, item.dueDay).toISOString().slice(0, 10);
    if (!date || date < '2026-11-25' || date >= nextPayday) return total;
    return total + (item.amountKrw ?? 0);
  }, 0);
}
