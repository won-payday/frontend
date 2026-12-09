import { House } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PaydayHomeLink() {
  return (
    <Link className="payday-home-link" to="/" aria-label="은행 홈으로">
      <House size={22} aria-hidden="true" />
    </Link>
  );
}
