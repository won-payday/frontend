import { PaydayLogo } from '../../components/brand/PaydayLogo';
import { useNavigate } from 'react-router-dom';
import doojiArt from '../../assets/characters/dooji.svg';
import puddingArt from '../../assets/characters/pudding.svg';
import wibeeArt from '../../assets/characters/wibee.svg';
import '../../styles/payday-intro.css';

// 캐릭터 앞에 놓는 금융 소품: 푸딩=돼지 저금통, 위비=돈주머니, 두지=새싹 화분
function PiggyBank() {
  return (
    <svg viewBox="0 0 64 52" aria-hidden="true">
      <ellipse cx="32" cy="50" rx="20" ry="2.2" fill="rgb(0 0 0 / 8%)" />
      <rect x="18" y="38" width="8" height="11" rx="3.5" fill="#EE7FA6" />
      <rect x="40" y="38" width="8" height="11" rx="3.5" fill="#EE7FA6" />
      <path d="M13 16 9 6l11 4zM44 12l9-6 1 12z" fill="#EE7FA6" />
      <ellipse cx="32" cy="29" rx="26" ry="19" fill="#F9A8C6" />
      <ellipse cx="55" cy="30" rx="6" ry="7.5" fill="#F58DB4" />
      <circle cx="53.5" cy="28.5" r="1.3" fill="#B84B77" />
      <circle cx="53.5" cy="33.5" r="1.3" fill="#B84B77" />
      <circle cx="45" cy="22" r="2" fill="#7A3552" />
      <rect x="24" y="12.5" width="15" height="3.4" rx="1.7" fill="#C95A86" />
      <path d="M7 28c-5 0-6-6-3-9" stroke="#F58DB4" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="31.5" cy="6" r="5" fill="#F6CD52" stroke="#E2A92B" strokeWidth="1.6" />
    </svg>
  );
}

function MoneyBag() {
  return (
    <svg viewBox="0 0 48 52" aria-hidden="true">
      <ellipse cx="24" cy="50" rx="16" ry="2" fill="rgb(0 0 0 / 8%)" />
      <path d="M17 12c1-5 3.5-8 7-8s6 3 7 8z" fill="#E8B13A" />
      <path d="M17 12h14l-2 6H19z" fill="#D49B25" />
      <path d="M19 17C6 24 3 34 5 41c2 7 10 9 19 9s17-2 19-9c2-7-1-17-14-24z" fill="#F6C447" />
      <path d="M13 27c3-4 7-6 11-6" stroke="#FFE595" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M17 17h14" stroke="#B9801A" strokeWidth="3" strokeLinecap="round" />
      <text x="24" y="43" textAnchor="middle" fontSize="16" fontWeight="800" fill="#B9801A" fontFamily="sans-serif">₩</text>
    </svg>
  );
}

function SproutPot() {
  return (
    <svg viewBox="0 0 48 56" aria-hidden="true">
      <ellipse cx="24" cy="54" rx="15" ry="2" fill="rgb(0 0 0 / 8%)" />
      <path d="M24 30V16" stroke="#4FA860" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 20C14 20 9 14 8 6c9-1 16 3 16 14z" fill="#6CC47A" />
      <path d="M24 16c0-8 5-13 14-13 1 9-4 14-14 13z" fill="#4FA860" />
      <path d="M8 32h32l-3.5 20a3 3 0 0 1-3 2.5h-19a3 3 0 0 1-3-2.5z" fill="#E08A5E" />
      <rect x="5" y="28" width="38" height="7" rx="3.5" fill="#F0A47C" />
      <path d="M9 31.5h30" stroke="#F8C4A4" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const crew = [
  { key: 'pudding', art: puddingArt, Prop: PiggyBank },
  { key: 'wibee', art: wibeeArt, Prop: MoneyBag },
  { key: 'dooji', art: doojiArt, Prop: SproutPot },
] as const;

export function PaydayIntroPage() {
  const navigate = useNavigate();

  return (
    <div className="payday-scope brand-intro">
      <div className="brand-copy">
        <PaydayLogo className="brand-intro-logo" decorative />
        <h1>
          <span className="bi-in"><em>월급날</em>이</span>
          <br />
          <span className="bi-in bi-l2">기다려지는 이유</span>
        </h1>
        <p className="bi-in">세 친구와 함께 시작하는<br />나만의 월급 관리</p>
      </div>
      <div className="brand-stage" role="img" aria-label="푸딩, 위비, 두지 세 친구">
        {['a', 'b', 'c', 'd'].map((n) => <span key={n} className={`bi-star ${n}`} />)}
        {['a', 'b'].map((n) => <span key={n} className={`bi-coin ${n}`} />)}
        <span className="brand-glow" />
        <div className="brand-crew">
          {crew.map(({ key, art, Prop }) => (
            <span key={key} className={`brand-char is-${key}`}>
              <span className="brand-bob">
                <img src={art} alt="" />
                <span className="brand-prop"><Prop /></span>
              </span>
            </span>
          ))}
        </div>
      </div>
      <div className="payday-cta">
        <button className="button button--primary pd-primary" onClick={() => navigate('/payday/tour')} type="button">페이데이 만나보기</button>
      </div>
    </div>
  );
}
