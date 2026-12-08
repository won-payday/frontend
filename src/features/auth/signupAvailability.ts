import { apiClient, type ApiResponse } from '../../api/client';

export async function checkSignupLoginId(loginId: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<{ available: boolean }>>('/auth/signup/availability', { loginId }, { signal });
  if (data?.success !== true || typeof data.data?.available !== 'boolean') throw new Error('Invalid availability response');
  return data.data.available;
}
