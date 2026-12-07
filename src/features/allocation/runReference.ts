// 탭 단위로 서버 세션 참조만 보존한다. 금액, 토큰, 금융 응답은 저장하지 않는다.
const PREFIX = 'payday-analysis-run:';
function key(owner: string, salaryId: string) {
  return PREFIX + JSON.stringify([owner, salaryId]);
}
export function readRunReference(owner: string | undefined, salaryId: string): string | null {
  if (!owner || !salaryId) return null;
  try { return sessionStorage.getItem(key(owner, salaryId)); } catch { return null; }
}
export function saveRunReference(owner: string | undefined, salaryId: string, runId: string) {
  if (!owner || !salaryId) return;
  try { sessionStorage.setItem(key(owner, salaryId), runId); } catch { /* storage unavailable */ }
}
export function removeRunReference(owner: string | undefined, salaryId: string, runId: string) {
  if (!owner || !salaryId) return;
  try { if (readRunReference(owner, salaryId) === runId) sessionStorage.removeItem(key(owner, salaryId)); } catch { /* storage unavailable */ }
}
export function clearRunReferences() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(PREFIX)) sessionStorage.removeItem(k);
    }
  } catch { /* storage unavailable */ }
}
