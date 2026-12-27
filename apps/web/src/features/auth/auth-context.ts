import { createContext, useContext } from "react";
import type { AuthUser, Locale } from "@bringit/shared";

export type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  pendingGoogleToken: string | null;
  setPendingGoogleToken: (token: string | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    preferredLocale: Locale,
  ) => Promise<void>;
  loginWithGoogle: (idToken: string, preferredLocale: Locale) => Promise<void>;
  linkGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  saveLocale: (locale: Locale) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return value;
}
