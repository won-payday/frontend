import { useQuery } from '@tanstack/react-query';
import { getApiData } from '../../api/client';
import { useSession } from '../../app/SessionContext';

export function MenuUserLabel() {
  const { liveAuth, userId, isAuthenticated } = useSession();
  const profile = useQuery({
    queryKey: ['auth-profile', userId],
    queryFn: async ({ signal }) => {
      const result = await getApiData<{ userId: string; name: string }>('/auth/profile', signal);
      if (!userId || result.userId !== userId || typeof result.name !== 'string') {
        return null;
      }
      return result.name.trim();
    },
    enabled: Boolean(liveAuth && isAuthenticated && userId),
    retry: false,
  });
  const name = !liveAuth ? '페이데이' : isAuthenticated && userId ? profile.data : undefined;
  return <span className="menu-shell-user">{name ? <><strong style={{ fontWeight: 700, textDecoration: 'underline', textDecorationThickness: '2px', textUnderlineOffset: '3px' }}>{name}</strong>님</> : '회원님'}</span>;
}
