import { useQuery } from '@tanstack/react-query';
import { getApiData } from '../../api/client';
import { useSession } from '../../app/SessionContext';

export function MenuUserLabel() {
  const { liveAuth, userId, isAuthenticated } = useSession();
  const profile = useQuery({
    queryKey: ['auth-profile', userId],
    queryFn: ({ signal }) => getApiData<{ loginId: string }>('/auth/profile', signal),
    enabled: Boolean(liveAuth && isAuthenticated && userId),
    retry: false,
  });
  const loginId = !liveAuth ? 'PAYDAY' : profile.data?.loginId;
  return <span className="menu-shell-user">{loginId ? <><strong style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{loginId}</strong>님</> : '회원님'}</span>;
}
