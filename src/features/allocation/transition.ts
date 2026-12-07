import { flushSync } from 'react-dom';

let generation = 0;

export function changePaydayScreen(change: () => void) {
  if (
    !document.startViewTransition ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    change();
    return;
  }
  const current = ++generation;
  const root = document.documentElement;
  root.classList.add('payday-transition');
  const cleanup = () => {
    if (generation === current) root.classList.remove('payday-transition');
  };
  let changed = false;
  const update = () => {
    changed = true;
    flushSync(change);
  };
  try {
    const transition = document.startViewTransition(update);
    // ready/updateCallbackDone도 중단 또는 업데이트 오류에서 reject될 수 있다.
    void transition.ready.catch(() => undefined);
    void transition.updateCallbackDone.catch(() => undefined);
    void transition.finished.then(cleanup, cleanup);
  } catch (error) {
    cleanup();
    if (changed) throw error;
    change();
  }
}
