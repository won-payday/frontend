import { PaydayLogo } from '../components/brand/PaydayLogo';
import { useEffect, useId, useRef, useState } from 'react';
import { enterJudge, enterStudent, type LoginData } from '../api/auth';
import { getIosInstallBrowser } from '../pwa/iosInstall';
import { IosInstallGuide } from '../pwa/IosInstallGuide';
import './demo-mode.css';

type InstallEvent = Event & { prompt: () => Promise<void> };
type Props = { audience?: 'judge' | 'student'; manual: boolean; existing: boolean; onComplete: (next: LoginData) => void; onSwitch: () => Promise<void> };

export function JudgeEntry({ audience = 'judge', manual, existing, onComplete, onSwitch }: Props) {
  const [started, setStarted] = useState(() => !manual && (window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true));
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [ios] = useState(() => getIosInstallBrowser(navigator));
  const [confirmBrowser, setConfirmBrowser] = useState(false);
  const browserConfirmId = useId();
  const browserTrigger = useRef<HTMLButtonElement>(null);
  const browserDialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const running = useRef(false);
  useEffect(() => {
    // iOS에서는 네이티브 설치 프롬프트 대신 브라우저별 가이드를 사용한다.
    if (ios) return;
    function capture(event: Event) {
      event.preventDefault();
      setInstall(event as InstallEvent);
    }
    window.addEventListener('beforeinstallprompt', capture);
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, [ios]);
  useEffect(() => {
    if (!started || existing || running.current) return;
    running.current = true;
    void Promise.resolve().then(async () => {
      setBusy(true);
      setMessage('');
      try { onComplete(await (audience === 'student' ? enterStudent : enterJudge)(new AbortController().signal)); }
      catch { setMessage('체험 계정에 접속하지 못했어요. 다시 시도하거나 발표 담당자에게 문의해 주세요.'); }
      finally { setBusy(false); }
    });
  }, [started, existing, attempt, onComplete, audience]);
  const iosEntry = Boolean(ios && !manual && !existing && !started);
  return <main className={'demo-mode-panel judge-entry' + (iosEntry ? ' judge-entry--ios' : '')} aria-labelledby="judge-title">
    <PaydayLogo className="payday-brand-entry" />
    {iosEntry && <div className="ios-entry-hero" aria-hidden="true">
      <span className="ios-entry-app"><img src="/brand/apple-touch-icon.png" alt="" width={88} height={88} /></span>
      <span className="ios-entry-plus">+</span>
    </div>}
    <h1 id="judge-title">{audience === 'student' ? '학생 전용 접속' : '심사위원 전용 접속'}</h1>
    {existing ? <>
      <p>기존 로그인 정보가 있어요. 체험 계정으로 전환하려면 기존 로그인을 종료해 주세요.</p>
      <button type="button" className="button button--primary" disabled={busy} onClick={() => {
        setBusy(true);
        void onSwitch().then(() => setStarted(true)).catch(() => setMessage('기존 로그인을 종료하지 못했어요.')).finally(() => setBusy(false));
      }}>기존 로그인 종료 후 계속</button>
    </> : started ? <>
      <p role="status">{busy || !message ? (audience === 'student' ? '체험 계정을 준비하고 있어요. 동시 접속이 많으면 자동으로 다시 시도해요.' : '체험 계정을 준비하고 있어요.') : '접속을 확인해 주세요.'}</p>
      {message && <button type="button" className="button button--primary" disabled={busy} onClick={() => {
        running.current = false;
        setAttempt(value => value + 1);
      }}>다시 시도</button>}
    </> : <>
      {iosEntry ? <p className="ios-entry-copy">홈 화면에 앱을 추가하고<br />앱에서 체험을 시작해 주세요.</p>
        : <p>별도 회원가입 없이 페이데이를 체험할 수 있어요.</p>}
      {!manual && (ios ? <IosInstallGuide detected={ios} /> : install ? <button type="button" className="button button--primary" onClick={() => {
        void install.prompt().catch(() => setMessage('브라우저 메뉴에서 홈 화면에 추가해 주세요.'));
        setInstall(null);
      }}>앱 설치하기</button> : <p>앱으로 체험하려면 Safari 공유 메뉴 또는 Chrome 메뉴에서 홈 화면에 추가를 선택해 주세요.</p>)}
      {ios && !manual ? <>
        <button ref={browserTrigger} type="button" className="button ios-install-browser" aria-expanded={confirmBrowser}
          aria-controls={browserConfirmId} aria-haspopup="dialog" onClick={() => {
            browserDialog.current?.showModal();
            setConfirmBrowser(true);
          }}>브라우저에서 계속하기</button>
        <dialog ref={browserDialog} id={browserConfirmId} className="ios-sheet ios-browser-confirm"
          aria-label="브라우저 체험 확인" onClose={() => { setConfirmBrowser(false); browserTrigger.current?.focus(); }}>
          <div className="ios-sheet-handle" aria-hidden="true" />
          <h2>설치 없이 시작할까요?</h2>
          <p>나중에 앱을 열면 계정이 달라져<br />체험 기록이 이어지지 않을 수 있어요.</p>
          <div className="ios-browser-confirm-actions">
            <button type="button" className="button ios-install-done" onClick={() => browserDialog.current?.close()}>취소</button>
            <button type="button" className="button button--primary" onClick={() => { browserDialog.current?.close(); setStarted(true); }}>설치하지 않고 시작하기</button>
          </div>
        </dialog>
      </> : <button type="button" className="button button--primary" onClick={() => setStarted(true)}>{manual ? '다시 접속하기' : '브라우저에서 계속하기'}</button>}
    </>}
    {message && <p role="alert">{message}</p>}
  </main>;
}
