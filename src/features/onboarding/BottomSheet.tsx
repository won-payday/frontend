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
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = sheetRef.current?.querySelector<HTMLElement>('input, select, button:not(.ob-sheet-close)');
    (first ?? sheetRef.current)?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return (
    <div className="ob-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div aria-labelledby={titleId} aria-modal="true" className={`ob-sheet${className ? ` ${className}` : ''}`} ref={sheetRef} role="dialog" tabIndex={-1}>
        {closable && <button aria-label="닫기" className="ob-sheet-close" onClick={onClose} type="button"><X aria-hidden="true" size={22} /></button>}
        {lead && <p className="ob-sheet-lead">{lead}</p>}
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
