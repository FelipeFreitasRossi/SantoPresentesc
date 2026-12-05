import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { api, setUnauthorizedHandler } from "@/services/api";
import { tokenStore } from "@/services/storage";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  login(email: string, password: string): Promise<User>;
  register(data: { name: string; email: string; password: string; phone?: string | null; cpf: string; birth_date: string }): Promise<User>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
  updateProfile(data: { name?: string; phone?: string | null }): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    (async () => {
      if (await tokenStore.get()) {
        try {
          setUser(await api.me());
        } catch (e: any) {
          // só desloga se o servidor recusar o token; sem conexão, mantém a sessão para tentar de novo depois
          if (e?.status === 401 || e?.status === 403) await tokenStore.set(null);
        }
      }
      setReady(true);
    })();
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email: email.trim(), password });
    await tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (data: { name: string; email: string; password: string; phone?: string | null; cpf: string; birth_date: string }) => {
    const res = await api.register({ ...data, name: data.name.trim(), email: data.email.trim() });
    await tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    // Este celular para de receber as notificações desta conta
    try {
      const { currentPushToken } = await import("@/services/push");
      const token = await currentPushToken();
      if (token) await api.setPush({ enabled: false, token });
    } catch {
      /* sem conexão: o servidor remove o token quando outra conta usar este celular */
    }
    await tokenStore.set(null);
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setUser(await api.me());
    } catch {}
  }, []);

  const updateProfile = useCallback(async (data: { name?: string; phone?: string | null }) => {
    setUser(await api.updateMe(data));
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, refresh, updateProfile }),
    [user, ready, login, register, logout, refresh, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return ctx;
}
