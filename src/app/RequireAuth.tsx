import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from './SessionContext';

/** 로그인하지 않았으면 로그인 화면으로 보내고, 로그인 후 홈으로 이동한다. */
export function RequireAuth() {
  const { isAuthenticated, expiredUserId, sessionExpired, expiryNoticeAcknowledged } = useSession();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location, ownerId: expiredUserId, authEnded: sessionExpired === true && !expiryNoticeAcknowledged }} />;
  return <Outlet />;
}

export function LoginRoute() {
  const { isAuthenticated, userId } = useSession();

  const { state } = useLocation();
  if (!isAuthenticated) return <LoginPage />;
  const from = state?.from;
  if (from?.pathname === '/payday/entry' && new URLSearchParams(from.search).get('fromPush') === '1')
    return <Navigate to="/payday/entry" replace />;
  if (userId && state?.ownerId === userId && from?.pathname === '/allocation' && new URLSearchParams(from.search).has('runId'))
    return <Navigate to={{ pathname: '/allocation', search: from.search }} replace />;
  return <Navigate to="/" replace />;
}
