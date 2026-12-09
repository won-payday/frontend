import type { ReactNode } from 'react';

export function PaydayActions({
  children,
  notice,
}: {
  children: ReactNode;
  notice?: ReactNode;
}) {
  return (
    <div className="payday-action">
      {notice && <div className="payday-action-notice">{notice}</div>}
      <div className="payday-action-buttons">{children}</div>
    </div>
  );
}
