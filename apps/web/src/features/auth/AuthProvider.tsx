import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser, Locale } from "@bringit/shared";

import {
  getAccessToken,
  googleRequest,
  linkGoogleRequest,
  loginRequest,
  logoutRequest,
  refreshRequest,
  registerRequest,
  setAccessToken,
  updateLocaleRequest,
} from "@/lib/api";
import { AuthContext } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const session = await refreshRequest();
        if (!cancelled) {
          setUser(session.user);
        }
      } catch {
        if (!cancelled) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await loginRequest({ email, password });
    setUser(session.user);
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      preferredLocale: Locale,
    ) => {
      const session = await registerRequest({
        name,
        email,
        password,
        preferredLocale,
      });
      setUser(session.user);
    },
    [],
  );

  const loginWithGoogle = useCallback(
    async (idToken: string, preferredLocale: Locale) => {
      const session = await googleRequest({ idToken, preferredLocale });
      setPendingGoogleToken(null);
      setUser(session.user);
    },
    [],
  );

  const linkGoogle = useCallback(async (idToken: string) => {
    const next = await linkGoogleRequest({ idToken });
    setPendingGoogleToken(null);
    setUser(next);
  }, []);

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(null);
    setPendingGoogleToken(null);
  }, []);

  const saveLocale = useCallback(async (locale: Locale) => {
    if (!getAccessToken()) {
      return;
    }
    const next = await updateLocaleRequest(locale);
    setUser(next);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      pendingGoogleToken,
      setPendingGoogleToken,
      login,
      register,
      loginWithGoogle,
      linkGoogle,
      logout,
      saveLocale,
    }),
    [
      user,
      loading,
      pendingGoogleToken,
      login,
      register,
      loginWithGoogle,
      linkGoogle,
      logout,
      saveLocale,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
