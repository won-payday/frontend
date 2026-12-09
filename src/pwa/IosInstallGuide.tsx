import { useId, useRef, useState } from 'react';
import { Share, SquarePlus, Smartphone, Check } from 'lucide-react';
import type { IosInstallBrowser } from './iosInstall';

export function IosInstallGuide({ detected }: { detected: IosInstallBrowser }) {
  const [open, setOpen] = useState(false);
  const [fallbackBrowser, setFallbackBrowser] = useState<'safari' | 'chrome'>('safari');
  const browser = detected === 'other' ? fallbackBrowser : detected;
  const panelId = useId();
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const safari = browser === 'safari';

  return <div className="ios-install">
    <button ref={trigger} type="button" className="button button--primary ios-install-trigger"
      aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      <Smartphone size={20} aria-hidden="true" /> 앱 설치하기
    </button>
    <section id={panelId} hidden={!open} className="ios-install-panel" aria-labelledby={titleId}>
      <header className="ios-install-heading">
        <span className="ios-install-app-icon"><img src="/brand/apple-touch-icon.png" alt="" width={48} height={48} /></span>
        <div><h2 id={titleId}>홈 화면에 페이데이 추가하기</h2><p>{detected === 'other' ? 'iPhone · iPad 설치 안내' : `iPhone · iPad · ${safari ? 'Safari' : 'Chrome'}`}</p></div>
      </header>
      {detected === 'other' && <p className="ios-install-notice" role="note">
        다른 앱 안에서 열렸거나 브라우저를 확인하기 어려워요. Safari 또는 Chrome에서 이 페이지를 다시 열어 주세요.
      </p>}
      {detected === 'other' && <div className="ios-install-options" role="group" aria-label="설치 안내 브라우저">
        <button type="button" aria-pressed={safari} onClick={() => setFallbackBrowser('safari')}>Safari</button>
        <button type="button" aria-pressed={!safari} onClick={() => setFallbackBrowser('chrome')}>Chrome</button>
      </div>}
      <ol className="ios-install-steps">
        <li><span className="ios-install-step-icon"><Share size={22} aria-hidden="true" /></span>
          <div><strong>1. 공유 메뉴 열기</strong>
            <p>{safari ? 'Safari의 공유 버튼을 눌러 주세요. 버튼이 보이지 않으면 페이지 메뉴에서 공유를 선택해 주세요.' : 'Chrome 주소 표시줄 오른쪽의 공유 버튼을 눌러 주세요.'}</p></div></li>
        <li><span className="ios-install-step-icon"><SquarePlus size={22} aria-hidden="true" /></span>
          <div><strong>2. 홈 화면에 추가</strong><p>공유 메뉴에서 ‘홈 화면에 추가’를 선택해 주세요.</p>
            {safari && <p>항목이 없다면 목록 아래의 ‘동작 편집’에서 찾아 추가해 주세요.</p>}</div></li>
        <li><span className="ios-install-step-icon"><Check size={22} aria-hidden="true" /></span>
          <div><strong>3. 추가하고 앱 열기</strong><p>‘웹 앱으로 열기’ 옵션이 보이면 켠 뒤 ‘추가’를 누르고, 홈 화면의 페이데이 아이콘을 열어 주세요.</p></div></li>
      </ol>
      {!safari && <p className="ios-install-notice" role="note">Chrome에서 홈 화면 추가 메뉴가 없거나 설치 후 일반 브라우저로 열린다면 Safari에서 같은 주소로 다시 설치해 주세요.</p>}
      <button type="button" className="button ios-install-done" onClick={() => { setOpen(false); trigger.current?.focus(); }}>확인했어요</button>
    </section>
  </div>;
}
