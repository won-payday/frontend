import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from './SessionContext';

/** 로그인하지 않았으면 로그인 화면으로 보내고, 로그인 후 원래 주소로 돌아오도록 위치를 넘긴다. */
export function RequireAuth() {
  const { isAuthenticated } = useSession();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}
