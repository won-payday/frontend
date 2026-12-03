// TODO: 로그인 API(API-28) 연동 전까지만 쓰는 임시 시연 계정입니다.
// 연동 후에는 서버에서 계정을 확인하고 이 파일을 삭제합니다. 실제 고객 계정이 아닙니다.
export const DEMO_ACCOUNT = { userId: 'PAYDAY', password: '1234abcd@' } as const;

export function isDemoAccount(userId: string, password: string) {
  return userId === DEMO_ACCOUNT.userId && password === DEMO_ACCOUNT.password;
}

/** 아이디 입력에서 영문과 숫자만 남긴다. */
export function sanitizeUserId(value: string) {
  return value.replace(/[^A-Za-z0-9]/g, '');
}
