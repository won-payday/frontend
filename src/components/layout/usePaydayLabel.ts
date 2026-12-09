import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';

export function usePaydayLabel(label: string) {
  const setLabel = useOutletContext<((value: string | null) => void) | null>();
  useEffect(() => {
    setLabel?.(label);
    return () => setLabel?.(null);
  }, [label, setLabel]);
}
