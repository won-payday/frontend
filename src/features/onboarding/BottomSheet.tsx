import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** 제목 위 작은 안내 문구 */
  lead?: string;
  /** 닫기(×) 버튼 표시. 질문 시트는 '건너뛰기'로 닫는다. */
  closable?: boolean;
  className?: string;
};

/** 아래에서 올라오는 팝업(하단 시트). Esc나 바깥 영역을 누르면 닫힌다. */
export function BottomSheet({ title, onClose, children, lead, closable = true, className }: Props) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef({ onClose, closable });

  useEffect(() => {
    closeRef.current = { onClose, closable };
  }, [onClose, closable]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = sheetRef.current?.querySelector<HTMLElement>('button:not(:disabled):not(.ob-sheet-close)');
    // 입력 폼은 시트 자체에 포커스해 진입 즉시 키보드가 열리지 않게 한다.
    const initial = sheetRef.current?.querySelector('input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled)') ? sheetRef.current : first;
    (initial ?? sheetRef.current?.querySelector<HTMLElement>('button:not(:disabled)') ?? sheetRef.current)?.focus({ preventScroll: true });
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); if (closeRef.current.closable) closeRef.current.onClose(); return; }
      if (event.key !== 'Tab' || !sheetRef.current) return;
      // Tab·Shift+Tab이 시트 안에서만 돌게 해서 뒤 화면 버튼으로 빠져나가지 않게 한다.
      const items = Array.from(sheetRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'));
      if (items.length === 0) { event.preventDefault(); sheetRef.current.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const inside = sheetRef.current.contains(current);
      if (event.shiftKey && (current === first || !inside || current === sheetRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (current === last || !inside || current === sheetRef.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      root.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="ob-sheet-backdrop" onClick={(event) => { if (closable && event.target === event.currentTarget) onClose(); }}>
      <div aria-labelledby={titleId} aria-modal="true" className={`ob-sheet${className ? ` ${className}` : ''}`} ref={sheetRef} role="dialog" tabIndex={-1}>
        {closable && <button aria-label="닫기" className="ob-sheet-close" onClick={onClose} type="button"><X aria-hidden="true" size={22} /></button>}
        {lead && <p className="ob-sheet-lead">{lead}</p>}
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
