import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronLeft } from 'lucide-react';
import { isAxiosError } from 'axios';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { logoutBrowserSession, restoreBrowserSession, signup, signupFailure, type SignupFailure, type SignupInput } from '../../api/auth';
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
  if (passwordByteLength(value) > PASSWORD_MAX_BYTES) return '비밀번호가 너무 길어요. 영문 기준 72자까지 입력할 수 있어요.';
  return null;
}

const FAILURE_MESSAGES: Record<Exclude<SignupFailure, 'loginIdUnavailable'>, string> = {
  invalid: '입력한 내용을 다시 확인해 주세요.',
  limitReached: '지금은 체험 가입 인원이 모두 찼어요.',
  rateLimited: '요청이 많아 잠시 가입할 수 없어요. 잠시 후 다시 시도해 주세요.',
  disabled: '회원가입을 준비하고 있어요. 잠시 후 다시 이용해 주세요.',
  unavailable: '가입 결과를 확인하지 못했어요. 같은 아이디로 로그인해 보시고, 안 되면 잠시 후 다시 시도해 주세요.',
  server: '일시적인 오류가 생겼어요. 잠시 후 다시 시도해 주세요.',
  unexpected: '회원가입 요청을 처리하지 못했어요. 다시 시도해 주세요.',
};

export function SignupPage({ student = false }: { student?: boolean } = {}) {
  const [loginId, setLoginId] = useState(student ? 'STU' : '');
  const [loginIdRevision, setLoginIdRevision] = useState(0);
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [name, setName] = useState('');
  const [checkedId, setCheckedId] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState('');
  const checkRef = useRef<AbortController | null>(null);
  const [failure, setFailure] = useState<SignupFailure | null>(null);
  const [pending, setPending] = useState(false);
  const [studentRecovery, setStudentRecovery] = useState<'required' | 'clearing' | 'failed' | 'cleared' | null>(null);
  const recoveryRef = useRef<AbortController | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const loginIdRef = useRef<HTMLInputElement>(null);
  const loginIdSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const { isAuthenticated, liveAuth, signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  const passwordMessage = passwordError(password);
  const confirmMessage = passwordConfirm && passwordConfirm !== password ? '비밀번호가 일치하지 않아요.' : null;
  const loginIdUnavailable = failure === 'loginIdUnavailable';
  const normalizedName = name.trim();
  const nameMessage = !name ? null
    : !normalizedName ? '이름을 입력해 주세요.'
    : normalizedName.length > NAME_MAX_LENGTH ? '이름은 100자까지 입력할 수 있어요.'
    : hasNameControlCharacter(name) ? '이름에 입력할 수 없는 문자가 있어요.'
    : /\s/u.test(normalizedName) ? '이름은 공백 없이 입력해 주세요.'
    : null;
  const validId = isValidLoginId(loginId) && (!student || /^STU[A-Z0-9]{1,7}$/.test(loginId));
  const needsRecovery = studentRecovery !== null && studentRecovery !== 'cleared';
  const canSubmit =
    !needsRecovery && validId && (!student || liveAuth === true) &&
    (!liveAuth || checkedId === loginId) &&
    !checking && isValidNickname(name) &&
    isValidSignupPassword(password) &&
    passwordConfirm === password &&
    !pending;

  useEffect(() => () => { requestRef.current?.abort(); checkRef.current?.abort(); recoveryRef.current?.abort(); }, []);

  // 아이디를 정제한 뒤에도 입력 중이던 커서 위치를 유지한다.
  useLayoutEffect(() => {
    const input = loginIdRef.current;
    const selection = loginIdSelectionRef.current;
    if (!input || !selection) return;
    input.setSelectionRange(selection.start, selection.end);
    loginIdSelectionRef.current = null;
  }, [loginIdRevision]);

  if (isAuthenticated) {
    if (!student) return <Navigate to="/" replace />;
    return <main className="login-page signup-page">
      <section className="login-content signup-content" aria-labelledby="student-session-title">
        <h1 id="student-session-title">이미 로그인되어 있어요</h1>
        <p>다른 계정으로 자동 전환하지 않아요. 기존 계정을 확인하고 필요하면 로그아웃 후 학생용 QR을 다시 열어 주세요.</p>
        <Link className="button button--primary" to="/">기존 계정 확인</Link>
      </section>
    </main>;
  }
  if (student && !liveAuth) return <main className="login-page signup-page">
    <section className="login-content signup-content" aria-labelledby="student-unavailable-title">
      <h1 id="student-unavailable-title">학생 체험 준비 중</h1>
      <p>학생 체험은 서버에서 독립 계정을 만드는 방식이에요. 로컬 예시 계정으로 대체하지 않아요.</p>
    </section>
  </main>;

  async function handleCheck() {
    if (!validId || (student && !liveAuth) || needsRecovery || recoveryRef.current || pending || checkRef.current) return;
    setStudentRecovery(null);
    const request = new AbortController();
    checkRef.current = request;
    setChecking(true);
    setCheckedId('');
    setCheckMessage('');
    setFailure(null);
    try {
      const available = liveAuth
        ? await checkSignupLoginId(loginId, request.signal, student)
        : !isReservedSignupLoginId(loginId);
      if (!request.signal.aborted) {
        if (available) { setCheckedId(loginId); setCheckMessage('사용할 수 있는 아이디예요.'); }
        else setFailure('loginIdUnavailable');
      }
    } catch (error) {
      if (!request.signal.aborted) {
        const status = isAxiosError(error) ? error.response?.status : undefined;
        if (student && status === 403) {
          setStudentRecovery('required');
          return;
        }
        setCheckMessage(status === 503
          ? '지금은 회원가입을 이용할 수 없어요. 잠시 후 중복 확인을 다시 해 주세요.'
          : status === 429
            ? '중복 확인 요청이 많아요. 잠시 후 다시 확인해 주세요.'
            : status === 400
              ? '아이디는 영문 대문자와 숫자 1~10자로 입력해 주세요.'
              : status === 403
                ? '이 접속 경로에서는 중복 확인을 할 수 없어요. 회원가입 화면을 다시 열어 주세요.'
                : status === undefined
                  ? '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
                  : '아이디를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.');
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
    if (!canSubmit || requestRef.current || recoveryRef.current) return;

    const request = new AbortController();
    requestRef.current = request;
    setFailure(null);
    setPending(true);
    // 비밀번호 확인 값은 화면에서만 비교하고 보내지 않는다.
    const input: SignupInput = { loginId, password, name: normalizedName };
    try {
      if (liveAuth) {
        const session = await signup(input, request.signal, student);
        if (!request.signal.aborted) {
          signIn(session);
          if (student) navigate('/', { replace: true });
        }
      } else {
        // 시연 모드: 가짜 토큰을 API 세션에 넣지 않고 시연 로그인과 같은 방식으로 들어간다.
        await mockSignup(input, request.signal, readSignupScenario(location.search));
        if (!request.signal.aborted) signIn();
      }
    } catch (error) {
      if (!request.signal.aborted) {
        if (student && isAxiosError(error) && error.response?.status === 403) {
          setCheckedId('');
          setCheckMessage('');
          setStudentRecovery('required');
          return;
        }
        const reason = signupFailure(error);
        if (reason === 'loginIdUnavailable') { setCheckedId(''); setCheckMessage(''); }
        setFailure(reason);
      }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  }

  async function handleStudentRecovery() {
    if (!student || !liveAuth || isAuthenticated || !needsRecovery || recoveryRef.current || pending || checking) return;
    const request = new AbortController();
    recoveryRef.current = request;
    setStudentRecovery('clearing');
    setCheckedId('');
    setCheckMessage('');
    setFailure(null);
    try {
      // 다른 탭에서 유효한 로그인이 생겼으면 쿠키를 삭제하지 않고 그 세션만 복원한다.
      const existing = await restoreBrowserSession(request.signal);
      if (request.signal.aborted) return;
      if (existing) {
        setStudentRecovery(null);
        signIn(existing);
        return;
      }
      // 서버가 무효화한 HttpOnly 쿠키는 명시적인 사용자 요청으로만 정리한다.
      await logoutBrowserSession();
      if (!request.signal.aborted) setStudentRecovery('cleared');
    } catch {
      if (!request.signal.aborted) setStudentRecovery('failed');
    } finally {
      if (recoveryRef.current === request) recoveryRef.current = null;
    }
  }

  function handleBack() {
    recoveryRef.current?.abort();
    requestRef.current?.abort();
    checkRef.current?.abort();
    navigate({ pathname: '/login', search: location.search }, { state: LOGIN_RETURN_STATE });
  }

  return (
    <main className="login-page signup-page">
      <button className="login-back" aria-label="뒤로가기" type="button" onClick={handleBack}>
        <ChevronLeft aria-hidden="true" size={28} strokeWidth={2.2} />
      </button>
      <section className="login-content signup-content" aria-labelledby="signup-title">
        <h1 id="signup-title">{student ? '학생 체험 회원가입' : '회원가입'}</h1>
        <ul className="signup-notice" aria-label="회원가입 안내">
          <li>{student ? '학생마다 P01 금융 데이터가 별도로 준비돼요. 실제 금융 거래는 없어요.' : '가입하면 체험용 모의 금융 데이터가 자동으로 준비돼요.'}</li>
          <li>실제 계좌나 이메일·전화번호 같은 개인정보는 입력하지 않아요.{student && ' 실명 대신 체험용 별칭을 사용해 주세요.'}</li>
          <li>아이디·비밀번호 찾기 기능이 없으니 꼭 기억해 주세요.</li>
        </ul>
        <form className="login-form signup-form" onSubmit={handleSubmit} noValidate>
          <div className="signup-field-group">
            <div className="signup-id-row">
              <label className="form-field">
                <span>아이디</span>
                <input
              ref={loginIdRef}
              name="username"
              autoComplete="username"
              autoCapitalize="characters"
              readOnly={pending}
              value={loginId}
              aria-invalid={loginIdUnavailable}
              aria-describedby={loginIdUnavailable ? LOGIN_ID_UNAVAILABLE_ERROR_ID : checkMessage ? LOGIN_ID_CHECK_MESSAGE_ID : undefined}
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
              placeholder={student ? 'STU + 영문 대문자·숫자 1~7자' : '영문 대문자·숫자 1~10자'}
            />
              </label>
              <button className={`button signup-id-check${checkedId === loginId && loginId ? ' is-checked' : ''}`} type="button" aria-label="아이디 중복 확인" disabled={!validId || checking || pending || needsRecovery} onClick={() => void handleCheck()}>
                {checking ? '확인 중…' : '중복 확인'}
              </button>
            </div>
            <div className="signup-feedback">
              {student && !studentRecovery && !checking && !checkMessage && !loginIdUnavailable && <p className="signup-field-message signup-hint">STU로 시작하는 아이디를 정하고 중복 확인을 해 주세요.</p>}
              {checkMessage && <p id={LOGIN_ID_CHECK_MESSAGE_ID} className={`signup-field-message ${checkedId === loginId ? 'signup-field-message--success' : 'signup-field-message--error'}`} role={checkedId === loginId ? 'status' : 'alert'}>{checkMessage}</p>}
              {loginIdUnavailable && (
                <p className="signup-field-message signup-field-message--error" id={LOGIN_ID_UNAVAILABLE_ERROR_ID} role="alert">
                  이미 사용 중이거나 예약된 아이디예요. 다른 아이디를 입력해 주세요.
                </p>
              )}
            </div>
          </div>

          <div className="signup-field-group">
            <div className="form-field">
              <label htmlFor="signup-password">비밀번호</label>
              <input
                id="signup-password"
                name="new-password"
                type="password"
                autoComplete="new-password"
                readOnly={pending}
                value={password}
                aria-invalid={Boolean(passwordMessage)}
                aria-describedby={passwordMessage ? 'signup-password-error' : undefined}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFailure(previous => previous === 'loginIdUnavailable' ? previous : null);
                }}
                placeholder="8자 이상"
              />
            </div>
            <div className="signup-feedback">
            {passwordMessage && (
              <p className="login-field-error" id="signup-password-error" role="alert">{passwordMessage}</p>
            )}
            </div>
          </div>

          <div className="signup-field-group">
            <div className="form-field">
              <label htmlFor="signup-password-confirm">비밀번호 확인</label>
              <input
                id="signup-password-confirm"
                type="password"
                autoComplete="new-password"
                readOnly={pending}
                value={passwordConfirm}
                aria-invalid={Boolean(confirmMessage)}
                aria-describedby={confirmMessage ? 'signup-password-confirm-error' : undefined}
                onChange={(event) => {
                  setPasswordConfirm(event.target.value);
                  setFailure(previous => previous === 'loginIdUnavailable' ? previous : null);
                }}
                placeholder="비밀번호를 한 번 더 입력"
              />
            </div>
            <div className="signup-feedback">
            {confirmMessage && (
              <p className="login-field-error" id="signup-password-confirm-error" role="alert">{confirmMessage}</p>
            )}
            </div>
          </div>

          <div className="signup-field-group">
            <div className="form-field">
              <label htmlFor="signup-name">이름</label>
              <input id="signup-name" name="name" autoComplete="off" value={name} readOnly={pending}
                aria-invalid={Boolean(nameMessage)} aria-describedby={nameMessage ? 'signup-name-error' : undefined}
                onChange={event => { setName(event.target.value); setFailure(previous => previous === 'loginIdUnavailable' ? previous : null); }} placeholder="이름을 입력해 주세요" />
            </div>
            <div className="signup-feedback">
              {nameMessage && <p className="login-field-error" id="signup-name-error" role="alert">{nameMessage}</p>}
            </div>
          </div>

          <div className="signup-actions">
            {needsRecovery && (
              <>
                {studentRecovery === 'clearing' ? (
                  <p className="signup-pending" role="status">이전 로그인 정보를 확인하고 있어요…</p>
                ) : (
                  <p className="login-field-error signup-failure" role="alert">
                    {studentRecovery === 'failed'
                      ? '이전 로그인 정보를 정리하지 못했어요. 다시 시도해 주세요.'
                      : '학생 가입이 허용되지 않았어요. 이전 로그인 정보가 남아 있을 수 있어요. 정리 후 다시 시도하고, 계속 안 되면 진행자에게 알려 주세요.'}
                  </p>
                )}
                <button className="button signup-id-check" type="button" disabled={studentRecovery === 'clearing'} onClick={() => void handleStudentRecovery()}>
                  이전 로그인 정보 정리 후 다시 시도
                </button>
              </>
            )}
            {studentRecovery === 'cleared' && <p className="signup-pending" role="status">이전 로그인 정보를 정리했어요. 아이디 중복 확인을 다시 해 주세요.</p>}
            {failure && failure !== 'loginIdUnavailable' && (
              <p className="login-field-error signup-failure" role="alert">{FAILURE_MESSAGES[failure]}</p>
            )}
            {pending && <p className="signup-pending" role="status">가입 중…</p>}
            <button className="button button--primary signup-submit" disabled={!canSubmit} type="submit">
              가입하기
            </button>
            <p className="signup-login-link">
              이미 계정이 있나요?
              <Link to={{ pathname: '/login', search: location.search }} state={LOGIN_RETURN_STATE}>로그인</Link>
            </p>
          </div>
        </form>
        {!liveAuth && <p className="demo-note">시연용 회원가입입니다. 입력한 값은 저장하거나 전송하지 않습니다.</p>}
      </section>
    </main>
  );
}
