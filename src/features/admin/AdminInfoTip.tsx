import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Info } from 'lucide-react';

const GAP = 8;
const EDGE = 12;

// 안내만 표시하는 개발용 disclosure. 서버 상태나 작업을 변경하지 않는다.
export function AdminInfoTip({ label, description }: { label: string; description: string }) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const expanded = position !== null;

  const toggle = () => {
    if (expanded) {
      setPosition(null);
      return;
    }
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(300, Math.max(1, window.innerWidth - EDGE * 2));
    const left = Math.max(EDGE, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - EDGE - width));
    const below = window.innerHeight - rect.bottom - GAP - EDGE;
    const above = rect.top - GAP - EDGE;
    const useBelow = below >= 180 || below >= above;
    setPosition({
      width,
      left,
      maxHeight: Math.max(1, useBelow ? below : above),
      ...(useBelow ? { top: rect.bottom + GAP } : { bottom: window.innerHeight - rect.top + GAP }),
    });
  };

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setPosition(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPosition(null);
      trigger.current?.focus();
    };
    const resize = () => setPosition(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    // 레이아웃이 이동하면 오래된 좌표의 안내를 숨긴다. 안내 내부 스크롤은 허용한다.
    window.addEventListener('scroll', outside, true);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', resize);
    };
  }, [expanded]);

  return (
    <span className="ac-info-tip" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="ac-info-trigger"
        aria-label={label + ' 도움말'}
        aria-expanded={expanded}
        aria-controls={id}
        aria-describedby={expanded ? id : undefined}
        onClick={toggle}
      >
        <Info size={15} aria-hidden="true"/>
      </button>
      <span id={id} className="ac-info-panel" role="region" aria-label={label + ' 설명'} hidden={!expanded} style={position ?? undefined}>
        <span className="ac-info-title">{label}</span>
        <span className="ac-info-description">{description}</span>
      </span>
    </span>
  );
}
