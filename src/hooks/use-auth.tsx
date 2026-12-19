import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, tokenStore, type User } from "@/lib/api";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** True while a saved token is being checked on page load. */
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (username: string, email: string, password: string) => Promise<User>;
  logout: () => void;
  setUser: (u: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(!!tokenStore.get());

  // On load, if a token was saved, ask the backend who it belongs to.
  // Only a 401 (bad/expired token, handled in api.ts) forgets the token. A network error,
  // a backend restart or a cancelled request must NOT log the user out.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    const load = (attempt: number) => {
      api.auth.me()
        .then((u) => { if (!cancelled) { setUser(u); setLoading(false); } })
        .catch((e) => {
          if (cancelled) return;
          const unauthorized = e instanceof ApiError && e.status === 401; // api.ts already cleared the token
          if (!unauthorized && attempt < 2) {
            setTimeout(() => load(attempt + 1), 1500 * (attempt + 1)); // keep "Loading…" and retry
            return;
          }
          setLoading(false); // continue signed out; a saved token (if any) is kept for next time
        });
    };
    load(0);
    return () => { cancelled = true; };
  }, []);

  // api.ts fires this when the backend rejects the token (e.g. expired).
  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener("urticket:logout", onLogout);
    return () => window.removeEventListener("urticket:logout", onLogout);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login(email, password);
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    const res = await api.auth.register(username, email, password);
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, login, register, logout, setUser,
      isAuthenticated: !!user,
      isAdmin: user?.role === "ADMIN",
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
