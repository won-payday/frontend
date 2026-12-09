import { useId, useRef, useState } from 'react';
import { Share, SquarePlus, Smartphone, Ellipsis, X, ArrowDownToLine } from 'lucide-react';
import type { IosInstallBrowser } from './iosInstall';

export function IosInstallGuide({ detected }: { detected: IosInstallBrowser }) {
  const [open, setOpen] = useState(false);
  const [fallbackBrowser, setFallbackBrowser] = useState<'safari' | 'chrome'>('safari');
  const browser = detected === 'other' ? fallbackBrowser : detected;
  const panelId = useId();
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const safari = browser === 'safari';

  return <div className="ios-install">
    <button ref={trigger} type="button" className="button button--primary ios-install-trigger"
      aria-expanded={open} aria-controls={panelId} aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}>
      <ArrowDownToLine size={19} aria-hidden="true" /> 앱 설치하기
    </button>
    <dialog ref={dialog} id={panelId} className="ios-sheet ios-install-panel" aria-labelledby={titleId}
      onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <div className="ios-sheet-handle" aria-hidden="true" />
      <header className="ios-install-heading">
        <div><p className="ios-install-kicker">{detected === 'other' ? 'iPhone · iPad' : `iPhone · iPad · ${safari ? 'Safari' : 'Chrome'}`}</p>
          <h2 id={titleId}>앱 설치 방법</h2></div>
        <button type="button" className="ios-sheet-close" aria-label="설치 안내 닫기" onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {detected === 'other' && <p className="ios-install-notice" role="note">Safari 또는 Chrome에서 다시 열어 주세요.</p>}
      {detected === 'other' && <div className="ios-install-options" role="group" aria-label="설치 안내 브라우저">
        <button type="button" aria-pressed={safari} onClick={() => setFallbackBrowser('safari')}>Safari</button>
        <button type="button" aria-pressed={!safari} onClick={() => setFallbackBrowser('chrome')}>Chrome</button>
      </div>}
      <ol className="ios-install-steps">
        <li><span className="ios-install-step-icon"><Share size={25} aria-hidden="true" /></span>
          <div><strong>공유 버튼 누르기</strong>
            {safari ? <div className="ios-install-detail">
              <p>iOS 26 간결한 탭: <Ellipsis size={16} className="ios-inline-icon" aria-hidden="true" /> → 공유</p>
              <p>iOS 18·상단/하단 탭: <Share size={15} className="ios-inline-icon" aria-hidden="true" /> 공유</p>
            </div> : <p>주소창 오른쪽의 공유 버튼</p>}</div></li>
        <li><span className="ios-install-step-icon"><SquarePlus size={25} aria-hidden="true" /></span>
          <div><strong>홈 화면에 추가</strong>
            {safari ? <p>안 보이면 ‘더 보기’를 누르세요.<br />그래도 없으면 ‘동작 편집’에서 추가하세요.</p> : <p>공유 메뉴에서 선택</p>}</div></li>
        <li><span className="ios-install-step-icon"><Smartphone size={25} aria-hidden="true" /></span>
          <div><strong>추가하고 앱에서 시작</strong><p>‘웹 앱으로 열기’가 있다면 활성화 후 추가<br />홈 화면에서 페이데이 실행</p></div></li>
      </ol>
      {!safari && <p className="ios-install-notice" role="note">메뉴가 없거나 브라우저로 열리면 Safari에서 설치해 주세요.</p>}
      <button type="button" className="button button--primary ios-install-done" onClick={() => dialog.current?.close()}>확인했어요</button>
    </dialog>
  </div>;
}
