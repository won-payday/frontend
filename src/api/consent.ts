import axios from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { InstitutionCode } from './sync';

const requiredScopes = {
  BANK: ['ACCOUNT', 'TRANSACTION', 'LOAN'],
  CARD: ['ACCOUNT', 'BILL', 'TRANSACTION'],
  SECURITIES: ['ACCOUNT', 'TRANSACTION', 'HOLDING'],
} satisfies Record<InstitutionCode, string[]>;

export type DocumentId = 'SERVICE_TERMS' | InstitutionCode;
export type TermsDocument = { documentId: DocumentId; title: string; body: string; version: string; documentHash: string; required: boolean; scopes: string[]; validitySeconds: number | null };
export type TermsCatalog = { enforced: boolean; documents: TermsDocument[] };
export type TermsConsent = { documentId: DocumentId; state: string; active: boolean; consentId: string | null; termsVersion: string | null; documentHash: string | null; scopes: string[] };
export type TermsStatus = { enforced: boolean; ready: boolean; consents: TermsConsent[] };
type Consent = { consentId: string; institution: InstitutionCode; active: boolean };
type ServiceReceipt = { consentId: string; termsVersion: string; documentHash: string; accepted: boolean };
export const DOCUMENT_IDS: DocumentId[] = ['SERVICE_TERMS', 'BANK', 'CARD', 'SECURITIES'];

export function isTermsChanged(error: unknown) {
  return axios.isAxiosError<ApiResponse<null>>(error) && error.response?.status === 409 && error.response.data?.error?.code === 'TERMS_DOCUMENT_CHANGED';
}

function unwrap<T>(data: ApiResponse<T>): T {
  if (!data?.success || data.data == null) throw new Error(data?.error?.message || '동의 정보를 확인하지 못했어요.');
  return data.data;
}

export async function getTermsCatalog(signal: AbortSignal): Promise<TermsCatalog> {
  const { data } = await apiClient.get<ApiResponse<TermsCatalog>>('/consents/documents', { signal });
  const catalog = unwrap(data);
  if (typeof catalog.enforced !== 'boolean' || !Array.isArray(catalog.documents)) throw new Error('약관을 확인하지 못했어요.');
  if (catalog.enforced && (catalog.documents.length !== 4 || !DOCUMENT_IDS.every(id => {
    const docs = catalog.documents.filter(d => d.documentId === id);
    const doc = docs[0];
    return docs.length === 1 && doc.required === true && Boolean(doc.title?.trim() && doc.body?.trim() && doc.version?.trim()) && /^[0-9a-f]{64}$/.test(doc.documentHash) && Array.isArray(doc.scopes) && doc.scopes.every(scope => typeof scope === 'string') && (id === 'SERVICE_TERMS' || doc.scopes.length > 0);
  }))) throw new Error('약관 원문이 올바르지 않아요.');
  return catalog;
}

export async function getTermsStatus(signal: AbortSignal) {
  const { data } = await apiClient.get<ApiResponse<TermsStatus>>('/consents/status', { signal });
  const status = unwrap(data);
  if (!status.enforced || !Array.isArray(status.consents) || status.consents.length !== 4 || !DOCUMENT_IDS.every(id => status.consents.filter(c => c.documentId === id).length === 1)) throw new Error('현재 동의 상태를 확인하지 못했어요.');
  return status;
}

export function activeConsent(status: TermsStatus, doc: TermsDocument): string | null {
  const item = status.consents.find(c => c.documentId === doc.documentId);
  return item?.active && item.state === 'ACTIVE' && item.termsVersion === doc.version && item.documentHash === doc.documentHash && typeof item.consentId === 'string' && item.consentId.trim() && Array.isArray(item.scopes) && doc.scopes.every(scope => item.scopes.includes(scope)) ? item.consentId : null;
}

export async function grantServiceTerms(doc: TermsDocument, key: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<ServiceReceipt>>('/consents/service-terms', {
    termsVersion: doc.version, documentHash: doc.documentHash, accepted: true,
  }, { headers: { 'Idempotency-Key': key }, signal });
  const receipt = unwrap(data);
  if (!receipt.accepted || !receipt.consentId || receipt.termsVersion !== doc.version || receipt.documentHash !== doc.documentHash) throw new Error('서비스 이용약관 동의를 확인하지 못했어요.');
  return receipt.consentId;
}

export async function grantConsent(institution: InstitutionCode, key: string, signal: AbortSignal, doc?: TermsDocument) {
  const { data } = await apiClient.post<ApiResponse<Consent>>('/consents', {
    institution, scopes: doc?.scopes ?? requiredScopes[institution], accepted: true, termsVersion: doc?.version ?? 'demo-v1',
    ...(doc && { documentHash: doc.documentHash }),
  }, { headers: { 'Idempotency-Key': key }, signal });
  if (data?.success && data.data?.institution === institution && data.data.active && data.data.consentId) return data.data.consentId;
  throw new Error('기관 동의를 확인하지 못했어요.');
}
