import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../app/SessionContext';

export function LoginPage() {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { signIn } = useSession();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId.trim()) {
      setError('아이디를 입력해 주세요.');
      return;
    }
    if (!password) {
      setError('비밀번호를 입력해 주세요.');
      return;
    }
    signIn();
    navigate('/', { replace: true });
  }

  return (
    <main className="login-page">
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
              maxLength={10}
              name="username"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              placeholder="최대 10자리 입력(영문+숫자)"
            />
          </label>
          <label className="form-field">
            <span>비밀번호</span>
            <input
              autoComplete="current-password"
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="비밀번호 입력"
            />
          </label>
          <div className="login-help" aria-label="로그인 도움말">
            <button type="button">아이디 찾기</button>
            <span aria-hidden="true" />
            <button type="button">비밀번호 찾기</button>
          </div>
          <button className="button button--primary login-submit" type="submit">로그인</button>
        </form>
        <p className="demo-note">시연용 로그인입니다. 입력한 값은 저장하거나 전송하지 않습니다.</p>
      </section>
      {error && (
        <div className="login-alert-backdrop">
          <section aria-labelledby="login-error-title" aria-modal="true" className="login-alert" role="alertdialog">
            <h2 id="login-error-title">확인</h2>
            <p>{error}</p>
            <button className="button button--primary" onClick={() => setError('')} type="button">확인</button>
          </section>
        </div>
      )}
    </main>
  );
}
