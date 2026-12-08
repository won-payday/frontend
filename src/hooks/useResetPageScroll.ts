import { useEffect } from 'react';

/** Preserve the existing opt-in scroll reset on screen mount. */
export function useResetPageScroll() {
  useEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }, []);
}
