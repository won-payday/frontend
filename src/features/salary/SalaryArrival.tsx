import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { SalaryBanner } from './SalaryBanner';
import type { SalaryNotice } from './SalaryEntry';

export interface SalaryEvent {
  id: string;
  salary: SalaryNotice;
}

// The transport supplies a matched deposit after the salary details are available.
export type SubscribeSalary = (
  receive: (event: SalaryEvent) => void,
) => () => void;

export function useSalaryEvent(subscribe?: SubscribeSalary) {
  const [event, setEvent] = useState<SalaryEvent | null>(null);
  useEffect(() => {
    if (!subscribe) return;
    const seen = new Set<string>();
    const unsubscribe = subscribe((next) => {
      if (seen.has(next.id)) return;
      seen.add(next.id);
      setEvent(next);
    });
    return () => {
      unsubscribe();
      setEvent(null);
    };
  }, [subscribe]);
  return event;
}

export function SalaryArrival({
  event,
  children,
  compact = false,
}: {
  event: SalaryEvent | null;
  children?: ReactNode;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const [visibleId, setVisibleId] = useState(event?.id);
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(
      () => setVisibleId(event.id),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
    );
    return () => clearTimeout(timer);
  }, [event]);
  const slot = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = slot.current,
      inner = content.current;
    if (!outer || !inner) return;
    const measure = () => {
      outer.style.height = inner.getBoundingClientRect().height + 'px';
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="salary-arrival-slot" ref={slot}>
      <div className="salary-arrival-content" ref={content}>
        {event && visibleId === event.id ? (
          <SalaryBanner
            key={event.id}
            compact={compact}
            salary={event.salary}
            onOpen={() => navigate('/payday')}
          />
        ) : (
          <div className={event ? 'salary-leaving' : undefined}>{children}</div>
        )}
      </div>
    </div>
  );
}
