import { expect, it } from 'vitest';
import { formatPcCode, normalizePcCode, takeJudgeInvite } from './judgeInvite';

it('PC 코드의 ASCII 대소문자·하이픈·공백만 정규화한다', () => {
  expect(normalizePcCode('abcd-efgh jkmn')).toBe('ABCDEFGHJKMN');
  expect(formatPcCode('abcdefgh jkmn')).toBe('ABCD-EFGH-JKMN');
  expect(normalizePcCode('abcd-efgh IKMN')).toBeNull();
  expect(normalizePcCode('ＡBCD-EFGH-JKMN')).toBeNull();
});

it('QR fragment는 주소에서 제거하고 중복 토큰은 거절한다', () => {
  const original = location.pathname + location.search + location.hash;
  try {
    const token = 'A'.repeat(43);
    history.replaceState(null, '', '/judge/#invite=' + token);
    expect(takeJudgeInvite(window)).toBe(token);
    expect(location.hash).toBe('');
    history.replaceState(null, '', '/judge/#invite=' + token + '&invite=' + token);
    expect(takeJudgeInvite(window)).toBe('');
    expect(location.hash).toBe('');
  } finally { history.replaceState(null, '', original); }
});
