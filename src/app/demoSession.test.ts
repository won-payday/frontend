import { afterEach, expect, it, vi } from 'vitest';
import { DEMO_STORAGE_PREFIX, readDemoIdentity, resetDemoStorage } from './demoSession';
import { getDocumentMode, assertRealApiAllowed } from './serviceMode';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('정확한 모드 경로만 분리하고 일반 로그인/가입을 보존한다', () => {
  expect(['/demo', '/demo/', '/demo/dashboard'].map(getDocumentMode)).toEqual(['demo', 'demo', 'demo']);
  expect(getDocumentMode('/judge')).toBe('judge');
  expect(['/student', '/student/', '/student/signup', '/student/dashboard'].map(getDocumentMode)).toEqual(['student', 'student', 'student', 'student']);
  expect(['/demography', '/', '/login', '/signup'].map(getDocumentMode)).toEqual(['real', 'real', 'real', 'real']);
});

it('탭 합성 식별자는 다시 읽을 수 있고 초기화는 실제 저장 키에 영향을 주지 않는다', () => {
  sessionStorage.setItem('payday-dev-bearer', 'synthetic-test-value');
  const id = readDemoIdentity();
  expect(id).toMatch(/^demo-/);
  expect(readDemoIdentity()).toBe(id);
  sessionStorage.setItem(DEMO_STORAGE_PREFIX + 'menu-history', '[]');
  resetDemoStorage();
  expect(readDemoIdentity()).not.toBe(id);
  expect(sessionStorage.getItem(DEMO_STORAGE_PREFIX + 'menu-history')).toBeNull();
  expect(sessionStorage.getItem('payday-dev-bearer')).toBe('synthetic-test-value');
});

it('저장소 접근 제한 시에도 합성 식별자 생성 및 초기화가 가능하다', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(readDemoIdentity()).toMatch(/^demo-/);
  expect(() => resetDemoStorage()).not.toThrow();
});

it('공개 체험 경로에서 실제 API 전송을 거부한다', () => {
  window.history.replaceState(null, '', '/demo/dashboard');
  expect(() => assertRealApiAllowed()).toThrow('학생용 체험');
});
