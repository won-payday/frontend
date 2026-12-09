import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { exchangeJudgeInvite, judgeInviteFailure, restoreBrowserSession, type JudgeCredentialKind, type LoginData } from '../api/auth';
import { formatPcCode, isQrCredential, normalizePcCode } from './judgeInvite';
import './demo-mode.css';

type Attempt = { kind: JudgeCredentialKind; credential: string };
type Props = {
  invite: string | null;
  existing: 'judge' | 'other' | null;
  onDiscard: () => void;
  onComplete: (next: LoginData) => void;
  onSwitch: () => Promise<void>;
};

export function JudgeEntry({ invite, existing, onDiscard, onComplete, onSwitch }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [recovered, setRecovered] = useState<LoginData | null>(null);
  const inFlight = useRef(false);
  const autoStarted = useRef(false);
  const attempt = useRef<Attempt | null>(invite === null ? null : { kind: 'QR', credential: invite });

  const exchange = useCallback(async (input: Attempt) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setConflict(false);
    setRecovered(null);
    setCode('');
    attempt.current = input;
    onDiscard();
    const signal = new AbortController().signal;
    try {
      if (input.kind === 'QR' ? !isQrCredential(input.credential) : !normalizePcCode(input.credential)) {
        attempt.current = null;
        setMessage('초대 정보가 올바르지 않아요. 담당자에게 새 QR 또는 접속 코드를 요청해 주세요.');
        return;
      }
      const result = await exchangeJudgeInvite(input.kind, input.credential, signal);
      attempt.current = null;
      // 성공 응답만으로 쿠키 저장을 가정하지 않는다. 실제 인증 주체까지 대조한다.
      const session = await restoreBrowserSession(signal, true);
      if (session?.demoInvite !== true || session.user.id !== result.user.id) {
        setMessage('접속 상태를 확인하지 못했어요. 담당자에게 새 초대 정보를 요청해 주세요.');
        return;
      }
      onComplete({ ...result, demoInvite: true });
    } catch (error) {
      const failure = judgeInviteFailure(error);
      if (failure === 'conflict') {
        // 서버가 명시한 미교환 충돌만 보관하며 사용자가 확인한 경우에만 재교환한다.
        setConflict(true);
        setMessage('기존 로그인 정보가 남아 있어요. 계정 전환 여부를 확인해 주세요.');
        return;
      }
      attempt.current = null;
      if (failure === 'unavailable' || failure === 'unexpected') {
        // 응답 유실일 수 있다. 일회성 자격은 자동 재전송하지 않는다.
        try {
          const session = await restoreBrowserSession(new AbortController().signal, true);
          if (session?.demoInvite === true && session.tokenType === 'Cookie') {
            setRecovered(session);
            setMessage('인증 응답을 확인하지 못했지만 유효한 심사위원 세션이 있어요. 계속할 계정을 확인해 주세요.');
            return;
          }
          if (session) setConflict(true);
        } catch { /* 운영자 확인 안내 유지 */ }
        setMessage('접속 결과를 확인하지 못했어요. 자동으로 다시 인증하지 않습니다. 담당자에게 확인해 주세요.');
      } else if (failure === 'limited') {
        setMessage('접속 요청이 너무 많아요. 담당자에게 확인해 주세요.');
      } else {
        setMessage('초대 정보가 잘못되었거나 이미 사용되었어요. 담당자에게 새 QR 또는 접속 코드를 요청해 주세요.');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [onComplete, onDiscard]);

  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    if (existing || invite === null) return;
    // StrictMode effect 재실행에도 일회성 POST는 한 번만 요청한다.
    void Promise.resolve().then(() => exchange({ kind: 'QR', credential: invite }));
  }, [exchange, existing, invite]);

  async function switchAccount() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setRecovered(null);
    try {
      await onSwitch();
      setConflict(false);
    } catch {
      setMessage('기존 로그인을 종료하지 못했어요. 다시 시도하거나 담당자에게 확인해 주세요.');
      return;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    const next = attempt.current;
    if (next) await exchange(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (existing || conflict || busy) return;
    const normalized = normalizePcCode(code);
    if (normalized) void exchange({ kind: 'PC_CODE', credential: normalized });
  }

  return (
    <main className="demo-mode-panel judge-entry" aria-labelledby="judge-title">
      <div className="login-brand"><span className="woori-symbol" aria-hidden="true">W</span><span>우리WON뱅킹</span></div>
      <h1 id="judge-title">심사위원 전용 접속</h1>
      {busy || (invite !== null && !existing && !message && !conflict && !recovered) ? (
        <p role="status">접속 정보를 확인하고 있어요.</p>
      ) : existing || conflict ? (
        <>
          <p>기존 로그인 정보가 있어요. 새 초대로 접속하려면 기존 로그인을 종료해야 해요.</p>
          {existing === 'judge' && <button type="button" className="button button--secondary" onClick={() => { attempt.current = null; onDiscard(); }}>기존 심사위원 세션 계속하기</button>}
          <button type="button" className="button button--primary" onClick={() => void switchAccount()}>기존 로그인 종료 후 계속</button>
        </>
      ) : recovered ? (
        <button type="button" className="button button--primary" onClick={() => onComplete(recovered)}>확인된 심사위원 세션으로 계속</button>
      ) : (
        <form onSubmit={submit}>
          <p>개별 안내문에 있는 접속 코드를 입력해 주세요.</p>
          <label htmlFor="judge-code">접속 코드</label>
          <input id="judge-code" value={code} maxLength={128} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            placeholder="XXXX-XXXX-XXXX" onChange={event => setCode(formatPcCode(event.target.value))} />
          <button type="submit" className="button button--primary" disabled={!normalizePcCode(code)}>접속하기</button>
        </form>
      )}
      {message && <p role="alert">{message}</p>}
      {!busy && <p>접속이 어렵다면 발표 담당자에게 문의해 주세요.</p>}
    </main>
  );
}
