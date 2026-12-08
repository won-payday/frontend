export const paydayService = '우리WON 페이데이';
export const paydayPath = '/payday/intro';

export type MenuHistory = { recentServices: string[]; isFavorite: boolean };
const defaultMenuHistory = (): MenuHistory => ({ recentServices: [paydayService], isFavorite: true });

export function menuHistoryKey(userId?: string) {
  return 'payday-menu-history:' + (userId ?? 'preview');
}

export function readMenuHistory(key: string): MenuHistory {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const value = JSON.parse(raw) as Partial<MenuHistory>;
      if (Array.isArray(value.recentServices) && typeof value.isFavorite === 'boolean') {
        return { recentServices: value.recentServices.filter(item => item === paydayService), isFavorite: value.isFavorite };
      }
    }
  } catch { /* 저장소 접근 제한 시 기존 초기값 사용 */ }
  return defaultMenuHistory();
}

export function saveMenuHistory(key: string, value: MenuHistory) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* 현재 화면 상태는 유지 */ }
}

