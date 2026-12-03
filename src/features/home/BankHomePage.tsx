import { useEffect, useState, type ReactNode } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Eye,
  EyeOff,
  Gift,
  Landmark,
  Pause,
  Play,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Wallet,
  X,
} from 'lucide-react';

// Add images under public/images/home and set their public URLs here.
const homeImageSources = {
  winterHero: '',
  retirementEvent: '',
  winterEvent: '',
  mobileService: '',
  walletService: '',
};

const homeEvents = [
  {
    label: '이번 주 추천',
    title: '생활에 더해지는 금융 혜택',
    description: '지금 확인할 수 있는 혜택과 소식을 만나보세요.',
    image: homeImageSources.retirementEvent,
    fallback: <Gift size={42} strokeWidth={1.5} />,
  },
  {
    label: '이벤트',
    title: '새로운 이벤트 소식',
    description: '나에게 맞는 다양한 이벤트를 확인해 보세요.',
    image: homeImageSources.winterEvent,
    fallback: <Building2 size={42} strokeWidth={1.5} />,
  },
];

const recommendedServices = [
  {
    title: '우리WON모바일',
    description: '생활에 필요한 서비스를 편리하게',
    links: ['환전주머니', '퇴직연금 한눈에'],
    image: homeImageSources.mobileService,
    fallback: <Smartphone size={40} strokeWidth={1.6} />,
  },
  {
    title: '맞춤 금융 서비스',
    description: '나에게 필요한 금융 정보를 확인해요',
    links: ['자산 관리', '금융 혜택'],
    image: homeImageSources.walletService,
    fallback: <Wallet size={40} strokeWidth={1.6} />,
  },
];

function HomeImageSlot({
  src,
  alt,
  className,
  fallback,
}: {
  src: string;
  alt: string;
  className: string;
  fallback: ReactNode;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className={`home-image-slot ${className}${!src || imageFailed ? ' home-image-slot--placeholder' : ''}`}>
      {src && !imageFailed ? (
        <img src={src} alt={alt} onError={() => setImageFailed(true)} />
      ) : (
        <div className="home-image-fallback" role="img" aria-label={`${alt} 이미지 위치`}>
          {fallback}
        </div>
      )}
    </div>
  );
}

export function BankHomePage() {
  const [showNotice, setShowNotice] = useState(true);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [activeEvent, setActiveEvent] = useState(0);
  const [eventPaused, setEventPaused] = useState(false);
  const [notice, setNotice] = useState('');
  const event = homeEvents[activeEvent];

  useEffect(() => {
    if (eventPaused) return undefined;
    const timer = window.setInterval(() => {
      setActiveEvent((current) => (current + 1) % homeEvents.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [eventPaused]);

  const moveEvent = (direction: number) => {
    setActiveEvent((current) => (current + direction + homeEvents.length) % homeEvents.length);
  };

  const showFeatureNotice = (feature: string) => {
    setNotice(`${feature} 기능은 이 화면에서 제공하지 않아요.`);
    window.setTimeout(() => setNotice(''), 2200);
  };

  return (
    <div className="bank-home-page">
      <div className="home-campaign-area">
        {showNotice && (
          <div className="home-event-notice">
            <span className="home-event-notice-icon"><Gift size={19} strokeWidth={1.8} /></span>
            <p>겨울 이벤트와 새로운 혜택을 확인해 보세요.</p>
            <button type="button" aria-label="이벤트 안내 닫기" onClick={() => setShowNotice(false)}>
              <X size={18} />
            </button>
          </div>
        )}
        <section className="home-seasonal-hero" aria-label="겨울 프로모션">
          <HomeImageSlot
            src={homeImageSources.winterHero}
            alt="겨울 프로모션 배너"
            className="home-seasonal-image"
            fallback={<Snowflake size={108} strokeWidth={0.9} />}
          />
          <div className="home-seasonal-copy">
            <span>WOORI WINTER</span>
            <h1>따뜻한 겨울,<br />WON과 함께</h1>
            <p>겨울을 더 따뜻하게 채우는 소식을 만나보세요.</p>
          </div>
          <div className="home-seasonal-pagination" aria-hidden="true">
            <i className="is-active" />
            <i />
            <i />
          </div>
        </section>
      </div>

      <section className="home-account-section" aria-label="대표 계좌">
        <div className="home-account-controls">
          <button type="button" onClick={() => showFeatureNotice('홈 계좌 설정')}>
            <Landmark size={16} /> 홈계좌설정
          </button>
          <button type="button" onClick={() => setBalanceVisible((visible) => !visible)}>
            {balanceVisible ? <Eye size={16} /> : <EyeOff size={16} />}
            {balanceVisible ? '잔액숨기기' : '잔액보기'}
          </button>
        </div>

        <article className="home-account-card">
          <div className="home-account-card-heading">
            <span className="home-account-icon"><Landmark size={22} strokeWidth={1.8} /></span>
            <div className="home-account-identity">
              <p>우리은행</p>
              <h2>저축예금</h2>
              <span className="home-account-number">1002-****-****</span>
            </div>
            <button className="home-account-settings" type="button" aria-label="계좌 설정" onClick={() => showFeatureNotice('계좌 설정')}>
              <span aria-hidden="true">···</span>
            </button>
          </div>
          <div className="home-account-balance">
            <span>계좌 잔액 <em className="demo-amount-badge">시연용 예시 금액</em></span>
            <strong>{balanceVisible ? '3,450,000원' : '•••••••원'}</strong>
          </div>
          <button className="home-account-inquiry" type="button" onClick={() => showFeatureNotice('계좌 조회')}>
            계좌 조회
          </button>
        </article>
        <button className="home-all-accounts" type="button" onClick={() => showFeatureNotice('전체 계좌 보기')}>
          전체계좌보기 <ChevronRight size={17} />
        </button>
      </section>

      <section className="home-feature-carousel" aria-label="이벤트 및 추천 서비스">
        <div className="home-feature-copy">
          <span>{event.label}</span>
          <h2>{event.title}</h2>
          <p>{event.description}</p>
        </div>
        <HomeImageSlot
          src={event.image}
          alt={event.title}
          className="home-feature-image"
          fallback={event.fallback}
        />
        <div className="home-carousel-controls">
          <button type="button" aria-label="이전 이벤트" onClick={() => moveEvent(-1)}>
            <ChevronLeft size={17} />
          </button>
          <span>{activeEvent + 1} / {homeEvents.length}</span>
          <button type="button" aria-label="다음 이벤트" onClick={() => moveEvent(1)}>
            <ChevronRight size={17} />
          </button>
          <button
            type="button"
            aria-label={eventPaused ? '이벤트 자동 넘김 재생' : '이벤트 자동 넘김 정지'}
            onClick={() => setEventPaused((paused) => !paused)}
          >
            {eventPaused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </section>

      <section className="home-recommendations">
        <div className="home-section-heading">
          <h2>추천 서비스</h2>
          <button type="button" aria-label="추천 서비스 더 보기" onClick={() => showFeatureNotice('추천 서비스')}>
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="home-recommendation-list">
          {recommendedServices.map((service) => (
            <article className="home-recommendation-card" key={service.title}>
              <div className="home-recommendation-copy">
                <span className="home-recommendation-icon">{service.fallback}</span>
                <div><h3>{service.title}</h3><p>{service.description}</p></div>
              </div>
              <div className="home-recommendation-links">
                {service.links.map((link) => (
                  <div key={link}><span>{link}</span><ChevronRight size={15} /></div>
                ))}
              </div>
              <HomeImageSlot src={service.image} alt={`${service.title} 이미지`} className="home-recommendation-image" fallback={<Snowflake size={30} />} />
            </article>
          ))}
        </div>
      </section>

      <section className="home-group-services">
        <div className="home-section-heading">
          <h2>우리금융그룹 서비스</h2>
          <button type="button" aria-label="우리금융그룹 서비스 더 보기" onClick={() => showFeatureNotice('그룹 서비스')}>
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="home-group-service-list">
          <div><span className="home-group-service-icon home-group-service-icon--blue"><Building2 size={22} /></span><strong>증권</strong><small>새로운 투자의 시작</small></div>
          <div><span className="home-group-service-icon home-group-service-icon--pink"><Landmark size={22} /></span><strong>저축은행</strong><small>나에게 꼭 맞는 대출</small></div>
          <div><span className="home-group-service-icon home-group-service-icon--gold"><CircleDollarSign size={22} /></span><strong>꿀머니</strong><small>우리금융그룹 통합 포인트</small></div>
        </div>
      </section>

      <section className="home-news">
        <span className="home-news-icon"><ShieldCheck size={18} /></span>
        <p><strong>우리WON뱅킹 생활 Tip</strong> 안전하고 편리한 금융생활을 위한 소식</p>
        <ChevronRight size={17} />
      </section>

      {/* 화면 낭독기가 안내를 놓치지 않도록 알림 영역은 항상 두고 내용만 바꾼다. */}
      <div role="status">{notice && <div className="toast-message">{notice}</div>}</div>
    </div>
  );
}
