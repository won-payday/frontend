import { expect, it } from 'vitest';
import { shouldUseDevBearerAuth } from './auth';

it('명시적으로 활성화한 동일 출처 비보안 HTTP DEV만 Bearer 인증을 사용한다', () => {
  expect(shouldUseDevBearerAuth(true, 'http:', false, true)).toBe(true);
  expect(shouldUseDevBearerAuth(false, 'http:', false, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'https:', true, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'http:', true, true)).toBe(false);
  expect(shouldUseDevBearerAuth(true, 'http:', false, false)).toBe(false);
});
