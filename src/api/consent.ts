import { apiClient, type ApiResponse } from './client';
import type { InstitutionCode } from './sync';

const requiredScopes = {
  BANK: ['ACCOUNT', 'TRANSACTION', 'LOAN'],
  CARD: ['ACCOUNT', 'BILL', 'TRANSACTION'],
  SECURITIES: ['ACCOUNT', 'TRANSACTION', 'HOLDING'],
} satisfies Record<InstitutionCode, string[]>;

type Consent = { consentId: string; institution: InstitutionCode; active: boolean };

export async function grantConsent(institution: InstitutionCode, key: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<Consent>>('/consents', {
    institution, scopes: requiredScopes[institution], accepted: true, termsVersion: 'demo-v1',
  }, { headers: { 'Idempotency-Key': key }, signal });
  if (data?.success && data.data?.institution === institution && data.data.active && data.data.consentId) return data.data.consentId;
  throw new Error('기관 동의를 확인하지 못했어요.');
}
