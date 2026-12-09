import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import {
  useSalaryEvent,
  type SalaryEvent,
  type SubscribeSalary,
} from './SalaryArrival';

it('급여 수신 전에는 대기하고, 같은 입금 신호는 한 번만 반영한다', () => {
  let receive!: (event: SalaryEvent) => void;
  const unsubscribe = vi.fn();
  const subscribe: SubscribeSalary = (callback) => {
    receive = callback;
    return unsubscribe;
  };
  const { result, rerender } = renderHook(
    ({ source }: { source?: SubscribeSalary }) => useSalaryEvent(source),
    { initialProps: { source: subscribe as SubscribeSalary | undefined } },
  );
  const a = {
    id: 'a',
    salary: {
      employer: '우리기획',
      creditedDate: '11월 25일',
      available: 3200000,
      amount: 3200000,
    },
  };
  const b = { ...a, id: 'b' };
  expect(result.current).toBeNull();
  act(() => receive(a));
  expect(result.current).toBe(a);
  act(() => receive(b));
  act(() => receive(a));
  expect(result.current).toBe(b);
  rerender({ source: undefined });
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(result.current).toBeNull();
});
