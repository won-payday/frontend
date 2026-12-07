import { afterEach, expect, it, vi } from 'vitest';
import { changePaydayScreen } from './transition';

const original = Object.getOwnPropertyDescriptor(document, 'startViewTransition');
afterEach(() => {
  if (original) Object.defineProperty(document, 'startViewTransition', original);
  else Reflect.deleteProperty(document, 'startViewTransition');
  document.documentElement.classList.remove('payday-transition');
  vi.unstubAllGlobals();
});

function install() {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const transitions: { resolve: () => void; reject: (reason: Error) => void }[] = [];
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: (update: () => void) => {
    update();
    let resolve!: () => void;
    let reject!: (reason: Error) => void;
    const finished = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
    transitions.push({ resolve, reject });
    return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished };
  } });
  return transitions;
}

it('중단된 전환의 오류를 처리하고 클래스를 정리한다', async () => {
  const transitions = install();
  const change = vi.fn();
  changePaydayScreen(change);
  transitions[0].reject(new Error('transition skipped'));
  await Promise.resolve();
  expect(change).toHaveBeenCalledOnce();
  expect(document.documentElement.classList.contains('payday-transition')).toBe(false);
});

it('이전 전환이 완료되어도 새 전환 클래스는 유지한다', async () => {
  const transitions = install();
  changePaydayScreen(() => {});
  changePaydayScreen(() => {});
  transitions[0].resolve();
  await Promise.resolve();
  expect(document.documentElement.classList.contains('payday-transition')).toBe(true);
  transitions[1].resolve();
  await Promise.resolve();
  expect(document.documentElement.classList.contains('payday-transition')).toBe(false);
});
