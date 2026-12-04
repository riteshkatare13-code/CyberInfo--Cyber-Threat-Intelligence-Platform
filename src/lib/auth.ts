import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

function initialsOf(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";
}

export const registerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(2, "Please enter your full name"),
      email: z.string().email(),
      password: z.string().min(8, "Password must be at least 8 characters"),
      role: z.enum(["analyst", "user"]).default("user"),
    }),
  )
  .handler(async ({ data }) => {
    const { supabaseAuth, publicAppUrl } = await import("../integrations/supabase/auth-client.server");

    const { data: signUpData, error } = await supabaseAuth.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: { name: data.name, role: data.role },
        emailRedirectTo: `${publicAppUrl()}/login?confirmed=1`,
      },
    });

    if (error) {
      // Supabase returns a generic-ish message here already; surface it as-is.
      throw new Error(error.message);
    }

    // Supabase intentionally returns a user with no error even when the email
    // is already registered (to avoid leaking which emails exist), but the
    // returned identities array is empty in that case.
    const alreadyRegistered = (signUpData.user?.identities?.length ?? 0) === 0;
    if (alreadyRegistered) {
      throw new Error("An account with that email already exists. Try signing in instead.");
    }

    const needsEmailConfirmation = !signUpData.session;

    if (!needsEmailConfirmation && signUpData.user) {
      // Email confirmations are disabled on this Supabase project — log the
      // new user in immediately.
      const { setSessionUser } = await import("./session.server");
      const user = {
        id: signUpData.user.id,
        name: data.name,
        email: data.email,
        initials: initialsOf(data.name),
        role: data.role,
      };
      await setSessionUser(user);
      return { needsEmailConfirmation: false as const, user };
    }

    return { needsEmailConfirmation: true as const };
  });

export const loginFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { supabaseAuth } = await import("../integrations/supabase/auth-client.server");
    const { setSessionUser } = await import("./session.server");
    const { normalizeRole } = await import("./roles");

    const { data: signInData, error } = await supabaseAuth.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        throw new Error("Please confirm your email address before signing in — check your inbox for the link.");
      }
      // Generic message — never reveal whether the email exists.
      throw new Error("Invalid email or password");
    }
    if (!signInData.user) {
      throw new Error("Invalid email or password");
    }

    const meta = signInData.user.user_metadata as { name?: string; role?: string } | null;
    const name = meta?.name?.trim() || signInData.user.email?.split("@")[0] || "User";

    const user = {
      id: signInData.user.id,
      name,
      email: signInData.user.email ?? data.email,
      initials: initialsOf(name),
      role: normalizeRole(meta?.role),
    };
    await setSessionUser(user);
    return { user };
  });

/**
 * Step 1 of "forgot password": email a reset link.
 *
 * Always resolves with success, whether or not the email belongs to an account,
 * so this endpoint can't be used to find out which emails are registered
 * (same policy as loginFn's generic "Invalid email or password").
 */
export const requestPasswordResetFn = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().email().max(200) }))
  .handler(async ({ data }) => {
    const { supabaseAuth, publicAppUrl } = await import("../integrations/supabase/auth-client.server");

    const { error } = await supabaseAuth.auth.resetPasswordForEmail(data.email, {
      redirectTo: `${publicAppUrl()}/reset-password`,
    });
    if (error) {
      // Log for the developer, but never tell the caller — see the note above.
      console.error("[auth] resetPasswordForEmail failed:", error.message);
    }
    return { success: true as const };
  });

/**
 * Step 2: the user arrives from the email link and we set the new password.
 *
 * Two link formats are supported:
 *  - `tokenHash`  — from a custom email template (?token_hash=...). Verified
 *    with Supabase and single-use.
 *  - `accessToken` — from Supabase's DEFAULT template, which redirects with
 *    #access_token=... in the URL hash. Verified by asking Supabase who the
 *    token belongs to. In this app Supabase tokens never reach the browser
 *    on normal sign-in (sessions are server-side cookies), so the only way
 *    to hold one is to have clicked a recovery email. After use we revoke it.
 */
export const resetPasswordFn = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        tokenHash: z.string().min(10).max(500).optional(),
        accessToken: z.string().min(20).max(4000).optional(),
        password: z.string().min(8, "Password must be at least 8 characters").max(200),
      })
      .refine((d) => d.tokenHash || d.accessToken, "Missing reset token"),
  )
  .handler(async ({ data }) => {
    const { supabaseAuth } = await import("../integrations/supabase/auth-client.server");
    const { supabaseAdmin } = await import("../integrations/supabase/client.server");

    const invalid = () => new Error("This reset link is invalid or has expired. Please request a new one.");

    let userId: string | undefined;
    if (data.tokenHash) {
      const { data: verified, error } = await supabaseAuth.auth.verifyOtp({
        token_hash: data.tokenHash,
        type: "recovery",
      });
      if (error) throw invalid();
      userId = verified.user?.id;
    } else if (data.accessToken) {
      const { data: found, error } = await supabaseAuth.auth.getUser(data.accessToken);
      if (error) throw invalid();
      userId = found.user?.id;
    }
    if (!userId) throw invalid();

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: data.password,
    });
    if (updateError) throw new Error(updateError.message);

    if (data.accessToken) {
      // Make the link effectively single-use: kill every session for this user.
      try {
        await supabaseAdmin.auth.admin.signOut(data.accessToken, "global");
      } catch (e) {
        console.error("[auth] could not revoke recovery session:", e);
      }
    }

    return { success: true as const };
  });

export const getSessionFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getSessionUser } = await import("./session.server");
  return { user: await getSessionUser() };
});

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { clearSessionUser } = await import("./session.server");
  await clearSessionUser();
  return { success: true as const };
});
