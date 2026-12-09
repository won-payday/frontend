import { apiClient, type ApiResponse } from '../../api/client';

export async function checkSignupLoginId(loginId: string, signal: AbortSignal, student = false) {
  const headers = student ? { 'X-Payday-Student': '1', 'X-Payday-Browser': '1' } : undefined;
  const { data } = await apiClient.post<ApiResponse<{ available: boolean }>>('/auth/signup/availability', { loginId }, { signal, headers });
  if (data?.success !== true || typeof data.data?.available !== 'boolean') throw new Error('Invalid availability response');
  return data.data.available;
}
