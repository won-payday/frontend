import { expect, it } from 'vitest';
import { isValidLoginId, isValidNickname, isValidSignupPassword, passwordByteLength } from './signupRules';

it('아이디는 영문 대문자·숫자 1~10자만 허용한다', () => {
  expect(isValidLoginId('')).toBe(false);
  expect(isValidLoginId('A')).toBe(true);
  expect(isValidLoginId('ABCDE12345')).toBe(true);
  expect(isValidLoginId('ABCDE123456')).toBe(false);
  expect(isValidLoginId('user01')).toBe(false);
  expect(isValidLoginId('USER-01')).toBe(false);
  expect(isValidLoginId('USER 01')).toBe(false);
});

it('비밀번호는 8자 이상, UTF-8 72바이트 이하만 허용한다', () => {
  expect(isValidSignupPassword('a'.repeat(7))).toBe(false);
  expect(isValidSignupPassword('a'.repeat(8))).toBe(true);
  expect(isValidSignupPassword('a'.repeat(72))).toBe(true);
  expect(isValidSignupPassword('a'.repeat(73))).toBe(false);

  // 한글은 1자에 3바이트: 24자 = 72바이트, 영문 1자를 더하면 73바이트
  expect(passwordByteLength('가'.repeat(24))).toBe(72);
  expect(isValidSignupPassword('가'.repeat(24))).toBe(true);
  expect(isValidSignupPassword('가'.repeat(24) + 'a')).toBe(false);
  expect(isValidSignupPassword('abcd' + '가'.repeat(23))).toBe(false);
});

it('공백 8자는 통과하지 않는다', () => {
  expect(isValidSignupPassword(' '.repeat(8))).toBe(false);
  expect(isValidSignupPassword('\t'.repeat(8))).toBe(false);
  expect(isValidSignupPassword(' abc def ')).toBe(true);
});

it('닉네임은 앞뒤 공백을 뺀 뒤 1~100자만 허용한다', () => {
  expect(isValidNickname('   ')).toBe(false);
  expect(isValidNickname('')).toBe(false);
  expect(isValidNickname('가')).toBe(true);
  expect(isValidNickname(' 가 ')).toBe(true);
  expect(isValidNickname('홍 길동')).toBe(false);
  expect(isValidNickname('Alex Kim')).toBe(false);
  expect(isValidNickname('가'.repeat(100))).toBe(true);
  expect(isValidNickname('가'.repeat(101))).toBe(false);
});
