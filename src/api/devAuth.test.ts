import { expect, it } from 'vitest';
import { useDevBearerAuth } from './auth';

it('명시적으로 활성화한 동일 출처 비보안 HTTP DEV만 Bearer 인증을 사용한다', () => {
  expect(useDevBearerAuth(true, 'http:', false, true)).toBe(true);
  expect(useDevBearerAuth(false, 'http:', false, true)).toBe(false);
  expect(useDevBearerAuth(true, 'https:', true, true)).toBe(false);
  expect(useDevBearerAuth(true, 'http:', true, true)).toBe(false);
  expect(useDevBearerAuth(true, 'http:', false, false)).toBe(false);
});
