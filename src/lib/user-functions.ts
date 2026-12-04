// User management for the Users admin page — backed directly by Supabase
// Auth (auth.users), not a separate in-memory directory. This is the same
// store /register writes into, so every real signup shows up here.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { User as SupabaseUser } from "@supabase/supabase-js";

const roleSchema = z.enum(["analyst", "user"]);

export interface DirectoryUser {
  id: string;
  name: string;
  email: string;
  role: "analyst" | "user";
  initials: string;
  emailConfirmed: boolean;
  banned: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U"
  );
}

function toDirectoryUser(user: SupabaseUser): DirectoryUser {
  const meta = user.user_metadata as { name?: string; role?: string } | null;
  const name = meta?.name?.trim() || user.email?.split("@")[0] || "Unknown";
  const banned = !!user.banned_until && new Date(user.banned_until).getTime() > Date.now();
  const role = meta?.role === "analyst" ? "analyst" : "user";
  return {
    id: user.id,
    name,
    email: user.email ?? "",
    role,
    initials: initialsOf(name),
    emailConfirmed: !!user.email_confirmed_at,
    banned,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  };
}

export const listUsersFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("users.manage");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(error.message);

  return data.users.map(toDirectoryUser).sort((a, b) => a.name.localeCompare(b.name));
});

export const createUserFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1).max(120),
      email: z.string().email().max(200),
      password: z.string().min(8).max(200),
      role: roleSchema,
    }),
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("users.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Admin-created accounts skip email verification — an analyst is
    // vouching for this person directly, unlike self-service /register.
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name, role: data.role },
    });
    if (error) throw new Error(error.message);
    return toDirectoryUser(created.user);
  });

export const updateUserFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1).max(120).optional(),
      email: z.string().email().max(200).optional(),
      password: z.string().min(8).max(200).optional(),
      role: roleSchema.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("users.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: fetchError } = await supabaseAdmin.auth.admin.getUserById(data.id);
    if (fetchError) throw new Error(fetchError.message);
    const existingMeta = (existing.user.user_metadata ?? {}) as Record<string, unknown>;

    const { data: updated, error } = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      ...(data.email ? { email: data.email } : {}),
      ...(data.password ? { password: data.password } : {}),
      user_metadata: {
        ...existingMeta,
        ...(data.name ? { name: data.name } : {}),
        ...(data.role ? { role: data.role } : {}),
      },
    });
    if (error) throw new Error(error.message);
    return toDirectoryUser(updated.user);
  });

/** Promote/demote a user between "user" and "analyst" without touching anything else. */
export const setUserRoleFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1), role: roleSchema }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const actor = await requirePermission("users.manage");
    if (actor.id === data.id) {
      throw new Error("You cannot change your own role.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: fetchError } = await supabaseAdmin.auth.admin.getUserById(data.id);
    if (fetchError) throw new Error(fetchError.message);
    const existingMeta = (existing.user.user_metadata ?? {}) as Record<string, unknown>;

    const { data: updated, error } = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      user_metadata: { ...existingMeta, role: data.role },
    });
    if (error) throw new Error(error.message);
    return toDirectoryUser(updated.user);
  });

/** Ban (indefinitely) or unban a user — a soft "suspend login" that keeps their data and history intact. */
export const setUserBannedFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1), banned: z.boolean() }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const actor = await requirePermission("users.manage");
    if (actor.id === data.id) {
      throw new Error("You cannot ban your own account.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // GoTrue's admin API takes a ban *duration*, not a boolean — "none" lifts
    // an existing ban, and a very long duration is the idiomatic "forever".
    const { data: updated, error } = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      ban_duration: data.banned ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    return toDirectoryUser(updated.user);
  });

export const deleteUserFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const actor = await requirePermission("users.manage");
    if (actor.id === data.id) throw new Error("You cannot delete your own account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { success: true as const };
  });
