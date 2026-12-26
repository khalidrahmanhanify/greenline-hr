import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, setSignedOutListener } from './api';
import { toDate } from './format';
import type { User } from './types';

interface AuthState {
  user: User | null;
  ready: boolean;
  /** 'YYYY-MM-DD' on the database server: the app's idea of today. */
  today: string;
  /** 'YYYY-MM' */
  month: string;
  /** The database clock right now (ticks with the browser clock). */
  clock: () => Date;
  signIn: (username: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString().slice(0, 19));
  const offset = useRef(0); // database clock minus browser clock, in ms

  const accept = useCallback((u: User, serverNow: string) => {
    offset.current = toDate(serverNow).getTime() - Date.now();
    setNow(serverNow);
    setUser(u);
  }, []);

  const refresh = useCallback(async () => {
    const me = await api.get<{ user: User; now: string }>('/auth/me');
    accept(me.user, me.now);
  }, [accept]);

  useEffect(() => {
    setSignedOutListener(() => {
      setUser(null);
      queryClient.clear();
    });
    refresh()
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, [queryClient, refresh]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      today: now.slice(0, 10),
      month: now.slice(0, 7),
      clock: () => new Date(Date.now() + offset.current),
      signIn: async (username, password) => {
        const res = await api.post<{ user: User; now: string }>('/auth/login', { username, password });
        queryClient.clear();
        accept(res.user, res.now);
        return res.user;
      },
      signOut: async () => {
        await api.post('/auth/logout').catch(() => {});
        setUser(null);
        queryClient.clear();
      },
      refresh,
    }),
    [user, ready, now, accept, queryClient, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth needs <AuthProvider>');
  return ctx;
}

/** The signed-in person. Only for screens behind the sign-in. */
export function useMe() {
  const { user } = useAuth();
  if (!user) throw new Error('Nobody is signed in');
  return user;
}

/** Re-renders every second with the database clock. */
export function useTicker(active = true) {
  const { clock } = useAuth();
  const [time, setTime] = useState(() => clock());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setTime(clock()), 1000);
    return () => window.clearInterval(id);
  }, [active, clock]);
  return time;
}
