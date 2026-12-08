import { useCallback, useEffect, useRef, useState } from 'react';

/** Replace the previous notice and restart its lifetime on every show. */
export function useTransientNotice(durationMs = 2400) {
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setNotice('');
  }, []);
  const show = useCallback((message: string) => {
    window.clearTimeout(timer.current);
    setNotice(message);
    timer.current = window.setTimeout(clear, durationMs);
  }, [clear, durationMs]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { notice, show, clear };
}
