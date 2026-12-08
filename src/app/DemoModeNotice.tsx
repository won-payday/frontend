import { Link } from 'react-router-dom';
import './demo-mode.css';

export function DemoNotice({ onReset }: { onReset: () => void }) {
  return (
    <aside className="demo-mode-notice" aria-label="학생용 체험 안내">
      <span><strong>학생용 MOCK 체험</strong><small>가상 정보 · 실제 AI 및 거래 없음</small></span>
      <button type="button" onClick={onReset}>체험 초기화</button>
    </aside>
  );
}

export function DemoAnalysisPending() {
  return (
    <section className="demo-mode-panel">
      <h1>학생용 월급 분석 체험 준비 중</h1>
      <p>현재 가상 자산과 설정을 둘러볼 수 있어요. 세 친구의 최신 분석·모의 실행 예시는 준비 중이에요.</p>
      <Link className="button button--primary" to="/dashboard">대시보드로 돌아가기</Link>
    </section>
  );
}

export function JudgeEntryPending() {
  return (
    <main className="demo-mode-panel">
      <h1>심사위원 전용 접속</h1>
      <p>개별 초대 인증을 준비하고 있어요. 공개 체험으로 자동 전환하거나 계정을 자동으로 로그인하지 않아요.</p>
      <a className="button button--secondary" href="/login">일반 로그인</a>
    </main>
  );
}
