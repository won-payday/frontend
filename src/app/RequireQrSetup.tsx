import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router-dom';
import { getServiceEntry } from '../api/auth';
import { LoadingState } from '../components/ui/LoadingState';
import { StatusPanel } from '../components/ui/StatusPanel';
import { useSession } from './SessionContext';

/** 발표 QR의 이전 보호 화면을 복원하기 전에 실제 최초 설정 완료 여부를 확인한다. */
export function RequireQrSetup() {
  const { fixedPayroll, userId } = useSession();
  const entry = useQuery({
    queryKey: ['payday', 'qr-protected-entry', userId],
    queryFn: ({ signal }) => getServiceEntry(signal),
    enabled: fixedPayroll === true && Boolean(userId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (!fixedPayroll) return <Outlet />;
  if (entry.fetchStatus !== 'paused' && !entry.isError && (entry.isPending || entry.isFetching)) {
    return <LoadingState transition label="최초 설정 상태를 확인하고 있어요." />;
  }
  if (!entry.isError && entry.fetchStatus !== 'paused') {
    if (entry.data?.next === 'CONNECT' && !entry.data.completed) return <Navigate replace to="/payday/consent" />;
    if (entry.data?.next === 'SETTINGS' && !entry.data.completed) return <Navigate replace to="/onboarding" />;
    if (entry.data?.next === 'DASHBOARD' && entry.data.completed) return <Outlet />;
  }
  return <StatusPanel state="error" message="최초 설정 상태를 확인하지 못했어요." onRetry={() => void entry.refetch({ cancelRefetch: false })} />;
}
