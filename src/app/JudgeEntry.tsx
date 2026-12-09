import { useEffect, useRef, useState } from 'react';
import { enterJudge, restoreBrowserSession, type LoginData } from '../api/auth';
import './demo-mode.css';

type InstallEvent = Event & { prompt: () => Promise<void> };
type Props = {
  manual?: boolean;
  existing: 'judge' | 'other' | null;
  onDiscard: () => void;
  onComplete: (next: LoginData) => void;
  onSwitch: () => Promise<void>;
};

export function JudgeEntry({ manual = false, existing, onDiscard, onComplete, onSwitch }: Props) {
  const [standalone] = useState(() => window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [started, setStarted] = useState(standalone && !manual);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const running = useRef(false);
  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault();
      setInstall(event as InstallEvent);
    }
    window.addEventListener('beforeinstallprompt', capture);
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, []);
  useEffect(() => {
    if (!started || existing || running.current) return;
    running.current = true;
    void Promise.resolve().then(async () => {
      setBusy(true);
      setMessage('');
      try {
        const result = await enterJudge(new AbortController().signal);
        const confirmed = await restoreBrowserSession(new AbortController().signal, true);
        if (!confirmed?.demoInvite || confirmed.user.id !== result.user.id) throw new Error('Invalid session');
        onComplete({ ...result, demoInvite: true });
      } catch {
        setMessage('접속을 완료하지 못했어요. 다시 시도해 주세요.');
      } finally {
        setBusy(false);
      }
    });
  }, [started, existing, attempt, onComplete]);
  return <main className="demo-mode-panel judge-entry" aria-labelledby="judge-title">
    <div className="login-brand"><span className="woori-symbol" aria-hidden="true">W</span><span>우리WON뱅킹</span></div>
    <h1 id="judge-title">페이데이 체험</h1>
    {existing === 'judge' ? <button type="button" className="button button--primary" onClick={onDiscard}>계속하기</button>
      : existing === 'other' ? <button type="button" className="button button--primary" disabled={busy} onClick={() => {
        setBusy(true);
        void onSwitch().then(() => setStarted(true)).catch(() => setMessage('기존 로그인을 종료하지 못했어요.')).finally(() => setBusy(false));
      }}>기존 로그인 종료 후 계속</button>
      : started ? <><p role="status">{busy ? '체험 계정을 준비하고 있어요.' : '접속 정보를 확인하고 있어요.'}</p>
        {message && <button type="button" className="button button--primary" disabled={busy} onClick={() => { running.current = false; setAttempt(value => value + 1); }}>다시 시도</button>}</>
      : manual ? <button type="button" className="button button--primary" onClick={() => setStarted(true)}>다시 접속하기</button>
      : <><p>홈 화면에 앱을 추가하고 실행해 주세요.</p>
        {install ? <button type="button" className="button button--primary" onClick={() => { void install.prompt().catch(() => setMessage('브라우저 메뉴에서 홈 화면에 추가해 주세요.')); setInstall(null); }}>앱 설치하기</button>
          : <p>브라우저 공유 또는 메뉴에서 ‘홈 화면에 추가’를 선택해 주세요.</p>}
        <button type="button" className="button button--secondary" onClick={() => setStarted(true)}>브라우저에서 계속하기</button></>}
    {message && <p role="alert">{message}</p>}
  </main>;
}
