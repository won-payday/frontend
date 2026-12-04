import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../app/SessionContext';

export function PaydayLogoutButton() {
  const { signOut } = useSession();
  const navigate = useNavigate();

  function handleLogout() {
    signOut();
    navigate('/login', { replace: true });
  }

  return (
    <button className="payday-logout" type="button" aria-label="로그아웃" onClick={handleLogout}>
      <LogOut size={22} aria-hidden="true" />
    </button>
  );
}
