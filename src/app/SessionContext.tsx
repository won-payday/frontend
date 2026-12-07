import { createContext, useContext } from 'react';
import type { LoginData } from '../api/auth';

type SessionContextValue = {
  isAuthenticated: boolean;
  liveAuth?: boolean;
  sessionExpired?: boolean;
  userId?: string;
  expiredUserId?: string;
  signIn: (session?: LoginData) => void;
  signOut: () => void;
};

export const SessionContext = createContext<SessionContextValue>({
  isAuthenticated: false,
  signIn: () => undefined,
  signOut: () => undefined,
});

export function useSession() {
  return useContext(SessionContext);
}
