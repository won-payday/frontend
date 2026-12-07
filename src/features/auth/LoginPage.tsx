import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronLeft, CircleX } from 'lucide-react';
import { useSession } from '../../app/SessionContext';
import { isDemoAccount } from './demoAccount';

const SPLASH_DURATION_MS = 1500;
const USER_ID_MAX_LENGTH = 10;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 15;

function normalizeUserId(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, USER_ID_MAX_LENGTH);
}

function getNormalizedCursorPosition(value: string, position: number) {
  return normalizeUserId(value.slice(0, position)).length;
}

export function LoginPage() {
  const [showSplash, setShowSplash] = useState(true);
  const [userId, setUserId] = useState('');
  const [userIdInputRevision, setUserIdInputRevision] = useState(0);
  const [password, setPassword] = useState('');
  const [loginFailed, setLoginFailed] = useState(false);
  const [loginNotice, setLoginNotice] = useState('');
  const { signIn } = useSession();
  const loginNoticeTimerRef = useRef<number | null>(null);
  const userIdRef = useRef<HTMLInputElement>(null);
  const userIdSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const missingIdDialogRef = useRef<HTMLDialogElement>(null);
  const missingIdDialogActive = useRef(false);
  const invalidUserId = userId.length > USER_ID_MAX_LENGTH || /[^A-Z0-9]/.test(userId);
  const invalidPassword = password.length > 0 && (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH ||
    /[^!-~]/.test(password)
  );
  const canSubmit = Boolean(userId && password && !invalidUserId && !invalidPassword);

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  useEffect(() => () => {
    if (loginNoticeTimerRef.current !== null) window.clearTimeout(loginNoticeTimerRef.current);
  }, []);

  useLayoutEffect(() => {
    const input = userIdRef.current;
    const selection = userIdSelectionRef.current;
    if (!input || !selection) return;

    input.setSelectionRange(selection.start, selection.end);
    userIdSelectionRef.current = null;
  }, [userIdInputRevision]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    // TODO: 로그인 API(API-28) 연동 후 서버 응답으로 대체한다.
    if (!isDemoAccount(userId, password)) {
      setLoginFailed(true);
      return;
    }
    signIn();
  }

  function showAlternativeLoginNotice() {
    if (loginNoticeTimerRef.current !== null) window.clearTimeout(loginNoticeTimerRef.current);
    setLoginNotice('현재 다른 로그인 방법을 제공하지 않습니다.');
    loginNoticeTimerRef.current = window.setTimeout(() => {
      setLoginNotice('');
      loginNoticeTimerRef.current = null;
    }, 1000);
  }

  function handleLoginBack() {
    if (loginNoticeTimerRef.current !== null) window.clearTimeout(loginNoticeTimerRef.current);
    loginNoticeTimerRef.current = null;
    setLoginNotice('');
    setShowSplash(true);
  }

  if (showSplash) {
    return (
      <main className="login-page">
        <div className="login-splash" role="status" aria-label="우리WON뱅킹 시작 화면">
          <img className="won-icon won-icon--splash" src="/payday/won_bank.png" alt="" aria-hidden="true" />
        </div>
      </main>
    );
  }

  return (
    <main className="login-page">
      <button className="login-back" aria-label="뒤로가기" type="button" onClick={handleLoginBack}>
        <ChevronLeft aria-hidden="true" size={28} strokeWidth={2.2} />
      </button>
      <div className="login-brand" aria-label="우리WON뱅킹">
        <span className="woori-symbol" aria-hidden="true">W</span>
        <span>우리WON뱅킹</span>
      </div>
      <section className="login-content" aria-labelledby="login-title">
        <h1 id="login-title">아이디 로그인</h1>
        <p className="body-copy">아이디와 비밀번호를 입력해 주세요.</p>
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field">
            <span>아이디</span>
            <input
              autoComplete="username"
              autoCapitalize="characters"
              ref={userIdRef}
              className="login-user-id"
              name="username"
              value={userId}
              aria-invalid={invalidUserId || loginFailed}
              aria-describedby={invalidUserId ? 'login-user-id-error' : loginFailed ? 'login-credentials-error' : undefined}
              onChange={(event) => {
                const { value } = event.currentTarget;
                const selectionStart = event.currentTarget.selectionStart ?? value.length;
                const selectionEnd = event.currentTarget.selectionEnd ?? selectionStart;
                userIdSelectionRef.current = {
                  start: getNormalizedCursorPosition(value, selectionStart),
                  end: getNormalizedCursorPosition(value, selectionEnd),
                };
                setUserId(normalizeUserId(value));
                setUserIdInputRevision((revision) => revision + 1);
                setLoginFailed(false);
              }}
              placeholder="최대 10자리 입력(영문+숫자)"
            />
          </label>
          {invalidUserId && (
            <p className="login-field-error" id="login-user-id-error" role="alert">아이디는 영문과 숫자로 최대 10자까지 입력해 주세요.</p>
          )}
          <div className="form-field">
            <label htmlFor="login-password">비밀번호</label>
            <div className="login-password-entry">
              <input
                id="login-password"
                autoComplete="current-password"
                ref={passwordRef}
                name="password"
                type="password"
                value={password}
                readOnly={!userId}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
                aria-invalid={invalidPassword || loginFailed}
                aria-describedby={invalidPassword ? 'login-password-error' : loginFailed ? 'login-credentials-error' : undefined}
                onFocus={() => {
                  const dialog = missingIdDialogRef.current;
                  if (!userId && dialog && !missingIdDialogActive.current) {
                    missingIdDialogActive.current = true;
                    dialog.showModal();
                  }
                }}
                onChange={(event) => {
                  if (!userId) return;
                  setPassword(event.target.value);
                  setLoginFailed(false);
                }}
                placeholder="비밀번호 입력"
              />
              {password.length > 0 && (
                <div className="login-password-tools">
                  <span aria-label="비밀번호 글자 수">{password.length}자</span>
                  <button
                    aria-label="비밀번호 전체 삭제"
                    type="button"
                    onClick={() => {
                      setPassword('');
                      setLoginFailed(false);
                      passwordRef.current?.focus();
                    }}
                  >
                    <CircleX aria-hidden="true" size={20} />
                  </button>
                </div>
              )}
            </div>
          </div>
          {invalidPassword && (
            <p className="login-field-error" id="login-password-error" role="alert">비밀번호는 영문·숫자·특수문자 8~15자로 입력해 주세요.</p>
          )}
          {loginFailed && (
            <p className="login-field-error" id="login-credentials-error" role="alert">
              아이디 또는 비밀번호가 올바르지 않습니다. 입력한 정보를 다시 확인해 주세요.
            </p>
          )}
          <button className="button button--primary" disabled={!canSubmit} type="submit">
            로그인
          </button>
          <div className="login-help" aria-label="로그인 도움말">
            <button disabled type="button">아이디나 비밀번호를 잊으셨나요?</button>
          </div>
          <button
            className="button login-alternative"
            type="button"
            onClick={showAlternativeLoginNotice}
          >
            다른 방법으로 로그인
          </button>
        </form>
        <p className="demo-note">시연용 로그인입니다. 입력한 값은 저장하거나 전송하지 않습니다.</p>
      </section>
      {loginNotice && <div className="toast-message login-alternative-notice" role="status">{loginNotice}</div>}
      <dialog
        aria-labelledby="login-id-required"
        className="login-id-dialog"
        ref={missingIdDialogRef}
        onClose={() => {
          userIdRef.current?.focus();
          missingIdDialogActive.current = false;
        }}
      >
        <p id="login-id-required">아이디를 입력해주세요.</p>
        <form method="dialog">
          <button className="button button--primary" type="submit">확인</button>
        </form>
      </dialog>
    </main>
  );
}
