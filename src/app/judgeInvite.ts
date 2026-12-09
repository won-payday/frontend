import { getDocumentMode } from './serviceMode';

// Fragment는 서버 요청에 포함되지 않는다. 저장소, iframe 주소, 로그에는 복사하지 않는다.
export function takeJudgeInvite(target: Window): string | null {
  if (getDocumentMode(target.location.pathname) !== 'judge' || !target.location.hash) return null;
  const params = new URLSearchParams(target.location.hash.slice(1));
  if (!params.has('invite')) return null;
  const values = params.getAll('invite');
  target.history.replaceState(target.history.state, '', target.location.pathname + target.location.search);
  return values.length === 1 && isQrCredential(values[0]) ? values[0] : '';
}

export function isQrCredential(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function formatPcCode(value: string): string {
  if (!/^[A-Za-z0-9 -]{0,128}$/.test(value)) return value;
  const raw = value.replace(/[- ]/g, '').toUpperCase();
  if (raw.length > 12) return value;
  return raw.match(/.{1,4}/g)?.join('-') ?? '';
}

export function normalizePcCode(value: string): string | null {
  if (!/^[A-Za-z0-9 -]{1,128}$/.test(value)) return null;
  const normalized = value.replace(/[- ]/g, '').toUpperCase();
  return /^[0-9A-HJKMNP-TV-Z]{12}$/.test(normalized) ? normalized : null;
}
