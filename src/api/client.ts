import axios from 'axios';
export interface ApiError { code?: string; message?: string }
export interface ApiResponse<T> { success: boolean; data: T | null; error: ApiError | null }
export const apiClient = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1', timeout: 15000, headers: { Accept: 'application/json' } });
export async function getApiData<T>(path: string, signal?: AbortSignal): Promise<T> { const { data } = await apiClient.get<ApiResponse<T>>(path, { signal }); if (!data.success || data.data === null) throw new Error(data.error?.message || '데이터를 불러오지 못했어요.'); return data.data; }
