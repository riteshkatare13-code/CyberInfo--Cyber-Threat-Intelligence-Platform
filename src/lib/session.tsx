import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { can, normalizeRole, type AppRole, type Permission } from "./roles";
import { getSessionFn, logoutFn } from "./auth";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: AppRole;
}

interface AuthContextValue {
  user: SessionUser | null;
  ready: boolean;
  signIn: (user: SessionUser) => void;
  signOut: () => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  // The session lives in an httpOnly, encrypted server cookie — never in
  // localStorage — so the client can only ask the server who it is.
  useEffect(() => {
    let active = true;
    getSessionFn()
      .then(({ user: sessionUser }) => {
        if (!active) return;
        setUser(sessionUser ? { ...sessionUser, role: normalizeRole(sessionUser.role) } : null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready,
      signIn: (next) => setUser({ ...next, role: normalizeRole(next.role) }),
      signOut: async () => {
        try {
          await logoutFn();
        } finally {
          setUser(null);
        }
      },
      can: (permission) => can(user?.role, permission),
    }),
    [user, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
