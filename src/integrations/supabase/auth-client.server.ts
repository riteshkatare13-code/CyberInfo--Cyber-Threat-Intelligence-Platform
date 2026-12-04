// Server-only Supabase client authenticated with the anon/publishable key —
// this is the client GoTrue (Supabase Auth) expects for signUp /
// signInWithPassword, which is what triggers Supabase's built-in
// "confirm your email" message. The service-role client in client.server.ts
// is for bypassing RLS on data tables and should never be used for these
// user-facing auth calls.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { cleanEnv } from "@/lib/env";

// New-style Supabase API keys (sb_publishable_..., sb_secret_...) are opaque
// strings, not JWTs. supabase-js still auto-attaches them as a Bearer token
// when there's no active session, which the Auth server rejects with
// "Invalid API key". Strip that bad header and rely on the `apikey` header
// instead — this Supabase quirk applies to any client using the new key format.
function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);

    try {
      return await fetch(input, { ...init, headers });
    } catch (err) {
      // Node's native fetch throws a generic "fetch failed" with the real
      // reason nested in `.cause` (ENOTFOUND, ECONNREFUSED, self-signed cert,
      // no network, etc.) — that detail never reaches the browser otherwise.
      const cause = err instanceof Error && "cause" in err ? (err as Error & { cause?: unknown }).cause : undefined;
      const causeCode = cause && typeof cause === "object" && "code" in cause ? String((cause as { code?: unknown }).code) : null;
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);

      console.error("[supabase-auth] network request failed:", { url, cause });

      if (causeCode === "ENOTFOUND" || causeCode === "EAI_AGAIN") {
        throw new Error(
          `Could not resolve your Supabase URL (${url}). Double-check SUPABASE_URL in .env — it's likely wrong or misspelled.`,
        );
      }
      if (causeCode === "ECONNREFUSED" || causeCode === "ETIMEDOUT") {
        throw new Error(
          "Could not connect to Supabase. Check your internet connection, or whether a firewall/proxy is blocking outbound HTTPS from this environment.",
        );
      }
      throw new Error(
        "Network request to Supabase failed before getting a response. Check your internet connection and SUPABASE_URL in .env.",
      );
    }
  };
}

function createSupabaseAuthClient() {
  const SUPABASE_URL = cleanEnv("SUPABASE_URL");
  const SUPABASE_PUBLISHABLE_KEY = cleanEnv("SUPABASE_PUBLISHABLE_KEY");

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    throw new Error(`Missing Supabase environment variable(s): ${missing.join(", ")}.`);
  }

  try {
    // eslint-disable-next-line no-new
    new URL(SUPABASE_URL);
  } catch {
    throw new Error(
      `SUPABASE_URL is not a valid URL: "${SUPABASE_URL}". It should look like https://your-project-ref.supabase.co with no quotes or trailing slash.`,
    );
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let _supabaseAuth: ReturnType<typeof createSupabaseAuthClient> | undefined;

export const supabaseAuth = new Proxy({} as ReturnType<typeof createSupabaseAuthClient>, {
  get(_, prop, receiver) {
    if (!_supabaseAuth) _supabaseAuth = createSupabaseAuthClient();
    return Reflect.get(_supabaseAuth, prop, receiver);
  },
});

/** Base URL used to build Supabase email-confirmation redirect links. */
export function publicAppUrl(): string {
  return cleanEnv("PUBLIC_APP_URL") || "http://localhost:8080";
}
