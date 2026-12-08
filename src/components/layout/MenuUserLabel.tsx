import { useQuery } from '@tanstack/react-query';
import { getApiData } from '../../api/client';
import { useSession } from '../../app/SessionContext';

export function MenuUserLabel() {
  const { liveAuth, userId, isAuthenticated } = useSession();
  const profile = useQuery({
    queryKey: ['auth-profile', userId],
    queryFn: ({ signal }) => getApiData<{ name: string }>('/auth/profile', signal),
    enabled: Boolean(liveAuth && isAuthenticated && userId),
    retry: false,
  });
  const name = !liveAuth ? '페이데이' : profile.data?.name?.trim();
  return <span className="menu-shell-user">{name ? <><strong style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{name}</strong>님</> : '회원님'}</span>;
}
