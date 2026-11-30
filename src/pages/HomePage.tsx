import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
export function HomePage() { return <><h1>월급을 나만의 계획으로</h1><p>우리WON 페이데이 개발용 화면입니다. 실제 금융 분석 및 거래는 아직 연결되지 않았어요.</p><Card title="서비스 흐름"><div className="link-list"><Link to="/onboarding">첫 이용 설정</Link><Link to="/payday">월급 배분 시작</Link><Link to="/allocation">AI 배분안</Link><Link to="/execution">계획 실행</Link><Link to="/dashboard">대시보드</Link></div></Card></>; }
