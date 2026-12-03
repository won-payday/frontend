import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from './SessionContext';

/** 로그인하지 않았으면 로그인 화면으로 보내고, 로그인 후 원래 주소로 돌아오도록 위치를 넘긴다. */
export function RequireAuth() {
  const { isAuthenticated } = useSession();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function LoginRoute() {
  const { isAuthenticated } = useSession();
  const { state } = useLocation();

  if (!isAuthenticated) return <LoginPage />;

  const from = (state as { from?: Partial<Location> } | null)?.from;
  const pathname = from?.pathname;
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    /[\\?#]/.test(pathname) ||
    /^\/login\/?$/i.test(pathname)
  ) {
    return <Navigate to="/" replace />;
  }

  return (
    <Navigate
      replace
      to={{
        pathname,
        search: typeof from?.search === 'string' && from.search.startsWith('?') ? from.search : '',
        hash: typeof from?.hash === 'string' && from.hash.startsWith('#') ? from.hash : '',
      }}
    />
  );
}