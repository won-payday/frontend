import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from './SessionContext';

/** 로그인하지 않았으면 로그인 화면으로 보내고, 로그인 후에는 항상 홈으로 이동한다. */
export function RequireAuth() {
  const { isAuthenticated } = useSession();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function LoginRoute() {
  const { isAuthenticated } = useSession();

  if (!isAuthenticated) return <LoginPage />;
  return <Navigate to="/" replace />;
}
