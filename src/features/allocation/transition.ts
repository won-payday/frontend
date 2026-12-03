import { flushSync } from 'react-dom';

export function changePaydayScreen(change: () => void) {
  if (
    !document.startViewTransition ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    change();
    return;
  }
  document.documentElement.classList.add('payday-transition');
  const transition = document.startViewTransition(() => flushSync(change));
  void transition.finished.finally(() =>
    document.documentElement.classList.remove('payday-transition'),
  );
}
