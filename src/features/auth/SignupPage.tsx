import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, ChevronLeft, Eye, EyeOff, Info } from 'lucide-react';
import { isAxiosError } from 'axios';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { signup, signupFailure, type SignupFailure, type SignupInput } from '../../api/auth';
import { useSession } from '../../app/SessionContext';
import { isReservedSignupLoginId, mockSignup, readSignupScenario } from './mockSignup';
import {
  NAME_MAX_LENGTH,
  hasNameControlCharacter,
  isValidNickname,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  isValidLoginId,
  isValidSignupPassword,
  passwordByteLength,
} from './signupRules';
import { checkSignupLoginId } from './signupAvailability';
import './signup.css';
import { AuthHeading } from './AuthHeading';
import './auth-product.css';

const LOGIN_ID_MAX_LENGTH = 10;
const LOGIN_ID_UNAVAILABLE_ERROR_ID = 'signup-login-id-unavailable';
const LOGIN_ID_CHECK_MESSAGE_ID = 'signup-login-id-check-message';
// 로그인 화면으로 돌아갈 때 시작 화면을 다시 보여 주지 않는다. LoginRoute의 state.from과는 키를 나눈다.
const LOGIN_RETURN_STATE = { skipSplash: true };

function normalizeLoginId(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LOGIN_ID_MAX_LENGTH);
}

// 입력칸 아래 안내 문구. 값이 비어 있으면 보여 주지 않는다.
function passwordError(value: string) {
  if (!value) return null;
  if (value.trim().length === 0) return '공백만으로는 비밀번호를 만들 수 없어요.';
  if (value.length < PASSWORD_MIN_LENGTH) return '비밀번호는 8자 이상 입력해 주세요.';
  if (passwordByteLength(value) > PASSWORD_MAX_BYTES) return '비밀번호가 너무 길어요. 영문 기준 최대 72자이며, 한글 등은 더 짧게 입력해 주세요.';
  return null;
}

const FAILURE_MESSAGES: Record<Exclude<SignupFailure, 'loginIdUnavailable'>, string> = {
  invalid: '입력한 내용을 다시 확인해 주세요.',
  limitReached: '현재 가입 가능 인원이 모두 찼어요.',
  rateLimited: '요청이 많아 잠시 가입할 수 없어요. 잠시 후 다시 시도해 주세요.',
  disabled: '회원가입을 준비하고 있어요. 잠시 후 다시 이용해 주세요.',
  unavailable: '가입 결과를 확인하지 못했어요. 같은 아이디로 로그인해 보시고, 안 되면 잠시 후 다시 시도해 주세요.',
  server: '일시적인 오류가 생겼어요. 잠시 후 다시 시도해 주세요.',
  unexpected: '회원가입 요청을 처리하지 못했어요. 다시 시도해 주세요.',
};

export function SignupPage() {
  const [loginId, setLoginId] = useState('');
  const [loginIdRevision, setLoginIdRevision] = useState(0);
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [name, setName] = useState('');
  const [checkedId, setCheckedId] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState('');
  const checkRef = useRef<AbortController | null>(null);
  const [failure, setFailure] = useState<SignupFailure | null>(null);
  const [pending, setPending] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const loginIdRef = useRef<HTMLInputElement>(null);
  const loginIdSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const { isAuthenticated, liveAuth, signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  const passwordMessage = passwordError(password);
  const confirmMessage = passwordConfirm && passwordConfirm !== password ? '비밀번호가 일치하지 않아요.' : null;
  const loginIdUnavailable = failure === 'loginIdUnavailable';
  const idChecked = Boolean(loginId && checkedId === loginId);
  const normalizedName = name.trim();
  const nameMessage = !name ? null
    : !normalizedName ? '이름을 입력해 주세요.'
    : normalizedName.length > NAME_MAX_LENGTH ? '이름은 100자까지 입력할 수 있어요.'
    : hasNameControlCharacter(name) ? '이름에 입력할 수 없는 문자가 있어요.'
    : /\s/u.test(normalizedName) ? '이름은 공백 없이 입력해 주세요.'
    : null;
  const canSubmit =
    isValidLoginId(loginId) &&
    (!liveAuth || checkedId === loginId) &&
    !checking && isValidNickname(name) &&
    isValidSignupPassword(password) &&
    passwordConfirm === password &&
    !pending;

  useEffect(() => () => { requestRef.current?.abort(); checkRef.current?.abort(); }, []);

  // 아이디를 정제한 뒤에도 입력 중이던 커서 위치를 유지한다.
  useLayoutEffect(() => {
    const input = loginIdRef.current;
    const selection = loginIdSelectionRef.current;
    if (!input || !selection) return;
    input.setSelectionRange(selection.start, selection.end);
    loginIdSelectionRef.current = null;
  }, [loginIdRevision]);

  if (isAuthenticated) return <Navigate to="/" replace />;

  async function handleCheck() {
    if (!isValidLoginId(loginId) || pending || checkRef.current) return;
    const request = new AbortController();
    checkRef.current = request;
    setChecking(true);
    setCheckedId('');
    setCheckMessage('');
    setFailure(null);
    try {
      const available = liveAuth
        ? await checkSignupLoginId(loginId, request.signal)
        : !isReservedSignupLoginId(loginId);
      if (!request.signal.aborted) {
        if (available) { setCheckedId(loginId); setCheckMessage('사용할 수 있는 아이디예요.'); }
        else setFailure('loginIdUnavailable');
      }
    } catch (error) {
      if (!request.signal.aborted) {
        const status = isAxiosError(error) ? error.response?.status : undefined;
        setCheckMessage(status === 503
          ? '지금은 아이디 중복 확인을 이용할 수 없어요. 잠시 후 다시 시도해 주세요.'
          : status === 429
            ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
            : '아이디 확인을 완료하지 못했어요. 다시 시도해 주세요.');
      }
    } finally {
      if (checkRef.current === request) {
        checkRef.current = null;
        setChecking(false);
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || requestRef.current) return;

    const request = new AbortController();
    requestRef.current = request;
    setFailure(null);
    setPending(true);
    setPasswordVisible(false);
    setConfirmVisible(false);
    // 비밀번호 확인 값은 화면에서만 비교하고 보내지 않는다.
    const input: SignupInput = { loginId, password, name: normalizedName };
    try {
      if (liveAuth) {
        const session = await signup(input, request.signal);
        if (!request.signal.aborted) signIn(session);
      } else {
        // 시연 모드: 가짜 토큰을 API 세션에 넣지 않고 시연 로그인과 같은 방식으로 들어간다.
        await mockSignup(input, request.signal, readSignupScenario(location.search));
        if (!request.signal.aborted) signIn();
      }
    } catch (error) {
      if (!request.signal.aborted) {
        const reason = signupFailure(error);
        if (reason === 'loginIdUnavailable') { setCheckedId(''); setCheckMessage(''); }
        setFailure(reason);
      }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  }

  function handleBack() {
    requestRef.current?.abort();
    checkRef.current?.abort();
    navigate({ pathname: '/login', search: location.search }, { state: LOGIN_RETURN_STATE });
  }

  return (
    <main className="login-page signup-page auth-product auth-product--signup">
      <button className="login-back" aria-label="뒤로가기" type="button" onClick={handleBack} disabled={pending}>
        <ChevronLeft aria-hidden="true" size={28} strokeWidth={2.2} />
      </button>
      <section className="login-content signup-content" aria-labelledby="signup-title">
        <AuthHeading id="signup-title" title="회원가입" />
        <p className="auth-privacy-note">실제 계좌·이메일·전화번호는 입력하지 않아요.</p>
        <form className="login-form signup-form" onSubmit={handleSubmit} noValidate>
          <section className="signup-account-fields" aria-labelledby="signup-account-title">
            <h2 id="signup-account-title" className="signup-section-title">로그인 정보</h2>
          <div className="signup-field-group auth-field">
            <label className="auth-field-label" htmlFor="signup-login-id">아이디</label>
            <div className="signup-id-row">
              <div className="form-field auth-input">
                <input id="signup-login-id"
              ref={loginIdRef}
              name="username"
              autoComplete="username"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              readOnly={pending}
              value={loginId}
              aria-invalid={loginIdUnavailable}
              aria-describedby={loginIdUnavailable ? LOGIN_ID_UNAVAILABLE_ERROR_ID : checkMessage ? LOGIN_ID_CHECK_MESSAGE_ID : liveAuth && !checking ? 'signup-id-hint' : undefined}
              onChange={(event) => {
                const { value } = event.currentTarget;
                const selectionStart = event.currentTarget.selectionStart ?? value.length;
                const selectionEnd = event.currentTarget.selectionEnd ?? selectionStart;
                loginIdSelectionRef.current = {
                  start: normalizeLoginId(value.slice(0, selectionStart)).length,
                  end: normalizeLoginId(value.slice(0, selectionEnd)).length,
                };
                checkRef.current?.abort();
                checkRef.current = null;
                setChecking(false);
                setCheckedId('');
                setCheckMessage('');
                setLoginId(normalizeLoginId(value));
                setLoginIdRevision((revision) => revision + 1);
                setFailure(null);
              }}
              placeholder="영문 대문자·숫자 1~10자"
            />
              </div>
              <button className={`button signup-id-check${idChecked ? ' is-checked' : ''}`} type="button" aria-label={idChecked ? '아이디 확인 완료' : '아이디 중복 확인'} aria-busy={checking} disabled={!isValidLoginId(loginId) || checking || pending || idChecked} onClick={() => void handleCheck()}>
                {checking ? '확인 중…' : idChecked ? <><Check size={15} aria-hidden="true" /> 확인 완료</> : '중복 확인'}
              </button>
            </div>
            <div className="signup-feedback">
              {liveAuth && !checking && !checkMessage && !loginIdUnavailable && <p id="signup-id-hint" className="signup-field-message signup-hint">아이디 중복 확인 후 가입할 수 있어요.</p>}
              {checkMessage && <p id={LOGIN_ID_CHECK_MESSAGE_ID} className={`signup-field-message ${checkedId === loginId ? 'signup-field-message--success' : 'signup-field-message--error'}`} role={checkedId === loginId ? 'status' : 'alert'}>{checkMessage}</p>}
              {loginIdUnavailable && (
                <p className="signup-field-message signup-field-message--error" id={LOGIN_ID_UNAVAILABLE_ERROR_ID} role="alert">
                  사용할 수 없는 아이디예요. 다른 아이디를 입력해 주세요.
                </p>
              )}
            </div>
          </div>

          <div className="signup-credentials" role="group" aria-label="비밀번호 설정">
          <div className="signup-field-group auth-field">
            <div className="signup-password-label">
              <label className="auth-field-label" htmlFor="signup-password">비밀번호</label>
              <p className="signup-hint" id="signup-password-hint">8자 이상 · 최대 72바이트(영문 72자)</p>
            </div>
            <div className="form-field auth-input">
              <div className="signup-password-entry" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPasswordVisible(false); }}>
              <input
                id="signup-password"
                name="new-password"
                type={passwordVisible && password ? 'text' : 'password'}
                autoCapitalize="none"
                enterKeyHint="next"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="new-password"
                readOnly={pending}
                value={password}
                aria-invalid={Boolean(passwordMessage)}
                aria-describedby={passwordMessage ? 'signup-password-error' : 'signup-password-hint'}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (!event.target.value) setPasswordVisible(false);
                  setFailure(previous => previous === 'loginIdUnavailable' ? previous : null);
                }}
                placeholder="비밀번호 입력"
              />
                <button className="signup-password-toggle" type="button" aria-label="비밀번호 표시" aria-controls="signup-password" aria-pressed={passwordVisible} disabled={pending || !password} onPointerDown={event => { if (event.isPrimary && event.button === 0 && event.currentTarget.parentElement?.closest('.login-password-entry, .signup-password-entry')?.contains(document.activeElement)) event.preventDefault(); }} onClick={event => { if (!event.currentTarget.parentElement?.contains(document.activeElement)) event.currentTarget.focus(); setPasswordVisible(value => !value); }}>
                  {passwordVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                </button>
              </div>
            </div>
            <div className="signup-feedback">
            {passwordMessage ? (
              <p className="login-field-error" id="signup-password-error" role="alert">{passwordMessage}</p>
            ) : null}
            </div>
          </div>

          <div className="signup-field-group auth-field">
            <label className="auth-field-label" htmlFor="signup-password-confirm">비밀번호 확인</label>
            <div className="form-field auth-input">
              <div className="signup-password-entry" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setConfirmVisible(false); }}>
              <input
                id="signup-password-confirm"
                type={confirmVisible && passwordConfirm ? 'text' : 'password'}
                autoCapitalize="none"
                enterKeyHint="next"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="new-password"
                readOnly={pending}
                value={passwordConfirm}
                aria-invalid={Boolean(confirmMessage)}
                aria-describedby={confirmMessage ? 'signup-password-confirm-error' : undefined}
                onChange={(event) => {
                  setPasswordConfirm(event.target.value);
                  if (!event.target.value) setConfirmVisible(false);
                  setFailure(previous => previous === 'loginIdUnavailable' ? previous : null);
                }}
                placeholder="비밀번호를 한 번 더 입력"
              />
                <button className="signup-password-toggle" type="button" aria-label="비밀번호 확인 표시" aria-controls="signup-password-confirm" aria-pressed={confirmVisible} disabled={pending || !passwordConfirm} onPointerDown={event => { if (event.isPrimary && event.button === 0 && event.currentTarget.parentElement?.closest('.login-password-entry, .signup-password-entry')?.contains(document.activeElement)) event.preventDefault(); }} onClick={event => { if (!event.currentTarget.parentElement?.contains(document.activeElement)) event.currentTarget.focus(); setConfirmVisible(value => !value); }}>
                  {confirmVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                </button>
              </div>
            </div>
            <div className="signup-feedback">
            {confirmMessage && (
              <p className="login-field-error" id="signup-password-confirm-error" role="alert">{confirmMessage}</p>
            )}
            </div>
          </div>

          </div>
          </section>

          <section className="signup-profile-fields" aria-labelledby="signup-profile-title">
            <h2 id="signup-profile-title" className="signup-section-title">사용자 정보</h2>
          <div className="signup-field-group auth-field">
            <label className="auth-field-label" htmlFor="signup-name">이름</label>
            <div className="form-field auth-input">
              <input id="signup-name" name="name" autoComplete="off" enterKeyHint="done" value={name} readOnly={pending}
                aria-invalid={Boolean(nameMessage)} aria-describedby={nameMessage ? 'signup-name-error' : undefined}
                onChange={event => { setName(event.target.value); setFailure(previous => previous === 'loginIdUnavailable' ? previous : null); }} placeholder="이름을 입력해 주세요" />
            </div>
            <div className="signup-feedback">
              {nameMessage && <p className="login-field-error" id="signup-name-error" role="alert">{nameMessage}</p>}
            </div>
          </div>

          </section>
          <div className="signup-actions auth-primary-actions">
            <div className="signup-disclosure" aria-label="회원가입 안내">
              <Info size={16} aria-hidden="true" />
              <div>
                <p>실제 금융 거래는 발생하지 않아요.</p>
                <p>아이디·비밀번호 찾기는 지원하지 않아요. 꼭 기억해 주세요.</p>
                {!liveAuth && <p>입력한 값은 저장하거나 전송하지 않아요.</p>}
              </div>
            </div>
            {failure && failure !== 'loginIdUnavailable' && (
              <p className="login-field-error signup-failure" role="alert">{FAILURE_MESSAGES[failure]}</p>
            )}
            <p className={pending ? "signup-pending" : "visually-hidden"} role="status" aria-label="회원가입 진행 상태">{pending ? "가입 중…" : ""}</p>
            <button className="button button--primary signup-submit" disabled={!canSubmit} type="submit">
              가입하기
            </button>
            <p className="signup-login-link">
              이미 계정이 있나요?
              <Link to={{ pathname: '/login', search: location.search }} state={LOGIN_RETURN_STATE} aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined} onClick={event => { if (pending) event.preventDefault(); }}>로그인</Link>
            </p>
          </div>
        </form>
      </section>
    </main>
  );
}
