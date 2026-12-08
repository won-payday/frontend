import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function PaydayActions({
  children,
  notice,
}: {
  children: ReactNode;
  notice?: ReactNode;
}) {
  const actionRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const action = actionRef.current;
    const section = action?.closest<HTMLElement>('.payday-with-action');
    if (!action || !section) return;
    const update = () => {
      section.style.setProperty('--payday-action-height', `${Math.ceil(action.getBoundingClientRect().height)}px`);
      section.setAttribute('data-action-measured', '');
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(action);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      section.style.removeProperty('--payday-action-height');
      section.removeAttribute('data-action-measured');
    };
  }, [notice]);
  return (
    <div className="payday-action" ref={actionRef}>
      {notice && <div className="payday-action-notice">{notice}</div>}
      <div className="payday-action-buttons">{children}</div>
    </div>
  );
}
