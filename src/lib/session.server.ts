import { useSession } from "@tanstack/react-start/server";
import type { AppRole, Permission } from "./roles";
import { can } from "./roles";

export interface SessionUserRecord {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: AppRole;
}

interface AppSession {
  user?: SessionUserRecord;
}

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("SESSION_SECRET is not configured");
  return {
    password,
    name: "cyberinfo-session",
    maxAge: 60 * 60 * 8,
    cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
  };
}

export async function getAppSession() {
  // Not a React hook — this is TanStack Start's server-side HTTP session
  // helper, which happens to share the "use..." naming convention.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useSession<AppSession>(sessionConfig());
}

/** Returns the signed-in user from the encrypted cookie, or null. */
export async function getSessionUser(): Promise<SessionUserRecord | null> {
  const session = await getAppSession();
  return session.data.user ?? null;
}

/** Throws unless a valid server-side session exists. */
export async function requireSessionUser(): Promise<SessionUserRecord> {
  const user = await getSessionUser();
  if (!user) throw new Error("Unauthorized: please sign in.");
  return user;
}

/** Throws unless the caller is signed in and holds the given permission. */
export async function requirePermission(permission: Permission): Promise<SessionUserRecord> {
  const user = await requireSessionUser();
  if (!can(user.role, permission)) {
    throw new Error("Forbidden: your role does not allow this action.");
  }
  return user;
}

export async function setSessionUser(user: SessionUserRecord): Promise<void> {
  const session = await getAppSession();
  await session.update({ user });
}

export async function clearSessionUser(): Promise<void> {
  const session = await getAppSession();
  await session.clear();
}
