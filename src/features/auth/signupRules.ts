// 회원가입(API-33) 입력 규칙. 화면 안내용 검사이며 최종 판단은 서버가 한다.
// 예약 아이디(PAYDAY, P01~P05 등)는 서버가 409로 거절하므로 여기서 막지 않는다.

/** 영문 대문자·숫자 1~10자. 서버는 소문자를 자동으로 바꾸지 않는다. */
export const LOGIN_ID_PATTERN = /^[A-Z0-9]{1,10}$/;
export const PASSWORD_MIN_LENGTH = 8;
/** 서버의 비밀번호 저장 방식 한도(UTF-8 기준 바이트 수). */
export const PASSWORD_MAX_BYTES = 72;
export const NAME_MAX_LENGTH = 100;

const encoder = new TextEncoder();

export function isValidLoginId(value: string): boolean {
  return LOGIN_ID_PATTERN.test(value);
}

export function passwordByteLength(value: string): number {
  return encoder.encode(value).length;
}

/** 8자 이상, UTF-8 72바이트 이하이며 공백만으로 이루어지지 않은 비밀번호인지 본다. */
export function isValidSignupPassword(value: string): boolean {
  if (value.trim().length === 0) return false;
  return value.length >= PASSWORD_MIN_LENGTH && passwordByteLength(value) <= PASSWORD_MAX_BYTES;
}

/** API-33: 공백만 있는 이름과 ISO 제어문자는 허용하지 않는다. */
export function hasNameControlCharacter(value: string): boolean {
  return Array.from(value).some(character => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
  });
}

/** 서버 허용 범위 내에서 서비스 정책상 이름 중간 공백을 제한한다. */
export function isValidNickname(value: string): boolean {
  const name = value.trim();
  return name.length >= 1 && name.length <= NAME_MAX_LENGTH && !hasNameControlCharacter(value) && !/\s/u.test(name);
}
