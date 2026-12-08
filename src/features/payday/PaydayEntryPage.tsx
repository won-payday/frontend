import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { authFailure, getServiceEntry, type ServiceEntry } from '../../api/auth';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusPanel } from '../../components/ui/StatusPanel';

const destinations: Record<ServiceEntry['next'], string> = {
  CONNECT: '/payday/consent',
  SETTINGS: '/onboarding',
  DASHBOARD: '/dashboard',
};

export function PaydayEntryPage({ introduction }: { introduction?: ReactNode } = {}) {
  const entry = useQuery({
    queryKey: ['payday', 'entry', introduction ? 'introduction' : 'redirect'],
    queryFn: ({ signal }) => getServiceEntry(signal),
    staleTime: 0,
    gcTime: 0,
  });
  const failure = entry.isError ? authFailure(entry.error) : null;

  if (entry.isFetching && introduction && entry.data?.next === 'CONNECT') return <>{introduction}</>;
  if (entry.fetchStatus === 'paused') {
    if (introduction && entry.data?.next === 'CONNECT' && !failure) return <>{introduction}</>;
    return <StatusPanel state="error" message="인터넷 연결을 확인해 주세요. 연결되면 서비스 이용 상태를 다시 확인해요." />;
  }
  if (entry.isPending || entry.isFetching) {
    return <LoadingState transition label="서비스 이용 상태를 확인하고 있어요." />;
  }
  const next = entry.data?.next;
  if (!failure && next && Object.hasOwn(destinations, next)) {
    if (introduction && next === 'CONNECT') return <>{introduction}</>;
    return <Navigate replace to={destinations[next]} />;
  }
  return (
    <StatusPanel
      state="error"
      message={failure === 'unavailable'
        ? '서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
        : '서비스 이용 상태를 확인하지 못했어요.'}
      onRetry={() => void entry.refetch({ cancelRefetch: false })}
    />
  );
}
