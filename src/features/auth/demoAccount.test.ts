import { expect, it } from 'vitest';
import { isDemoAccount, sanitizeUserId } from './demoAccount';

it('시연 계정과 일치할 때만 로그인을 허용한다', () => {
  expect(isDemoAccount('payday', '1234abcd@')).toBe(true);
  expect(isDemoAccount('payday', 'wrong-password')).toBe(false);
  expect(isDemoAccount('PayDay', '1234abcd@')).toBe(false);
  expect(isDemoAccount('', '')).toBe(false);
});

it('아이디 입력에서 영문과 숫자만 남긴다', () => {
  expect(sanitizeUserId('pay-day 01')).toBe('payday01');
  expect(sanitizeUserId('페이데이payday')).toBe('payday');
  expect(sanitizeUserId('Payday123')).toBe('Payday123');
});
