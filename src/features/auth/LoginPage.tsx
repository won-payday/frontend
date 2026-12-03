import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../../app/SessionContext';
import { isDemoAccount, sanitizeUserId } from './demoAccount';

const SPLASH_DURATION_MS = 1500;
const USER_ID_MAX_LENGTH = 10;

// 영문·숫자만 남긴 뒤 길이를 자른다. 한글이 섞여 붙여 넣어도 영문·숫자가 잘리지 않는다.
function cleanUserId(value: string) {
  return sanitizeUserId(value).slice(0, USER_ID_MAX_LENGTH);
}

function getRedirectPath(state: unknown) {
  const from = (state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  if (!from?.pathname || from.pathname === '/login') return '/';
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
}

export function LoginPage() {
  const [showSplash, setShowSplash] = useState(true);
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState<'userId' | 'password'>('userId');
  const userIdRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const { signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  const restoreFocusRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (error) {
      confirmRef.current?.focus();
    } else if (restoreFocusRef.current) {
      // 배경의 inert가 해제된 뒤에 수정할 입력칸으로 포커스를 돌려준다.
      restoreFocusRef.current = false;
      (errorField === 'userId' ? userIdRef : passwordRef).current?.focus();
    }
  }, [error, errorField]);

  function closeError() {
    restoreFocusRef.current = true;
    setError('');
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') closeError();
    // 대화상자 안의 유일한 버튼에 포커스를 유지한다.
    if (event.key === 'Tab') {
      event.preventDefault();
      confirmRef.current?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) {
      setErrorField('userId');
      setError('아이디를 입력해 주세요.');
      return;
    }
    if (!password) {
      setErrorField('password');
      setError('비밀번호를 입력해 주세요.');
      return;
    }
    // TODO: 로그인 API(API-28) 연동 전 임시 확인. 연동 후 서버 응답으로 대체한다.
    if (!isDemoAccount(userId, password)) {
      setPassword('');
      setErrorField('userId');
      setError('아이디 또는 비밀번호가 일치하지 않아요. 다시 입력해 주세요.');
      return;
    }
    signIn();
    navigate(getRedirectPath(location.state), { replace: true });
  }

  if (showSplash) {
    return (
      <main className="login-page">
        <div className="login-splash" role="status" aria-label="우리WON뱅킹 시작 화면">
          <span className="woori-symbol" aria-hidden="true">W</span>
          <span>우리WON뱅킹</span>
        </div>
      </main>
    );
  }

  return (
    <main className="login-page">
      <div className="login-brand" aria-label="우리WON뱅킹" inert={error ? true : undefined}>
        <span className="woori-symbol" aria-hidden="true">W</span>
        <span>우리WON뱅킹</span>
      </div>
      <section className="login-content" aria-labelledby="login-title" inert={error ? true : undefined}>
        <h1 id="login-title">아이디 로그인</h1>
        <p className="body-copy">아이디와 비밀번호를 입력해 주세요.</p>
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field">
            <span>아이디</span>
            <input
              autoComplete="username"
              ref={userIdRef}
              name="username"
              value={userId}
              onChange={(event) => setUserId(cleanUserId(event.target.value))}
              placeholder="최대 10자리 입력(영문+숫자)"
            />
          </label>
          <label className="form-field">
            <span>비밀번호</span>
            <input
              autoComplete="current-password"
              ref={passwordRef}
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="비밀번호 입력"
            />
          </label>
          <div className="login-help" aria-label="로그인 도움말">
            <button disabled type="button">아이디 찾기</button>
            <span aria-hidden="true" />
            <button disabled type="button">비밀번호 찾기</button>
          </div>
          <button className="button button--primary login-submit" type="submit">로그인</button>
        </form>
        <p className="demo-note">시연용 로그인입니다. 입력한 값은 저장하거나 전송하지 않습니다.</p>
      </section>
      {error && (
        <div className="login-alert-backdrop">
          <section aria-labelledby="login-error-title" aria-describedby="login-error-message" aria-modal="true" className="login-alert" onKeyDown={handleDialogKeyDown} role="alertdialog">
            <h2 id="login-error-title">확인</h2>
            <p id="login-error-message">{error}</p>
            <button className="button button--primary" onClick={closeError} ref={confirmRef} type="button">확인</button>
          </section>
        </div>
      )}
    </main>
  );
}
