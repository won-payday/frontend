import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronLeft, CircleX, Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authFailure, login } from '../../api/auth';
import { useSession } from '../../app/SessionContext';
import { isDemoAccount } from './demoAccount';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { useTransientNotice } from '../../hooks/useTransientNotice';
import { ToastNotice } from '../../components/ui/ToastNotice';
import './signup.css';
import './login-product.css';
import { AuthHeading } from './AuthHeading';
import './auth-product.css';

const SPLASH_DURATION_MS = 1500;
const USER_ID_MAX_LENGTH = 10;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 15;

function normalizeUserId(value: string) {
  const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return normalized.slice(0, USER_ID_MAX_LENGTH);
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { signIn, liveAuth, sessionExpired, expiryNoticeAcknowledged, acknowledgeExpiryNotice } = useSession();
  const forcedNotice = sessionExpired === true && !expiryNoticeAcknowledged && location.state?.authEnded === true;
  // 강제 로그인 이동 및 회원가입 복귀 시 시작 화면을 생략한다.
  const [showSplash, setShowSplash] = useState(() => !forcedNotice && location.state?.skipSplash !== true);
  const [userId, setUserId] = useState('');
  const [userIdInputRevision, setUserIdInputRevision] = useState(0);
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof authFailure> | null>(null);
  const [pending, setPending] = useState(false);
  const { notice: loginNotice, show: showLoginNotice, clear: clearLoginNotice } = useTransientNotice(1000);
  const requestRef = useRef<AbortController | null>(null);
  const loginFailed = failure === 'credentials';
  const userIdRef = useRef<HTMLInputElement>(null);
  const userIdSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const missingIdDialogRef = useRef<HTMLDialogElement>(null);
  const missingIdDialogActive = useRef(false);

  useEffect(() => {
    const dialog = missingIdDialogRef.current;
    if (forcedNotice && !showSplash && dialog && !dialog.open) {
      missingIdDialogActive.current = true;
      dialog.showModal();
    }
  }, [forcedNotice, showSplash]);
  const invalidUserId = userId !== normalizeUserId(userId);
  const invalidPassword = liveAuth
    ? password.length > 128
    : password.length > 0 && (
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH ||
      /[^!-~]/.test(password)
    );
  const canSubmit = Boolean(userId && password && !invalidUserId && !invalidPassword && !pending);

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useLayoutEffect(() => {
    const input = userIdRef.current;
    const selection = userIdSelectionRef.current;
    if (!input || !selection) return;

    input.setSelectionRange(selection.start, selection.end);
    userIdSelectionRef.current = null;
  }, [userIdInputRevision]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || requestRef.current) return;

    if (!liveAuth) {
      if (isDemoAccount(userId, password)) signIn();
      else setFailure('credentials');
      return;
    }

    const request = new AbortController();
    requestRef.current = request;
    setFailure(null);
    setPending(true);
    setPasswordVisible(false);
    try {
      const session = await login(userId, password, request.signal);
      if (!request.signal.aborted) signIn(session);
    } catch (error) {
      if (!request.signal.aborted) setFailure(authFailure(error));
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        if (!request.signal.aborted) setPending(false);
      }
    }
  }

  function showAlternativeLoginNotice() {
    showLoginNotice('현재 다른 로그인 방법을 제공하지 않습니다.');
  }

  function handleLoginBack() {
    requestRef.current?.abort();
    requestRef.current = null;
    setPasswordVisible(false);
    setPending(false);
    clearLoginNotice();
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
    <main className="login-page login-product-page auth-product auth-product--login">
      <button className="login-back" aria-label="뒤로가기" type="button" onClick={handleLoginBack}>
        <ChevronLeft aria-hidden="true" size={28} strokeWidth={2.2} />
      </button>
      <section className="login-content" aria-labelledby="login-title">
        <AuthHeading id="login-title" title="아이디 로그인" description="아이디와 비밀번호를 입력해 주세요." />       <form className="login-form" onSubmit={handleSubmit} noValidate aria-busy={pending}>
          <div className="login-credential-fields" role="group" aria-label="로그인 정보">
          <div className="auth-field">
            <label className="auth-field-label" htmlFor="login-user-id">아이디</label>
            <div className="form-field auth-input">
            <input id="login-user-id"
              autoComplete="username"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && userId && !pending) { event.preventDefault(); passwordRef.current?.focus(); } }}
              ref={userIdRef}
              readOnly={pending}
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
                  start: normalizeUserId(value.slice(0, selectionStart)).length,
                  end: normalizeUserId(value.slice(0, selectionEnd)).length,
                };
                setUserId(normalizeUserId(value));
                setUserIdInputRevision((revision) => revision + 1);
                setFailure(null);
              }}
              placeholder="최대 10자리 입력(영문+숫자)"
            />
            </div>
          {invalidUserId && (
            <p className="login-field-error" id="login-user-id-error" role="alert">아이디는 영문과 숫자로 최대 10자까지 입력해 주세요.</p>
          )}
          </div>
          <div className="auth-field">
            <label className="auth-field-label" htmlFor="login-password">비밀번호</label>
            <div className="form-field auth-input">
            <div className="login-password-entry" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPasswordVisible(false); }}>
              <input
                id="login-password"
                autoComplete="current-password"
                ref={passwordRef}
                name="password"
                type={passwordVisible && password ? 'text' : 'password'}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={password}
                readOnly={!userId || pending}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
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
                  if (!event.target.value) setPasswordVisible(false);
                  setFailure(null);
                }}
                placeholder="비밀번호 입력"
              />
              {password.length > 0 && (
                <div className="login-password-tools">
                  <span aria-label="비밀번호 글자 수">{password.length}자</span>
                  <button aria-label="비밀번호 표시" aria-pressed={passwordVisible && Boolean(password)} aria-controls="login-password" disabled={pending} type="button" onPointerDown={event => { if (event.isPrimary && event.button === 0 && event.currentTarget.parentElement?.closest('.login-password-entry, .signup-password-entry')?.contains(document.activeElement)) event.preventDefault(); }} onClick={event => { if (!event.currentTarget.closest('.login-password-entry')?.contains(document.activeElement)) event.currentTarget.focus(); setPasswordVisible(value => !value); }}>
                    {passwordVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                  </button>
                  <button
                    aria-label="비밀번호 전체 삭제"
                    disabled={pending}
                    type="button"
                    onClick={() => {
                      setPassword('');
                      setPasswordVisible(false);
                      setFailure(null);
                      passwordRef.current?.focus();
                    }}
                  >
                    <CircleX aria-hidden="true" size={20} />
                  </button>
                </div>
              )}
            </div>
          </div>
          </div>
          {failure === 'unavailable' && <p className="login-field-error" role="alert">서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
          {failure === 'unexpected' && <p className="login-field-error" role="alert">로그인 요청을 처리하지 못했어요. 다시 시도해 주세요.</p>}
          {invalidPassword && (
            <p className="login-field-error" id="login-password-error" role="alert">{liveAuth ? '비밀번호는 최대 128자까지 입력해 주세요.' : '비밀번호는 영문·숫자·특수문자 8~15자로 입력해 주세요.'}</p>
          )}
          {loginFailed && (
            <p className="login-field-error" id="login-credentials-error" role="alert">
              아이디 또는 비밀번호가 올바르지 않습니다. 입력한 정보를 다시 확인해 주세요.
            </p>
          )}
          </div>
          <div className="login-primary-actions auth-primary-actions">
          <button className="button button--primary" disabled={!canSubmit} aria-label="로그인" aria-busy={pending} type="submit">
            {pending ? '로그인 중…' : '로그인'}
          </button>
          <p className="login-signup-link">
            처음이신가요?
            <Link
              to={{ pathname: '/signup', search: location.search }}
              aria-disabled={pending || undefined}
              tabIndex={pending ? -1 : undefined}
              onClick={(event) => {
                if (pending) event.preventDefault();
              }}
            >
              회원가입
            </Link>
          </p>
          </div>
          <div className="login-secondary-actions auth-secondary-actions">
          <div className="login-help" aria-label="로그인 도움말">
            <button disabled type="button">아이디나 비밀번호를 잊으셨나요?</button>
            <p>현재 아이디·비밀번호 찾기는 지원하지 않아요.</p>
          </div>
          <button
            className="button login-alternative"
            type="button"
            disabled={pending}
            onClick={showAlternativeLoginNotice}
          >
            다른 방법으로 로그인
          </button>
          </div>
        </form>
        <p className="visually-hidden" role="status" aria-label="로그인 진행 상태">{pending ? '로그인 중…' : ''}</p>
        {!liveAuth && <p className="demo-note">시연용 로그인입니다. 입력한 값은 저장하거나 전송하지 않습니다.</p>}
      </section>
      <ToastNotice message={loginNotice} className="login-alternative-notice" />
      <ConfirmationDialog
        aria-labelledby="login-dialog-message"
        ref={missingIdDialogRef}
        onClose={() => {
          if (forcedNotice) {
            acknowledgeExpiryNotice?.();
            navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
              replace: true,
              state: { ...location.state, authEnded: false, skipSplash: true },
            });
          }
          userIdRef.current?.focus();
          missingIdDialogActive.current = false;
        }}
      >
        <p id="login-dialog-message">{forcedNotice ? '로그인이 만료되었거나 종료되었어요. 다시 로그인해 주세요.' : '아이디를 입력해주세요.'}</p>
        <form method="dialog" onSubmit={() => { if (forcedNotice) acknowledgeExpiryNotice?.(); }}>
          <button className="button button--primary" type="submit">확인</button>
        </form>
      </ConfirmationDialog>
    </main>
  );
}
