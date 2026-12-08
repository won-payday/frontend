import { getApiData } from './client';

export type HomeAccount = {
  productName: string | null;
  maskedNumber: string | null;
  balanceKrw: number | null;
  asOf: string | null;
};

export async function getHomeAccounts(signal?: AbortSignal): Promise<{ accounts: HomeAccount[] }> {
  const data = await getApiData<{ accounts: HomeAccount[] }>('/home/accounts', signal);
  if (!Array.isArray(data.accounts) || data.accounts.some(account =>
    !account || (account.productName !== null && typeof account.productName !== 'string') ||
    (account.maskedNumber !== null && (typeof account.maskedNumber !== 'string' || !/^\*{4}\d{4}$/.test(account.maskedNumber))) ||
    (account.balanceKrw !== null && (!Number.isSafeInteger(account.balanceKrw) || account.balanceKrw < 0)) ||
    (account.asOf !== null && typeof account.asOf !== 'string')
  )) throw new Error('계좌 정보를 확인할 수 없어요.');
  return data;
}
