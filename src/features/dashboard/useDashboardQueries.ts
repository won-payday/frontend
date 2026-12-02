import { useQuery } from '@tanstack/react-query';
import { getCalendar, getDashboard, getSalary } from '../../api/payday';

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: ({ signal }) => getDashboard(signal) });
}

export function useSalary(salaryId: string | null | undefined) {
  return useQuery({ queryKey: ['salary', salaryId], queryFn: ({ signal }) => getSalary(salaryId as string, signal), enabled: Boolean(salaryId) });
}

export function useCalendar(month: string) {
  return useQuery({ queryKey: ['calendar', month], queryFn: ({ signal }) => getCalendar(month, signal) });
}
