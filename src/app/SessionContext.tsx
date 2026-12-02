import { createContext, useContext } from 'react';

type SessionContextValue = {
  isAuthenticated: boolean;
  signIn: () => void;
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
