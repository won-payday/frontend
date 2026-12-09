import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
export function PlaceholderPage({ title }: { title: string }) { return <><h1>{title}</h1><Card><p>화면 설계와 API 명세 확정 후 구현할 영역입니다.</p><Link to="/">홈으로 돌아가기</Link></Card></>; }
