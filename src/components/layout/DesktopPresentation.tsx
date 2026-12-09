import { PaydayLogo } from '../brand/PaydayLogo';
import type { CSSProperties } from 'react';
import './desktop-presentation.css';

const tags = ['#월급배분', '#금융캘린더', '#자산연결', '#배분이력'];
const characters = ['pudding', 'wibee', 'dooji'];

// 최상위 PC 문서의 장식만 담당한다. 실제 앱·인증·라우팅은 기존 iframe을 유지한다.
export function DesktopPresentation({ source, scale }: { source: string; scale: number }) {
  return (
    <main className="phone-preview-stage desktop-presentation">
      <div className="desktop-presentation__glow" aria-hidden="true" />
      <section className="desktop-presentation__intro" aria-label="페이데이 서비스 소개">
        <div className="desktop-presentation__team">
          <img className="desktop-presentation__woori" src="/payday/woori-group-ci.png" alt="우리금융그룹" width={350} height={60} />
          <span className="desktop-presentation__separator" aria-hidden="true" />
          <PaydayLogo className="desktop-presentation__payday-logo" decorative />
        </div>
        <div className="desktop-presentation__hero">
          <span className="desktop-presentation__eyebrow">오늘은 페이데이!</span>
          <h1>이번 달 월급,<br /><em>세 친구</em>와 함께 나눠요</h1>
          <p className="desktop-presentation__brand">우리WON 페이데이</p>
          <div className="desktop-presentation__tags">
            {tags.map(tag => <span key={tag}>{tag}</span>)}
          </div>
          <div className="desktop-presentation__trio" aria-hidden="true">
            {characters.map((character, index) => (
              <img key={character} src={'/payday/' + character + '.svg'} alt="" style={{ '--float-delay': (-1.2 * index) + 's' } as CSSProperties} />
            ))}
          </div>
        </div>
      </section>
      <div className="desktop-presentation__phone" style={{ '--preview-scale': scale } as CSSProperties}>
        <div className="desktop-presentation__screen">
          <iframe data-payday-phone-frame title="페이데이 휴대폰 화면" src={source} />
        </div>
      </div>
    </main>
  );
}
